package com.readmates.notification.application.service

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.Logger
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.read.ListAppender
import com.readmates.notification.application.config.NotificationRuntimeProperties
import com.readmates.notification.application.model.ClaimedNotificationDeliveryItem
import com.readmates.notification.application.model.NotificationDeliveryItem
import com.readmates.notification.application.model.NotificationDeliveryRetryableException
import com.readmates.notification.application.model.NotificationEventMessage
import com.readmates.notification.application.model.NotificationEventPayload
import com.readmates.notification.application.model.clubScopedAppPath
import com.readmates.notification.application.port.out.MailDeliveryCommand
import com.readmates.notification.application.port.out.MailDeliveryFailure
import com.readmates.notification.application.port.out.MailDeliveryFailureKind
import com.readmates.notification.application.port.out.MailDeliveryPort
import com.readmates.notification.application.port.out.NotificationDeliveryClaimPort
import com.readmates.notification.application.port.out.NotificationDeliveryPlanningPort
import com.readmates.notification.application.port.out.NotificationDeliveryStatusPort
import com.readmates.notification.domain.NotificationChannel
import com.readmates.notification.domain.NotificationDeliveryStatus
import com.readmates.notification.domain.NotificationEventType
import io.micrometer.core.instrument.simple.SimpleMeterRegistry
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatCode
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.parallel.ResourceLock
import org.slf4j.LoggerFactory
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.OffsetDateTime
import java.time.ZoneOffset
import java.util.UUID

@ResourceLock("NotificationDeliveryEngineLogger")
class NotificationDispatchServiceTest {
    @Test
    fun `member notification deep link includes club scoped app path`() {
        assertThat(clubScopedAppPath("reading-sai", "/sessions/00000000-0000-0000-0000-000000000301"))
            .isEqualTo("/clubs/reading-sai/app/sessions/00000000-0000-0000-0000-000000000301")
    }

    @Test
    fun `dispatch persists planned deliveries sends claimed email and marks sent`() {
        val deliveryPort = FakeDeliveryPort(deliveries = listOf(emailDelivery()))
        val mailPort = RecordingMailPort()
        val service = notificationDispatchService(deliveryPort, mailPort)

        captureDispatchLogs().use { logs ->
            service.dispatch(message())

            val event = logs.events.single()
            assertThat(event.level).isEqualTo(Level.INFO)
            assertThat(event.message).isEqualTo("Notification email delivery sent deliveryId={} eventType={}")
            assertThat(event.argumentArray.toList()).containsExactly(
                emailDelivery().id,
                NotificationEventType.NEXT_BOOK_PUBLISHED,
            )
            assertThat(event.formattedMessage)
                .doesNotContain("member@example.com")
                .doesNotContain("다음 책을 확인해 주세요.")
        }

        assertThat(deliveryPort.persistedMessages).containsExactly(message())
        assertThat(deliveryPort.claimedIds).containsExactly(emailDelivery().id)
        assertThat(mailPort.sent.single().attemptId).isNotNull()
        assertThat(mailPort.sent.map { it.copy(attemptId = null) }).containsExactly(
            MailDeliveryCommand(
                to = "member@example.com",
                subject = "다음 책이 공개되었습니다",
                text = "다음 책을 확인해 주세요.",
                html = "<html><body>다음 책을 확인해 주세요.</body></html>",
            ),
        )
        assertThat(deliveryPort.sent).containsExactly(emailDelivery().id to claimedEmailDelivery().lockedAt)
    }

    @Test
    fun `dispatch increments sent metric after sent mark succeeds`() {
        val registry = SimpleMeterRegistry()
        val deliveryPort = FakeDeliveryPort(deliveries = listOf(emailDelivery()))
        val mailPort = RecordingMailPort()
        val service =
            notificationDispatchService(
                deliveryPort,
                mailPort,
                metrics = ReadmatesOperationalMetrics(registry),
            )

        service.dispatch(message())

        assertThat(dispatchCounter(registry, "readmates.notifications.sent")).isEqualTo(1.0)
    }

    @Test
    fun `dispatch does not send in app deliveries`() {
        val deliveryPort = FakeDeliveryPort(deliveries = listOf(inAppDelivery()))
        val mailPort = RecordingMailPort()
        val service = notificationDispatchService(deliveryPort, mailPort)

        service.dispatch(message())

        assertThat(deliveryPort.persistedMessages).containsExactly(message())
        assertThat(deliveryPort.claimedIds).isEmpty()
        assertThat(mailPort.sent).isEmpty()
        assertThat(deliveryPort.sent).isEmpty()
    }

    @Test
    fun `dispatch marks failed and throws retryable exception before max attempts`() {
        val deliveryPort = FakeDeliveryPort(deliveries = listOf(emailDelivery(attemptCount = 1)))
        val mailPort = FailingMailPort(MailDeliveryFailureKind.RETRYABLE)
        val service = notificationDispatchService(deliveryPort, mailPort)

        captureDispatchLogs().use { logs ->
            assertThatThrownBy { service.dispatch(message()) }
                .isInstanceOf(NotificationDeliveryRetryableException::class.java)
                .hasMessageContaining("MAIL_RETRYABLE")
                .hasNoCause()

            val event = logs.events.single()
            assertThat(event.level).isEqualTo(Level.WARN)
            assertThat(event.message).isEqualTo("Notification email delivery failed deliveryId={} eventType={} attemptCount={} error={}")
            assertThat(event.argumentArray.toList()).containsExactly(
                emailDelivery().id,
                NotificationEventType.NEXT_BOOK_PUBLISHED,
                2,
                "MAIL_RETRYABLE",
            )
            assertThat(event.formattedMessage).doesNotContain("member@example.com")
        }

        assertThat(deliveryPort.failed.map { it.id }).containsExactly(emailDelivery().id)
        assertThat(deliveryPort.failed.map { it.delayMinutes }).containsExactly(15L)
        assertThat(deliveryPort.failed.single().error).isEqualTo("MAIL_RETRYABLE")
        assertThat(deliveryPort.dead).isEmpty()
    }

    @Test
    fun `worker handles persisted failures without blocking the next event`() {
        val deliveryPort = FakeDeliveryPort(deliveries = listOf(emailDelivery(attemptCount = 1)))
        val service = notificationDispatchService(deliveryPort, FailingMailPort(MailDeliveryFailureKind.RETRYABLE), workerEnabled = true)

        service.dispatch(message())

        assertThat(deliveryPort.failed.single().delayMinutes).isEqualTo(15L)
    }

    @Test
    fun `worker resumes pending retries and expired claims without consumer retries`() {
        val statuses = listOf(NotificationDeliveryStatus.PENDING, NotificationDeliveryStatus.FAILED, NotificationDeliveryStatus.SENDING)
        statuses.forEach { status ->
            val deliveryPort = FakeDeliveryPort(deliveries = listOf(emailDelivery(status = status)), claimable = false)
            val mailPort = RecordingMailPort()

            notificationDispatchService(deliveryPort, mailPort, workerEnabled = true).dispatch(message())

            assertThat(mailPort.sent).isEmpty()
        }
    }

    @Test
    fun `dispatch uses configured retry delay when marking retryable failure`() {
        val deliveryPort = FakeDeliveryPort(deliveries = listOf(emailDelivery(attemptCount = 1)))
        val mailPort = FailingMailPort(MailDeliveryFailureKind.RETRYABLE)
        val service =
            notificationDispatchService(
                deliveryPort,
                mailPort,
                retryDelayMinutesConfig = listOf(2L, 4L, 8L, 16L),
            )

        assertThatThrownBy { service.dispatch(message()) }
            .isInstanceOf(NotificationDeliveryRetryableException::class.java)

        assertThat(deliveryPort.failed.map { it.delayMinutes }).containsExactly(4L)
    }

    @Test
    fun `dispatch increments failed metric after retryable failure mark succeeds`() {
        val registry = SimpleMeterRegistry()
        val deliveryPort = FakeDeliveryPort(deliveries = listOf(emailDelivery(attemptCount = 1)))
        val mailPort = FailingMailPort(MailDeliveryFailureKind.RETRYABLE)
        val service =
            notificationDispatchService(
                deliveryPort,
                mailPort,
                metrics = ReadmatesOperationalMetrics(registry),
            )

        assertThatThrownBy { service.dispatch(message()) }
            .isInstanceOf(NotificationDeliveryRetryableException::class.java)

        assertThat(dispatchCounter(registry, "readmates.notifications.failed")).isEqualTo(1.0)
        assertThat(dispatchCounter(registry, "readmates.notifications.dead")).isZero()
    }

    @Test
    fun `dispatch continues after failed email delivery and throws retryable after sending later delivery`() {
        val failedDelivery =
            emailDelivery(
                id = UUID.fromString("00000000-0000-0000-0000-000000000401"),
                email = "first@example.com",
                attemptCount = 1,
            )
        val laterDelivery =
            emailDelivery(
                id = UUID.fromString("00000000-0000-0000-0000-000000000402"),
                email = "second@example.com",
            )
        val deliveryPort = FakeDeliveryPort(deliveries = listOf(failedDelivery, laterDelivery))
        val mailPort =
            SelectiveFailingMailPort(
                failures = mapOf("first@example.com" to MailDeliveryFailureKind.RETRYABLE),
            )
        val service = notificationDispatchService(deliveryPort, mailPort)

        assertThatThrownBy { service.dispatch(message()) }
            .isInstanceOf(NotificationDeliveryRetryableException::class.java)
            .hasMessageContaining("1 email delivery")
            .hasNoCause()

        assertThat(deliveryPort.claimedIds).containsExactly(failedDelivery.id, laterDelivery.id)
        assertThat(deliveryPort.failed.map { it.id }).containsExactly(failedDelivery.id)
        assertThat(deliveryPort.sent).containsExactly(laterDelivery.id to claimedEmailDelivery(laterDelivery).lockedAt)
        assertThat(mailPort.sent.map { it.to }).containsExactly("first@example.com", "second@example.com")
        assertThat(deliveryPort.dead).isEmpty()
    }

    @Test
    fun `dispatch retryable exception from mail failure does not retain raw provider exception`() {
        val deliveryPort = FakeDeliveryPort(deliveries = listOf(emailDelivery(attemptCount = 1)))
        val mailPort = FailingMailPort(MailDeliveryFailureKind.RETRYABLE)
        val service = notificationDispatchService(deliveryPort, mailPort)

        assertThatThrownBy { service.dispatch(message()) }
            .isInstanceOf(NotificationDeliveryRetryableException::class.java)
            .hasNoCause()
            .hasMessageContaining("MAIL_RETRYABLE")
            .hasMessageNotContaining("member@example.com")

        assertThat(deliveryPort.failed.single().error).isEqualTo("MAIL_RETRYABLE")
    }

    @Test
    fun `dispatch continues after parked email delivery and throws retryable after sending later delivery`() {
        val parkedDelivery =
            emailDelivery(
                id = UUID.fromString("00000000-0000-0000-0000-000000000401"),
                email = "parked@example.com",
                status = NotificationDeliveryStatus.FAILED,
            )
        val laterDelivery =
            emailDelivery(
                id = UUID.fromString("00000000-0000-0000-0000-000000000402"),
                email = "second@example.com",
            )
        val deliveryPort =
            FakeDeliveryPort(
                deliveries = listOf(parkedDelivery, laterDelivery),
                unclaimableIds = setOf(parkedDelivery.id),
            )
        val mailPort = RecordingMailPort()
        val service = notificationDispatchService(deliveryPort, mailPort)

        assertThatThrownBy { service.dispatch(message()) }
            .isInstanceOf(NotificationDeliveryRetryableException::class.java)
            .hasMessageContaining("1 email delivery")
            .hasNoCause()

        assertThat(deliveryPort.claimedIds).containsExactly(parkedDelivery.id, laterDelivery.id)
        assertThat(mailPort.sent.map { it.to }).containsExactly("second@example.com")
        assertThat(deliveryPort.sent).containsExactly(laterDelivery.id to claimedEmailDelivery(laterDelivery).lockedAt)
        assertThat(deliveryPort.failed).isEmpty()
        assertThat(deliveryPort.dead).isEmpty()
    }

    @Test
    fun `dispatch marks dead and completes when attempts are exhausted`() {
        val deliveryPort = FakeDeliveryPort(deliveries = listOf(emailDelivery(attemptCount = 4)))
        val mailPort = FailingMailPort(MailDeliveryFailureKind.AMBIGUOUS)
        val service = notificationDispatchService(deliveryPort, mailPort)

        captureDispatchLogs().use { logs ->
            assertThatCode { service.dispatch(message()) }
                .doesNotThrowAnyException()

            val event = logs.events.single()
            assertThat(event.level).isEqualTo(Level.WARN)
            assertThat(event.message).isEqualTo("Notification email delivery dead deliveryId={} eventType={} attemptCount={} error={}")
            assertThat(event.argumentArray.toList()).hasSize(4)
            assertThat(event.argumentArray[0]).isEqualTo(emailDelivery().id)
            assertThat(event.argumentArray[1]).isEqualTo(NotificationEventType.NEXT_BOOK_PUBLISHED)
            assertThat(event.argumentArray[2]).isEqualTo(5)
            assertThat(event.argumentArray[3]).isEqualTo("MAIL_AMBIGUOUS")
            assertThat(event.formattedMessage).doesNotContain("member@example.com")
        }

        assertThat(deliveryPort.dead.map { it.id }).containsExactly(emailDelivery().id)
        assertThat(deliveryPort.dead.single().error).isEqualTo("MAIL_AMBIGUOUS")
        assertThat(deliveryPort.failed).isEmpty()
    }

    @Test
    fun `dispatch increments dead metric after exhausted failure mark succeeds`() {
        val registry = SimpleMeterRegistry()
        val deliveryPort = FakeDeliveryPort(deliveries = listOf(emailDelivery(attemptCount = 4)))
        val mailPort = FailingMailPort(MailDeliveryFailureKind.RETRYABLE)
        val service =
            notificationDispatchService(
                deliveryPort,
                mailPort,
                metrics = ReadmatesOperationalMetrics(registry),
            )

        service.dispatch(message())

        assertThat(dispatchCounter(registry, "readmates.notifications.dead")).isEqualTo(1.0)
        assertThat(dispatchCounter(registry, "readmates.notifications.failed")).isZero()
    }

    @Test
    fun `dispatch throws when mark sent lease compare and swap fails`() {
        val deliveryPort =
            FakeDeliveryPort(
                deliveries = listOf(emailDelivery()),
                markSentResult = false,
            )
        val mailPort = RecordingMailPort()
        val service = notificationDispatchService(deliveryPort, mailPort)

        assertThatThrownBy { service.dispatch(message()) }
            .isInstanceOf(IllegalStateException::class.java)
            .hasMessageContaining("Could not mark email delivery")
            .hasMessageContaining("SENT")

        assertThat(mailPort.sent).hasSize(1)
        assertThat(deliveryPort.sent).containsExactly(emailDelivery().id to claimedEmailDelivery().lockedAt)
    }

    @Test
    fun `dispatch throws when mark failed lease compare and swap fails`() {
        val deliveryPort =
            FakeDeliveryPort(
                deliveries = listOf(emailDelivery(attemptCount = 1)),
                markFailedResult = false,
            )
        val mailPort = FailingMailPort(MailDeliveryFailureKind.RETRYABLE)
        val service = notificationDispatchService(deliveryPort, mailPort)

        assertThatThrownBy { service.dispatch(message()) }
            .isInstanceOf(IllegalStateException::class.java)
            .hasMessageContaining("Could not mark email delivery")
            .hasMessageContaining("FAILED")

        assertThat(deliveryPort.failed.map { it.id }).containsExactly(emailDelivery().id)
        assertThat(deliveryPort.dead).isEmpty()
    }

    @Test
    fun `dispatch throws when mark dead lease compare and swap fails`() {
        val deliveryPort =
            FakeDeliveryPort(
                deliveries = listOf(emailDelivery(attemptCount = 4)),
                markDeadResult = false,
            )
        val mailPort = FailingMailPort(MailDeliveryFailureKind.RETRYABLE)
        val service = notificationDispatchService(deliveryPort, mailPort)

        assertThatThrownBy { service.dispatch(message()) }
            .isInstanceOf(IllegalStateException::class.java)
            .hasMessageContaining("Could not mark email delivery")
            .hasMessageContaining("DEAD")

        assertThat(deliveryPort.dead.map { it.id }).containsExactly(emailDelivery().id)
        assertThat(deliveryPort.failed).isEmpty()
    }

    @Test
    fun `dispatch throws when failed email delivery is not claimable yet`() {
        val deliveryPort =
            FakeDeliveryPort(
                deliveries = listOf(emailDelivery(status = NotificationDeliveryStatus.FAILED)),
                claimable = false,
            )
        val mailPort = RecordingMailPort()
        val service = notificationDispatchService(deliveryPort, mailPort)

        assertThatThrownBy { service.dispatch(message()) }
            .isInstanceOf(NotificationDeliveryRetryableException::class.java)
            .hasMessageContaining("not claimable")

        assertThat(deliveryPort.claimedIds).containsExactly(emailDelivery().id)
        assertThat(mailPort.sent).isEmpty()
        assertThat(deliveryPort.sent).isEmpty()
        assertThat(deliveryPort.failed).isEmpty()
        assertThat(deliveryPort.dead).isEmpty()
    }

    @Test
    fun `dispatch skips already sent email delivery when row cannot be claimed`() {
        val deliveryPort =
            FakeDeliveryPort(
                deliveries = listOf(emailDelivery(status = NotificationDeliveryStatus.SENT)),
                claimable = false,
            )
        val mailPort = RecordingMailPort()
        val service = notificationDispatchService(deliveryPort, mailPort)

        service.dispatch(message())

        assertThat(deliveryPort.claimedIds).containsExactly(emailDelivery().id)
        assertThat(mailPort.sent).isEmpty()
        assertThat(deliveryPort.sent).isEmpty()
        assertThat(deliveryPort.failed).isEmpty()
        assertThat(deliveryPort.dead).isEmpty()
    }

    @Test
    fun `dispatch skips already skipped email delivery when row cannot be claimed`() {
        val deliveryPort =
            FakeDeliveryPort(
                deliveries = listOf(emailDelivery(status = NotificationDeliveryStatus.SKIPPED)),
                claimable = false,
            )
        val mailPort = RecordingMailPort()
        val service = notificationDispatchService(deliveryPort, mailPort)

        service.dispatch(message())

        assertThat(deliveryPort.claimedIds).containsExactly(emailDelivery().id)
        assertThat(mailPort.sent).isEmpty()
        assertThat(deliveryPort.sent).isEmpty()
        assertThat(deliveryPort.failed).isEmpty()
        assertThat(deliveryPort.dead).isEmpty()
    }

    @Test
    fun `unknown delivery status is treated as retryable and counter increments`() {
        val registry = SimpleMeterRegistry()
        val deliveryPort =
            FakeDeliveryPort(
                deliveries = listOf(emailDelivery()),
                claimable = false,
                findDeliveryStatusOverride = { null },
            )
        val mailPort = RecordingMailPort()
        val service =
            NotificationDispatchService(
                deliveryStatusPort = deliveryPort,
                deliveryEngine =
                    NotificationDeliveryEngine(
                        deliveryStatusPort = deliveryPort,
                        mailDeliveryPort = mailPort,
                        metrics = dispatchTestMetrics(),
                        runtimeProperties = NotificationRuntimeProperties(),
                        clock = Clock.fixed(Instant.parse("2026-04-29T01:03:00Z"), ZoneOffset.UTC),
                    ),
                transactionalOps = NotificationDeliveryTransactionalOperations(deliveryPort, deliveryPort),
                meterRegistry = registry,
                runtimeProperties = dispatchRuntime(workerEnabled = true),
            )

        assertThatThrownBy { service.dispatch(message()) }
            .isInstanceOf(NotificationDeliveryRetryableException::class.java)
            .hasMessageContaining("UNKNOWN")

        assertThat(registry.get("notification.dispatch.unknown_status").counter().count())
            .isGreaterThanOrEqualTo(1.0)
    }

    private fun notificationDispatchService(
        deliveryPort: FakeDeliveryPort,
        mailPort: MailDeliveryPort,
        metrics: ReadmatesOperationalMetrics = dispatchTestMetrics(),
        maxAttempts: Int = 5,
        retryDelayMinutesConfig: List<Long> = listOf(5L, 15L, 60L, 240L),
        workerEnabled: Boolean = false,
        meterRegistry: io.micrometer.core.instrument.MeterRegistry = SimpleMeterRegistry(),
    ): NotificationDispatchService {
        val runtime = dispatchRuntime(workerEnabled, maxAttempts, retryDelayMinutesConfig)
        return NotificationDispatchService(
            deliveryStatusPort = deliveryPort,
            deliveryEngine =
                NotificationDeliveryEngine(
                    deliveryStatusPort = deliveryPort,
                    mailDeliveryPort = mailPort,
                    metrics = metrics,
                    runtimeProperties = runtime,
                    clock = Clock.fixed(Instant.parse("2026-04-29T01:03:00Z"), ZoneOffset.UTC),
                ),
            transactionalOps = NotificationDeliveryTransactionalOperations(deliveryPort, deliveryPort),
            meterRegistry = meterRegistry,
            runtimeProperties = runtime,
        )
    }

    private fun dispatchRuntime(
        workerEnabled: Boolean,
        maxAttempts: Int = 5,
        retryDelays: List<Long> = listOf(5L, 15L, 60L, 240L),
    ) = NotificationRuntimeProperties(
        enabled = true,
        senderName = "Test",
        senderEmail = "test@example.test",
        worker = NotificationRuntimeProperties.Worker(enabled = workerEnabled, retryDelays = retryDelays.map(Duration::ofMinutes)),
        kafka = NotificationRuntimeProperties.Kafka(maxDeliveryAttempts = maxAttempts),
    )

    private fun message(): NotificationEventMessage =
        NotificationEventMessage(
            eventId = UUID.fromString("00000000-0000-0000-0000-000000000101"),
            clubId = UUID.fromString("00000000-0000-0000-0000-000000000201"),
            eventType = NotificationEventType.NEXT_BOOK_PUBLISHED,
            aggregateType = "SESSION",
            aggregateId = UUID.fromString("00000000-0000-0000-0000-000000000301"),
            occurredAt = OffsetDateTime.of(2026, 4, 29, 1, 2, 3, 0, ZoneOffset.UTC),
            payload =
                NotificationEventPayload(
                    sessionId = UUID.fromString("00000000-0000-0000-0000-000000000301"),
                    sessionNumber = 8,
                    bookTitle = "Distributed Systems",
                ),
        )

    private fun emailDelivery(
        id: UUID = UUID.fromString("00000000-0000-0000-0000-000000000401"),
        email: String = "member@example.com",
        attemptCount: Int = 0,
        status: NotificationDeliveryStatus = NotificationDeliveryStatus.PENDING,
    ): NotificationDeliveryItem =
        NotificationDeliveryItem(
            id = id,
            eventId = message().eventId,
            clubId = message().clubId,
            recipientMembershipId = UUID.fromString("00000000-0000-0000-0000-000000000501"),
            channel = NotificationChannel.EMAIL,
            status = status,
            attemptCount = attemptCount,
            lockedAt = null,
            recipientEmail = email,
            subject = "다음 책이 공개되었습니다",
            bodyText = "다음 책을 확인해 주세요.",
            bodyHtml = "<html><body>다음 책을 확인해 주세요.</body></html>",
        )

    private fun inAppDelivery(): NotificationDeliveryItem =
        emailDelivery().copy(
            id = UUID.fromString("00000000-0000-0000-0000-000000000402"),
            channel = NotificationChannel.IN_APP,
            status = NotificationDeliveryStatus.SENT,
            recipientEmail = null,
            subject = null,
            bodyText = null,
            bodyHtml = null,
        )

    private fun claimedEmailDelivery(delivery: NotificationDeliveryItem = emailDelivery()): ClaimedNotificationDeliveryItem =
        delivery.let {
            ClaimedNotificationDeliveryItem(
                id = it.id,
                eventId = it.eventId,
                eventType = message().eventType,
                clubId = it.clubId,
                recipientMembershipId = it.recipientMembershipId,
                channel = it.channel,
                status = NotificationDeliveryStatus.SENDING,
                attemptCount = it.attemptCount,
                lockedAt = OffsetDateTime.of(2026, 4, 29, 1, 3, 0, 0, ZoneOffset.UTC),
                createdAt = OffsetDateTime.of(2026, 4, 29, 1, 2, 3, 0, ZoneOffset.UTC),
                recipientEmail = it.recipientEmail,
                subject = it.subject,
                bodyText = it.bodyText,
                bodyHtml = it.bodyHtml,
            )
        }

    private data class FailedMark(
        val id: UUID,
        val lockedAt: OffsetDateTime,
        val error: String,
        val delayMinutes: Long,
    )

    private data class DeadMark(
        val id: UUID,
        val lockedAt: OffsetDateTime,
        val error: String,
    )

    private class FakeDeliveryPort(
        private val deliveries: List<NotificationDeliveryItem>,
        private val claimable: Boolean = true,
        private val unclaimableIds: Set<UUID> = emptySet(),
        private val markSentResult: Boolean = true,
        private val markFailedResult: Boolean = true,
        private val markDeadResult: Boolean = true,
        private val eventType: NotificationEventType = NotificationEventType.NEXT_BOOK_PUBLISHED,
        private val findDeliveryStatusOverride: ((UUID) -> NotificationDeliveryStatus?)? = null,
    ) : NotificationDeliveryPlanningPort,
        NotificationDeliveryClaimPort,
        NotificationDeliveryStatusPort {
        val persistedMessages = mutableListOf<NotificationEventMessage>()
        val claimedIds = mutableListOf<UUID>()
        val sent = mutableListOf<Pair<UUID, OffsetDateTime>>()
        val failed = mutableListOf<FailedMark>()
        val dead = mutableListOf<DeadMark>()

        override fun persistPlannedDeliveries(message: NotificationEventMessage): List<NotificationDeliveryItem> {
            persistedMessages += message
            return deliveries
        }

        override fun claimEmailDelivery(id: UUID): ClaimedNotificationDeliveryItem? {
            claimedIds += id
            if (!claimable || id in unclaimableIds) {
                return null
            }
            val planned = deliveries.firstOrNull { it.id == id } ?: return null
            return ClaimedNotificationDeliveryItem(
                id = planned.id,
                eventId = planned.eventId,
                eventType = eventType,
                clubId = planned.clubId,
                recipientMembershipId = planned.recipientMembershipId,
                channel = planned.channel,
                status = NotificationDeliveryStatus.SENDING,
                attemptCount = planned.attemptCount,
                lockedAt = OffsetDateTime.of(2026, 4, 29, 1, 3, 0, 0, ZoneOffset.UTC),
                createdAt = OffsetDateTime.of(2026, 4, 29, 1, 2, 3, 0, ZoneOffset.UTC),
                recipientEmail = planned.recipientEmail,
                subject = planned.subject,
                bodyText = planned.bodyText,
                bodyHtml = planned.bodyHtml,
            )
        }

        override fun claimEmailDeliveries(limit: Int): List<ClaimedNotificationDeliveryItem> =
            deliveries
                .filter { it.channel == NotificationChannel.EMAIL }
                .take(limit.coerceAtLeast(0))
                .mapNotNull { claimEmailDelivery(it.id) }

        override fun claimEmailDeliveriesForClub(
            clubId: UUID,
            limit: Int,
        ): List<ClaimedNotificationDeliveryItem> =
            deliveries
                .filter { it.clubId == clubId && it.channel == NotificationChannel.EMAIL }
                .take(limit.coerceAtLeast(0))
                .mapNotNull { claimEmailDelivery(it.id) }

        override fun claimHostEmailDelivery(
            clubId: UUID,
            id: UUID,
        ): ClaimedNotificationDeliveryItem? =
            deliveries
                .firstOrNull { it.clubId == clubId && it.id == id && it.channel == NotificationChannel.EMAIL }
                ?.let { claimEmailDelivery(it.id) }

        override fun findDeliveryStatus(id: UUID): NotificationDeliveryStatus? =
            if (findDeliveryStatusOverride != null) {
                findDeliveryStatusOverride.invoke(id)
            } else {
                deliveries.firstOrNull { it.id == id }?.status
            }

        override fun beginSmtpAttempt(
            id: UUID,
            lockedAt: OffsetDateTime,
            attemptId: UUID,
        ): Boolean = true

        override fun markDeliverySent(
            id: UUID,
            lockedAt: OffsetDateTime,
        ): Boolean {
            sent += id to lockedAt
            return markSentResult
        }

        override fun markDeliveryFailed(
            id: UUID,
            lockedAt: OffsetDateTime,
            error: String,
            nextAttemptDelayMinutes: Long,
        ): Boolean {
            failed += FailedMark(id, lockedAt, error, nextAttemptDelayMinutes)
            return markFailedResult
        }

        override fun markDeliveryDead(
            id: UUID,
            lockedAt: OffsetDateTime,
            error: String,
        ): Boolean {
            dead += DeadMark(id, lockedAt, error)
            return markDeadResult
        }

        override fun restoreDeadEmailDeliveryForClub(
            clubId: UUID,
            id: UUID,
        ): Boolean = false
    }

    private class RecordingMailPort : MailDeliveryPort {
        val sent = mutableListOf<MailDeliveryCommand>()

        override fun send(command: MailDeliveryCommand) {
            sent += command
        }
    }

    private class FailingMailPort(
        private val kind: MailDeliveryFailureKind,
    ) : MailDeliveryPort {
        override fun send(command: MailDeliveryCommand): Unit = throw MailDeliveryFailure(kind)
    }

    private class SelectiveFailingMailPort(
        private val failures: Map<String, MailDeliveryFailureKind>,
    ) : MailDeliveryPort {
        val sent = mutableListOf<MailDeliveryCommand>()

        override fun send(command: MailDeliveryCommand) {
            sent += command
            failures[command.to]?.let { throw MailDeliveryFailure(it) }
        }
    }
}

private fun dispatchTestMetrics(): ReadmatesOperationalMetrics = ReadmatesOperationalMetrics(SimpleMeterRegistry())

private fun dispatchCounter(
    registry: SimpleMeterRegistry,
    name: String,
): Double =
    registry
        .find(name)
        .tag("event_type", NotificationEventType.NEXT_BOOK_PUBLISHED.name)
        .counter()
        ?.count()
        ?: 0.0

private class DispatchLogCapture(
    private val logger: Logger,
    private val appender: ListAppender<ILoggingEvent>,
) : AutoCloseable {
    val events: List<ILoggingEvent>
        get() = appender.list

    override fun close() {
        logger.detachAppender(appender)
        appender.stop()
    }
}

private fun captureDispatchLogs(): DispatchLogCapture {
    val logger = LoggerFactory.getLogger(NotificationDeliveryEngine::class.java) as Logger
    val appender = ListAppender<ILoggingEvent>().apply { start() }
    logger.addAppender(appender)
    return DispatchLogCapture(logger, appender)
}
