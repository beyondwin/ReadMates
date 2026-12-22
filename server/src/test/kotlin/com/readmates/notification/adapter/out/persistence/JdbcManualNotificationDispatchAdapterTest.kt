package com.readmates.notification.adapter.out.persistence

import com.readmates.auth.application.MemberLifecycleRequest
import com.readmates.auth.application.service.MemberApprovalService
import com.readmates.auth.application.service.MemberLifecycleService
import com.readmates.auth.domain.MembershipRole
import com.readmates.auth.domain.MembershipStatus
import com.readmates.club.domain.PlatformAdminRole
import com.readmates.notification.application.NotificationApplicationException
import com.readmates.notification.application.config.NotificationRuntimeProperties
import com.readmates.notification.application.model.AdminNotificationFilter
import com.readmates.notification.application.model.ManualNotificationAudience
import com.readmates.notification.application.model.ManualNotificationRequestedChannels
import com.readmates.notification.application.model.ManualNotificationSelection
import com.readmates.notification.application.model.ManualNotificationSendMode
import com.readmates.notification.application.model.NotificationDispatchSource
import com.readmates.notification.application.model.NotificationEventPayload
import com.readmates.notification.application.model.NotificationManualDispatchPayload
import com.readmates.notification.application.model.RecordDeliveryRecovery
import com.readmates.notification.application.port.`in`.RecoverRecordDeliveryUseCase
import com.readmates.notification.application.port.out.ManualNotificationConfirmAttempt
import com.readmates.notification.application.port.out.ManualNotificationConfirmInsertStatus
import com.readmates.notification.application.port.out.ManualNotificationConfirmRejection
import com.readmates.notification.application.port.out.ManualNotificationConfirmTransactionInput
import com.readmates.notification.application.port.out.ManualNotificationTargetSnapshot
import com.readmates.notification.application.port.out.NotificationEventOutboxPort
import com.readmates.notification.application.port.out.contentRevision
import com.readmates.notification.application.port.out.snapshotHash
import com.readmates.notification.application.service.NotificationDeliveryTransactionalOperations
import com.readmates.notification.domain.NotificationChannel
import com.readmates.notification.domain.NotificationEventType
import com.readmates.session.application.model.AttendanceEntryCommand
import com.readmates.session.application.model.ConfirmAttendanceCommand
import com.readmates.session.application.service.HostSessionAttendanceService
import com.readmates.shared.paging.PageRequest
import com.readmates.shared.security.AccessDeniedException
import com.readmates.shared.security.CurrentMember
import com.readmates.shared.security.CurrentPlatformAdmin
import com.readmates.shared.security.toClubActor
import com.readmates.support.ReadmatesMySqlIntegrationTestSupport
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Tag
import org.junit.jupiter.api.Test
import org.slf4j.MDC
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.core.env.Environment
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.test.context.jdbc.Sql
import org.springframework.transaction.PlatformTransactionManager
import org.springframework.transaction.support.TransactionTemplate
import tools.jackson.databind.ObjectMapper
import java.sql.Connection
import java.sql.DriverManager
import java.sql.SQLException
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.OffsetDateTime
import java.time.ZoneOffset
import java.util.UUID
import java.util.concurrent.CompletableFuture
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException

private const val PREPARE_MANUAL_DISPATCH_SQL = """
    delete from notification_manual_dispatches where club_id = '00000000-0000-0000-0000-000000000001';
    delete from notification_manual_dispatch_previews where club_id = '00000000-0000-0000-0000-000000000001';
    delete from member_notifications where club_id = '00000000-0000-0000-0000-000000000001';
    delete from notification_deliveries where club_id = '00000000-0000-0000-0000-000000000001';
    delete from notification_event_outbox
    where club_id = '00000000-0000-0000-0000-000000000001'
      and (dedupe_key like 'manual:%' or dedupe_key like 'manual-dispatch-test-%');
    update sessions
    set state = 'OPEN'
    where club_id = '00000000-0000-0000-0000-000000000001'
      and id = '00000000-0000-0000-0000-000000000301';
"""

private const val RESTORE_MANUAL_DISPATCH_SQL = """
    delete from notification_manual_dispatches where club_id = '00000000-0000-0000-0000-000000000001';
    delete from notification_manual_dispatch_previews where club_id = '00000000-0000-0000-0000-000000000001';
    delete from member_notifications where club_id = '00000000-0000-0000-0000-000000000001';
    delete from notification_deliveries where club_id = '00000000-0000-0000-0000-000000000001';
    delete from notification_event_outbox
    where club_id = '00000000-0000-0000-0000-000000000001'
      and (dedupe_key like 'manual:%' or dedupe_key like 'manual-dispatch-test-%');
    update sessions
    set state = 'PUBLISHED'
    where club_id = '00000000-0000-0000-0000-000000000001'
      and id = '00000000-0000-0000-0000-000000000301';
"""

@SpringBootTest(properties = ["spring.flyway.locations=classpath:db/mysql/migration,classpath:db/mysql/dev"])
@Sql(statements = [PREPARE_MANUAL_DISPATCH_SQL], executionPhase = Sql.ExecutionPhase.BEFORE_TEST_METHOD)
@Sql(statements = [RESTORE_MANUAL_DISPATCH_SQL], executionPhase = Sql.ExecutionPhase.AFTER_TEST_METHOD)
@Tag("integration")
@Suppress("LargeClass")
class JdbcManualNotificationDispatchAdapterTest(
    @param:Autowired private val objectMapper: ObjectMapper,
    @param:Autowired private val recovery: RecoverRecordDeliveryUseCase,
    @param:Autowired private val planning: NotificationDeliveryTransactionalOperations,
    @param:Autowired private val outbox: NotificationEventOutboxPort,
    @param:Autowired private val adapter: JdbcManualNotificationDispatchAdapter,
    @param:Autowired private val memberLifecycleService: MemberLifecycleService,
    @param:Autowired private val memberApprovalService: MemberApprovalService,
    @param:Autowired private val attendanceService: HostSessionAttendanceService,
    @param:Autowired private val jdbcTemplate: JdbcTemplate,
    @param:Autowired private val transactionManager: PlatformTransactionManager,
    @param:Autowired private val environment: Environment,
) : ReadmatesMySqlIntegrationTestSupport() {
    private val clubId = UUID.fromString("00000000-0000-0000-0000-000000000001")
    private val hostMembershipId = UUID.fromString("00000000-0000-0000-0000-000000000201")
    private val sessionId = UUID.fromString("00000000-0000-0000-0000-000000000301")
    private val host =
        CurrentMember(
            userId = UUID.fromString("00000000-0000-0000-0000-000000000101"),
            membershipId = hostMembershipId,
            clubId = clubId,
            clubSlug = "reading-sai",
            email = "host@example.com",
            displayName = "호스트",
            accountName = "호스트",
            role = MembershipRole.HOST,
            membershipStatus = MembershipStatus.ACTIVE,
        )

    @Test
    fun `findSessionContext returns session metadata and feedback document state`() {
        val context = adapter.findSessionContext(clubId, sessionId)

        assertThat(context).isNotNull
        assertThat(context!!.sessionNumber).isGreaterThan(0)
        assertThat(context.bookTitle).isNotBlank()
        assertThat(context.feedbackDocumentUploaded).isTrue()
        assertThat(context.feedbackDocumentVersion).isPositive()
    }

    @Test
    fun `findSessionContext returns latest session record content revision`() {
        val revisionId = UUID.nameUUIDFromBytes("manual-context-revision".toByteArray())
        jdbcTemplate.update(
            """
            insert into session_record_revisions (
              id, session_id, club_id, version, source, snapshot_json, snapshot_sha256, applied_by_membership_id
            ) values (?, ?, ?, 999999, 'MANUAL', '{}', ?, ?)
            """.trimIndent(),
            revisionId.toString(),
            sessionId.toString(),
            clubId.toString(),
            "d".repeat(64),
            hostMembershipId.toString(),
        )

        try {
            assertThat(adapter.findSessionContext(clubId, sessionId)!!.sessionRecordContentRevision)
                .isEqualTo("d".repeat(64))
        } finally {
            jdbcTemplate.update("delete from session_record_revisions where id = ?", revisionId.toString())
        }
    }

    @Test
    fun `previewTargets applies audience edits and email preference counts`() {
        val emailDisabledMemberId = membershipId("member1@example.com")
        val originalPreference = mutableReplayState(emailDisabledMemberId).preference
        val excludedMemberId = membershipId("member2@example.com")
        try {
            disablePreference("member1@example.com")
            val selection =
                selection(
                    excludedMembershipIds = listOf(excludedMemberId),
                    includedMembershipIds = emptyList(),
                )

            val snapshot = adapter.previewTargets(clubId, selection)

            assertThat(snapshot.baseCount).isEqualTo(6)
            assertThat(snapshot.finalTargetCount).isEqualTo(5)
            assertThat(snapshot.excludedCount).isEqualTo(1)
            assertThat(snapshot.inAppEligibleCount).isEqualTo(5)
            assertThat(snapshot.emailEligibleCount).isEqualTo(4)
            assertThat(snapshot.emailSkippedByPreferenceCount).isEqualTo(1)
            assertThat(snapshot.emailMissingCount).isZero()
            assertThat(snapshot.targetMembershipIds).hasSize(snapshot.finalTargetCount)
            assertThat(snapshot.inAppMembershipIds).hasSize(snapshot.inAppEligibleCount)
            assertThat(snapshot.emailMembershipIds).hasSize(snapshot.emailEligibleCount)
            assertThat(snapshot.targetMembershipIds).contains(emailDisabledMemberId).doesNotContain(excludedMemberId)
            assertThat(snapshot.inAppMembershipIds).contains(emailDisabledMemberId)
            assertThat(snapshot.emailMembershipIds).doesNotContain(emailDisabledMemberId)
        } finally {
            restorePreference(emailDisabledMemberId, originalPreference)
        }
    }

    @Test
    fun `previewTargets freezes only email eligible ids for email only requests`() {
        val changedMembershipId = membershipId("member1@example.com")
        val originalPreference = mutableReplayState(changedMembershipId).preference
        try {
            disablePreference("member1@example.com")
            val snapshot =
                adapter.previewTargets(
                    clubId,
                    selection(requestedChannels = ManualNotificationRequestedChannels.EMAIL),
                )

            assertThat(snapshot.inAppMembershipIds).isEmpty()
            assertThat(snapshot.emailMembershipIds).hasSize(snapshot.emailEligibleCount)
            assertThat(snapshot.targetMembershipIds).hasSize(snapshot.finalTargetCount)
        } finally {
            restorePreference(changedMembershipId, originalPreference)
        }
    }

    @Test
    fun `previewTargets keeps all active recipients eligible for in app only requests`() {
        val changedMembershipId = membershipId("member1@example.com")
        val originalPreference = mutableReplayState(changedMembershipId).preference
        try {
            disablePreference("member1@example.com")

            val snapshot =
                adapter.previewTargets(
                    clubId,
                    selection(requestedChannels = ManualNotificationRequestedChannels.IN_APP),
                )

            assertThat(snapshot.finalTargetCount).isEqualTo(6)
            assertThat(snapshot.inAppEligibleCount).isEqualTo(6)
            assertThat(snapshot.emailEligibleCount).isZero()
            assertThat(snapshot.emailSkippedByPreferenceCount).isZero()
            assertThat(snapshot.emailMissingCount).isZero()
            assertThat(snapshot.inAppMembershipIds).contains(changedMembershipId)
            assertThat(snapshot.emailMembershipIds).isEmpty()
        } finally {
            restorePreference(changedMembershipId, originalPreference)
        }
    }

    @Test
    fun `preview target hash remains byte stable for the seeded audience`() {
        val snapshot = adapter.previewTargets(clubId, selection())

        assertThat(snapshot.snapshotHash())
            .isEqualTo("89613ad89b63f48a69300f5986783c5b779272de3aa2d0248592452d43863d58")
    }

    @Test
    fun `previewTargets restricts selected members to active same club memberships`() {
        val selected = listOf(membershipId("member1@example.com"), membershipId("member2@example.com"))
        val foreignMembership = UUID.nameUUIDFromBytes("foreign-membership".toByteArray())

        val snapshot =
            adapter.previewTargets(
                clubId,
                selection().copy(
                    audience = ManualNotificationAudience.SELECTED_MEMBERS,
                    selectedMembershipIds = selected + foreignMembership,
                ),
            )

        assertThat(snapshot.targetMembershipIds).containsExactlyInAnyOrderElementsOf(selected)
        assertThat(snapshot.finalTargetCount).isEqualTo(selected.size)
    }

    @Test
    fun `listMembers filters by display name or email with stable cursor`() {
        val page = adapter.listMembers(clubId, sessionId, "member", PageRequest.cursor(1, null, defaultLimit = 50, maxLimit = 100))

        assertThat(page.items).hasSize(1)
        assertThat(page.nextCursor).isNotBlank()

        val next =
            adapter.listMembers(
                clubId,
                sessionId,
                "member",
                PageRequest.cursor(10, page.nextCursor, defaultLimit = 50, maxLimit = 100),
            )
        assertThat(next.items.map { it.membershipId }).doesNotContain(page.items.single().membershipId)
        assertThat(page.items.single().maskedEmail).isEqualTo("m***@example.com")
    }

    @Test
    fun `validateMembershipEdits rejects out of club ids`() {
        val otherClubMembershipId = UUID.fromString("00000000-0000-0000-0000-000000000901")

        assertThat(adapter.validateMembershipEdits(clubId, setOf(otherClubMembershipId))).isFalse()
    }

    @Test
    fun `listDispatches returns masked audit rows`() {
        val stored = insertManualDispatchFixture()

        val page =
            adapter.listDispatches(
                clubId,
                sessionId,
                NotificationEventType.SESSION_REMINDER_DUE,
                PageRequest.cursor(10, null, defaultLimit = 50, maxLimit = 100),
            )

        assertThat(page.items.map { it.manualDispatchId }).contains(stored.manualDispatchId)
        assertThat(page.items.single { it.manualDispatchId == stored.manualDispatchId }.requestedBy)
            .isEqualTo("h***@example.com")
    }

    @Test
    fun `host sees the version at dispatch even when a later edit is restored`() {
        val stored = insertManualDispatchFixture()
        val ids = List(3) { UUID.randomUUID().toString() }
        val source = "d".repeat(64)

        fun version(
            index: Int,
            value: String,
        ) {
            jdbcTemplate.update(
                """
                insert into session_record_revisions (
                  id, session_id, club_id, version, source, snapshot_json, snapshot_sha256, applied_by_membership_id, applied_at
                 ) values (?, ?, ?, ?, 'MANUAL',
                  json_object('schema', 'readmates-session-record:v1', 'publicationSummary', ?,
                    'feedbackDocument', json_object('title', 'same', 'markdown', ?)), ?, ?, timestampadd(day, ?, utc_timestamp(6)))
                """.trimIndent(),
                ids[index],
                sessionId.toString(),
                clubId.toString(),
                900000 + index,
                if (index == 1) "edited" else "original",
                if (index == 1) "new feedback" else "old feedback",
                value,
                hostMembershipId.toString(),
                if (index == 0) -1 else index,
            )
        }

        fun history() =
            adapter
                .listDispatches(clubId, sessionId, null, PageRequest.cursor(10, null, defaultLimit = 50, maxLimit = 100))
                .items
                .single { it.manualDispatchId == stored.manualDispatchId }

        try {
            version(0, source)
            assertThat(history().currentRecordVersion).isNull()
            jdbcTemplate.update(
                "update notification_manual_dispatches set event_type = 'SESSION_RECORD_UPDATED', content_revision = ? where id = ?",
                source,
                stored.manualDispatchId.toString(),
            )
            assertThat(history().sameRecordContent).isTrue()
            version(1, "e".repeat(64))
            val changed = history()
            assertThat(changed.announcedRecordVersion).isEqualTo(900000L)
            assertThat(changed.currentRecordVersion).isEqualTo(900001L)
            assertThat(changed.sameRecordContent).isFalse()
            assertThat(changed.changedSections).containsExactly("SUMMARY", "FEEDBACK")
            version(2, source)
            assertThat(history().changedSections).isEmpty()
            assertThat(history().sameRecordContent).isTrue()
            jdbcTemplate.update(
                "update notification_manual_dispatches set content_revision = ? where id = ?",
                "f".repeat(64),
                stored.manualDispatchId.toString(),
            )
            assertThat(history().announcedRecordVersion).isNull()
        } finally {
            ids.forEach { jdbcTemplate.update("delete from session_record_revisions where id = ?", it) }
        }
    }

    @Test
    fun `record preview uses frozen channel membership including a first time attendee and a removed recipient`() {
        val first = membershipId("member1@example.com")
        val second = membershipId("member2@example.com")
        val record = selection().copy(eventType = NotificationEventType.SESSION_RECORD_UPDATED)
        val previous = record.copy(excludedMembershipIds = listOf(second))
        val targets = adapter.previewTargets(clubId, previous)
        val payload =
            NotificationManualDispatchPayload(
                id = UUID.randomUUID(),
                requestedByMembershipId = hostMembershipId,
                requestedChannels = previous.requestedChannels,
                audience = previous.audience,
                targetMembershipIds = targets.targetMembershipIds,
                inAppMembershipIds = targets.inAppMembershipIds,
                emailMembershipIds = targets.emailMembershipIds,
            )
        adapter.insertManualDispatch(
            clubId,
            hostMembershipId,
            previous,
            NotificationEventPayload(sessionId = sessionId, manualDispatch = payload),
            targets,
            false,
        )
        val current = record.copy(excludedMembershipIds = listOf(first), requestedChannels = ManualNotificationRequestedChannels.IN_APP)
        val compared = requireNotNull(adapter.previewTargets(clubId, current).comparison)
        val app = requireNotNull(compared.inApp)
        assertThat(app.kept).isEqualTo(targets.finalTargetCount - 1)
        assertThat(app.added).isOne()
        assertThat(app.removed).isOne()
        assertThat(requireNotNull(compared.email).removed).isEqualTo(targets.emailEligibleCount)
        assertThat(adapter.previewTargets(clubId, selection()).comparison).isNull()
    }

    @Test
    fun `different tab must review a new notice but a lost response reuses its receipt`() {
        val now = OffsetDateTime.of(2026, 12, 22, 0, 0, 0, 0, ZoneOffset.UTC)
        val type = NotificationEventType.FEEDBACK_DOCUMENT_PUBLISHED
        val revision = requireNotNull(adapter.findSessionContext(clubId, sessionId)?.contentRevision(type))
        val notice = selection().copy(eventType = type, contentRevision = revision)
        val first = insertLockTestPreview(now, notice)
        val stale = insertLockTestPreview(now, notice)
        val saved = confirmed(confirm(first, now, notice))
        val repeated = confirmed(confirm(first, now, notice))
        assertThat(repeated.eventId).isEqualTo(saved.eventId)
        assertThat(confirm(stale, now, notice))
            .isEqualTo(ManualNotificationConfirmAttempt.Rejected(ManualNotificationConfirmRejection.RECIPIENTS_CHANGED))
        assertThat(previewManualDispatchCount(stale)).isZero()
        val current = requireNotNull(adapter.previewTargets(clubId, notice).comparison)
        assertThat(requireNotNull(current.inApp).added).isZero()
        assertThat(requireNotNull(current.email).removed).isZero()
    }

    @Test
    fun `another record request invalidates the target preview even when every member is unchanged`() {
        val record = selection().copy(eventType = NotificationEventType.SESSION_RECORD_UPDATED)
        val before = adapter.previewTargets(clubId, record)
        val event = insertManualDispatchFixture("comparison").eventId
        jdbcTemplate.update(
            "update notification_manual_dispatches set event_type = 'FEEDBACK_DOCUMENT_PUBLISHED' where event_id = ?",
            event.toString(),
        )
        val after = adapter.previewTargets(clubId, record)
        assertThat(requireNotNull(after.comparison).inApp).isNull()
        assertThat(after.targetMembershipIds).isEqualTo(before.targetMembershipIds)
        assertThat(after.snapshotHash()).isNotEqualTo(before.snapshotHash())
    }

    @Test
    fun `existing read notice reflects only visible changes for its active attendee`() {
        TransactionTemplate(transactionManager).executeWithoutResult { transaction ->
            transaction.setRollbackOnly()
            val member = membershipId("member1@example.com")
            val event = insertManualDispatchFixture("read-versions").eventId
            val inbox = JdbcMemberNotificationAdapter(jdbcTemplate)
            val cursor = PageRequest.cursor(10, null, defaultLimit = 50, maxLimit = 100)

            fun changed() =
                inbox
                    .listForMembership(clubId, member, cursor)
                    .items
                    .single()
                    .contentChanged

            seedReadNotice(event, member)
            assertThat(changed()).isFalse()
            jdbcTemplate.update("update sessions set state = 'PUBLISHED' where id = ?", sessionId.toString())
            assertThat(changed()).isTrue()
            assertThat(inbox.unreadCount(clubId, member)).isZero()
            assertThat(inbox.listForMembership(clubId, hostMembershipId, cursor).items).isEmpty()
            jdbcTemplate.update(
                "update session_participants set attendance_status = 'ABSENT' where session_id = ? and membership_id = ?",
                sessionId.toString(),
                member.toString(),
            )
            assertThat(changed()).isFalse()
            jdbcTemplate.update(
                "update session_participants set attendance_status = 'ATTENDED' where session_id = ? and membership_id = ?",
                sessionId.toString(),
                member.toString(),
            )
            checkListEdits(::changed)
            jdbcTemplate.update("update notification_manual_dispatches set content_revision = null where event_id = ?", event.toString())
            assertThat(changed()).isFalse()
        }
    }

    private fun checkListEdits(changed: () -> Boolean) {
        fun edit(
            version: Int,
            entries: String,
        ) {
            jdbcTemplate.update(
                """
                update session_record_revisions
                set snapshot_json = json_set(snapshot_json, '$.publicationSummary', 'a', '$.oneLineReviews', cast(? as json))
                where session_id = ? and version = ?
                """.trimIndent(),
                entries,
                sessionId.toString(),
                version,
            )
        }

        val entry = """[{"text":"첫 한줄평"}]"""
        edit(900000, "[]")
        edit(900001, entry)
        assertThat(changed()).isTrue()
        edit(900000, entry)
        assertThat(changed()).isFalse()
        edit(900001, "[]")
        assertThat(changed()).isTrue()
    }

    @Test
    fun `notice order is personal across pages with equal timestamps and disappears after attendance changes`() {
        TransactionTemplate(transactionManager).executeWithoutResult { transaction ->
            transaction.setRollbackOnly()
            val member = membershipId("member1@example.com")
            val inbox = JdbcMemberNotificationAdapter(jdbcTemplate)

            fun page(cursor: String?) =
                inbox.listForMembership(clubId, member, PageRequest.cursor(1, cursor, defaultLimit = 50, maxLimit = 100))

            jdbcTemplate.update("update sessions set state = 'PUBLISHED' where id = ?", sessionId.toString())
            seedReadNotice(insertManualDispatchFixture("shared").eventId, member)
            seedReadNotice(insertManualDispatchFixture("another-reader").eventId, hostMembershipId, false)
            assertThat(page(null).items.single().sequence).isNull()
            seedReadNotice(insertManualDispatchFixture("repeat").eventId, member, false)
            jdbcTemplate.update(
                "update member_notifications set created_at = utc_timestamp(6) where recipient_membership_id = ?",
                member.toString(),
            )
            val first = page(null)
            assertThat(first.items.single().sequence).isEqualTo("LATEST")
            assertThat(page(requireNotNull(first.nextCursor)).items.single().sequence).isEqualTo("EARLIER")
            jdbcTemplate.update(
                "update session_participants set attendance_status = 'ABSENT' where session_id = ? and membership_id = ?",
                sessionId.toString(),
                member.toString(),
            )
            assertThat(page(null).items.single().sequence).isNull()
        }
    }

    private fun seedReadNotice(
        event: UUID,
        member: UUID,
        revisions: Boolean = true,
    ) {
        jdbcTemplate.update(
            """
            update notification_manual_dispatches set event_type = 'SESSION_RECORD_UPDATED', content_revision = repeat('a', 64)
            where event_id = ?
            """.trimIndent(),
            event.toString(),
        )
        jdbcTemplate.update(
            """
            insert into notification_deliveries (id, event_id, club_id, recipient_membership_id, channel, status, dedupe_key)
            values (uuid(), ?, ?, ?, 'IN_APP', 'SENT', uuid())
            """.trimIndent(),
            event.toString(),
            clubId.toString(),
            member.toString(),
        )
        jdbcTemplate.update(
            """
            insert into member_notifications
              (id, event_id, delivery_id, club_id, recipient_membership_id, event_type, title, body, deep_link_path, read_at)
            select uuid(), event_id, id, club_id, recipient_membership_id,
                   'SESSION_RECORD_UPDATED', 'notice', 'record', '/app', utc_timestamp(6)
            from notification_deliveries where event_id = ?
            """.trimIndent(),
            event.toString(),
        )
        if (!revisions) return
        listOf("a", "b").forEachIndexed { index, text ->
            jdbcTemplate.update(
                """
                insert into session_record_revisions
                  (id, session_id, club_id, version, source, snapshot_json, snapshot_sha256, applied_by_membership_id, applied_at)
                values (uuid(), ?, ?, ?, 'MANUAL', json_object('schema', 'readmates-session-record:v1', 'publicationSummary', ?),
                        repeat(?, 64), ?, timestampadd(day, ?, utc_timestamp(6)))
                """.trimIndent(),
                sessionId.toString(),
                clubId.toString(),
                900000 + index,
                text,
                text,
                hostMembershipId.toString(),
                if (index == 0) -1 else 1,
            )
        }
    }

    @Test
    fun `dispatch results keep failures separate from another request in the same meeting`() {
        val first = insertManualDispatchFixture("with-failure")
        val other = insertManualDispatchFixture("without-failure")
        jdbcTemplate.update(
            """
            insert into notification_deliveries (id, event_id, club_id, recipient_membership_id, channel, status, dedupe_key)
            values (uuid(), ?, ?, ?, 'EMAIL', 'FAILED', uuid()), (uuid(), ?, ?, ?, 'IN_APP', 'SENT', uuid())
            """.trimIndent(),
            first.eventId.toString(),
            clubId.toString(),
            hostMembershipId.toString(),
            other.eventId.toString(),
            clubId.toString(),
            hostMembershipId.toString(),
        )
        val page = adapter.listDispatches(clubId, sessionId, null, PageRequest.cursor(10, null, defaultLimit = 50, maxLimit = 100))
        val failed = requireNotNull(page.items.single { it.eventId == first.eventId }.delivery)
        val delivered = requireNotNull(page.items.single { it.eventId == other.eventId }.delivery)
        assertThat(failed.emailRetry).isOne()
        assertThat(failed.nextRetryAt).isNotNull()
        assertThat(failed.appSent).isZero()
        assertThat(delivered.emailRetry).isZero()
        assertThat(delivered.nextRetryAt).isNull()
        assertThat(delivered.appSent).isOne()
    }

    @Test
    fun `listDispatches continues without duplicate ids`() {
        val storedIds =
            (1..3)
                .map { index -> insertManualDispatchFixture("manual-dispatch-page-$index").manualDispatchId }
                .toSet()

        val first =
            adapter.listDispatches(
                clubId,
                sessionId,
                NotificationEventType.SESSION_REMINDER_DUE,
                PageRequest.cursor(2, null, defaultLimit = 50, maxLimit = 100),
            )
        val second =
            adapter.listDispatches(
                clubId,
                sessionId,
                NotificationEventType.SESSION_REMINDER_DUE,
                PageRequest.cursor(2, first.nextCursor, defaultLimit = 50, maxLimit = 100),
            )

        assertThat(first.items).hasSize(2)
        assertThat(first.nextCursor).isNotBlank()
        assertThat(second.items).hasSize(1)
        assertThat(second.nextCursor).isNull()
        assertThat(first.items.map { it.manualDispatchId }).doesNotContainAnyElementsOf(
            second.items.map { it.manualDispatchId },
        )
        assertThat((first.items + second.items).map { it.manualDispatchId })
            .containsExactlyInAnyOrderElementsOf(storedIds)
    }

    @Test
    fun `insertPreview and findPreview round trip host scoped preview`() {
        val expiresAt = OffsetDateTime.of(2026, 5, 13, 9, 10, 0, 0, ZoneOffset.UTC)

        val selectionHash = "388bfc07eacd106f40fd7d98d76d77e66b1226e28bf3bb4b34519b32fe6ffb36"
        val targetSnapshotHash = "89613ad89b63f48a69300f5986783c5b779272de3aa2d0248592452d43863d58"
        val id = adapter.insertPreview(clubId, hostMembershipId, selectionHash, targetSnapshotHash, expiresAt)
        val record = adapter.findPreview(id, clubId, hostMembershipId)

        assertThat(record!!.selectionHash).isEqualTo(selectionHash)
        assertThat(record.targetSnapshotHash).isEqualTo(targetSnapshotHash)
        assertThat(record.expiresAt).isEqualTo(expiresAt)
    }

    @Test
    fun `confirm waits for the preview row lock before consuming it`() {
        val now = OffsetDateTime.of(2026, 7, 23, 0, 0, 0, 0, ZoneOffset.UTC)
        val currentSelection = selection()
        val previewId = insertLockTestPreview(now, currentSelection)
        val executor = Executors.newSingleThreadExecutor()

        openProbeConnection().use { sessionLock ->
            sessionLock.autoCommit = false
            sessionLock
                .prepareStatement(
                    "select id from sessions where club_id = ? and id = ? for update",
                ).use { statement ->
                    statement.setString(1, clubId.toString())
                    statement.setString(2, sessionId.toString())
                    statement.executeQuery().use { resultSet -> assertThat(resultSet.next()).isTrue() }
                }
            val confirmation =
                CompletableFuture.supplyAsync(
                    { confirm(previewId, now, currentSelection) },
                    executor,
                )

            try {
                assertThatThrownBy { confirmation.get(250, TimeUnit.MILLISECONDS) }
                    .isInstanceOf(TimeoutException::class.java)
                assertConfirmOwnsPreviewRow(previewId)
                sessionLock.commit()

                val stored = confirmed(confirmation.get(10, TimeUnit.SECONDS))
                assertThat(stored.status).isEqualTo(ManualNotificationConfirmInsertStatus.CREATED)
                assertThat(eventCount(stored.eventId)).isEqualTo(1)
                assertThat(previewManualDispatchCount(previewId)).isEqualTo(1)
            } finally {
                if (!sessionLock.autoCommit) {
                    sessionLock.rollback()
                }
                executor.shutdownNow()
            }
        }
    }

    @Test
    fun `insertManualDispatch writes event outbox and audit row`() {
        val dispatchId = UUID.nameUUIDFromBytes("manual-dispatch".toByteArray())
        val payload =
            NotificationEventPayload(
                sessionId = sessionId,
                sessionNumber = 7,
                bookTitle = "Example Book",
                manualDispatch =
                    NotificationManualDispatchPayload(
                        id = dispatchId,
                        source = NotificationDispatchSource.MANUAL,
                        requestedByMembershipId = hostMembershipId,
                        requestedChannels = ManualNotificationRequestedChannels.BOTH,
                        audience = ManualNotificationAudience.ALL_ACTIVE_MEMBERS,
                        contentRevision = reminderRevision(),
                        resend = true,
                        sendMode = ManualNotificationSendMode.NOW,
                    ),
            )

        val stored =
            adapter.insertManualDispatch(
                clubId = clubId,
                hostMembershipId = hostMembershipId,
                selection = selection(),
                payload = payload,
                targetSnapshot = ManualNotificationTargetSnapshot(3, 0, 0, 3, 3, 2, 1, 0),
                resend = true,
            )

        assertThat(stored.manualDispatchId).isEqualTo(dispatchId)
        assertThat(eventCount(stored.eventId)).isEqualTo(1)
        assertThat(manualDispatchCount(dispatchId)).isEqualTo(1)
    }

    private val deliveryOwner =
        CurrentPlatformAdmin(UUID.fromString("00000000-0000-0000-0000-000000000901"), "owner@example.test", PlatformAdminRole.OWNER)

    private fun delayedFeedback(
        resend: Boolean = false,
        channels: ManualNotificationRequestedChannels = ManualNotificationRequestedChannels.IN_APP,
    ): RecordDeliveryRecovery {
        val now = OffsetDateTime.now(ZoneOffset.UTC)
        val event = NotificationEventType.FEEDBACK_DOCUMENT_PUBLISHED
        val context = requireNotNull(adapter.findSessionContext(clubId, sessionId))
        val selected =
            selection(requestedChannels = channels).copy(
                eventType = event,
                audience = ManualNotificationAudience.CONFIRMED_ATTENDEES,
                contentRevision = requireNotNull(context.contentRevision(event)),
            )
        val preview = insertLockTestPreview(now, selected)
        val sent = confirmed(confirm(preview, now, selected, resend = resend))
        jdbcTemplate.update(
            """
            update notification_event_outbox set status = 'PUBLISHED', published_at = utc_timestamp(6) - interval 3 minute
            where id = ?
            """.trimIndent(),
            sent.eventId.toString(),
        )
        val count =
            jdbcTemplate.queryForObject(
                "select expected_in_app_count from notification_manual_dispatches where event_id = ?",
                Int::class.java,
                sent.eventId.toString(),
            )
        val email =
            jdbcTemplate.queryForObject(
                "select expected_email_count from notification_manual_dispatches where event_id = ?",
                Int::class.java,
                sent.eventId.toString(),
            )
        return RecordDeliveryRecovery(clubId, sent.eventId, sent.manualDispatchId, requireNotNull(count), requireNotNull(email))
    }

    private fun countRows(
        command: RecordDeliveryRecovery,
        table: String,
    ) = jdbcTemplate.queryForObject("select count(*) from $table where event_id = ?", Int::class.java, command.eventId.toString())

    private fun clearAudit(command: RecordDeliveryRecovery) {
        jdbcTemplate.update(
            "delete from platform_audit_events where event_type = 'ADMIN_RECORD_DELIVERY_RECOVERED' and metadata_json->>'$.eventId' = ?",
            command.eventId.toString(),
        )
    }

    @Test
    fun `recovery requires a matching delayed event and rolls back the complete plan when audit fails`() {
        val command = delayedFeedback()
        val owner = deliveryOwner
        assertThat(command.appCount).isPositive()
        try {
            assertThatThrownBy { recovery.recover(owner.copy(role = PlatformAdminRole.OPERATOR), command) }
                .isInstanceOf(AccessDeniedException::class.java)
            assertThatThrownBy { recovery.recover(owner, command.copy(clubId = UUID.randomUUID())) }
                .isInstanceOf(NotificationApplicationException::class.java)
            assertThatThrownBy { recovery.recover(owner, command.copy(appCount = command.appCount + 1)) }
                .isInstanceOf(NotificationApplicationException::class.java)
            assertThatThrownBy { recovery.recover(owner.copy(userId = UUID.randomUUID()), command) }
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException::class.java)
            assertThat(countRows(command, "notification_deliveries")).isZero()
            assertThat(countRows(command, "member_notifications")).isZero()
            val receipt = recovery.recover(owner, command)
            assertThat(receipt.appRegistered).isEqualTo(command.appCount)
            assertThatThrownBy { recovery.recover(owner, command) }.isInstanceOf(NotificationApplicationException::class.java)
            planning.persistPlannedDeliveries(requireNotNull(outbox.loadMessage(command.eventId)))
            assertThat(countRows(command, "member_notifications")).isEqualTo(command.appCount)
            assertThat(countRows(command, "notification_deliveries")).isEqualTo(command.appCount)
        } finally {
            clearAudit(command)
        }
    }

    @Test
    fun `late original and owner recovery race on a single event without duplicate inbox rows`() {
        val command = delayedFeedback()
        val message = requireNotNull(outbox.loadMessage(command.eventId))
        val gate = CountDownLatch(1)
        val pool = Executors.newFixedThreadPool(2)
        try {
            val consumer =
                pool.submit<Int> {
                    gate.await()
                    planning.persistPlannedDeliveries(message).size
                }
            val owner =
                pool.submit<Boolean> {
                    gate.await()
                    try {
                        recovery.recover(deliveryOwner, command)
                        true
                    } catch (_: NotificationApplicationException) {
                        false
                    }
                }
            gate.countDown()
            assertThat(consumer.get(10, TimeUnit.SECONDS)).isEqualTo(command.appCount)
            owner.get(10, TimeUnit.SECONDS)
            assertThat(countRows(command, "member_notifications")).isEqualTo(command.appCount)
            assertThat(countRows(command, "notification_deliveries")).isEqualTo(command.appCount)
        } finally {
            pool.shutdownNow()
            clearAudit(command)
        }
    }

    @Test
    fun `recovery defers email to the worker which respects an opt out after confirmation`() {
        val command = delayedFeedback(channels = ManualNotificationRequestedChannels.BOTH)
        assertThat(command.emailCount).isPositive()
        val runtime = NotificationRuntimeProperties(enabled = true, senderEmail = "club@example.com", senderName = "Club")
        val enabled = JdbcNotificationDeliveryAdapter(jdbcTemplate, objectMapper, "https://example.com", runtime)
        val disabled = JdbcNotificationDeliveryAdapter(jdbcTemplate, objectMapper, "https://example.com", runtime.copy(enabled = false))
        val message = requireNotNull(outbox.loadMessage(command.eventId))
        val recipient = requireNotNull(message.payload.manualDispatch).emailMembershipIds.first()
        TransactionTemplate(transactionManager).executeWithoutResult { tx ->
            tx.setRollbackOnly()
            assertThat(disabled.restore(command)).isNull()
            jdbcTemplate.update(
                """
                insert into notification_preferences (membership_id, club_id, email_enabled) values (?, ?, false)
                on duplicate key update email_enabled = false
                """.trimIndent(),
                recipient.toString(),
                clubId.toString(),
            )
            val receipt = requireNotNull(enabled.restore(command))
            assertThat(receipt.emailQueued).isEqualTo(command.emailCount)
            assertThat(receipt.appRegistered).isEqualTo(command.appCount)
            val mail =
                enabled.persistPlannedDeliveries(message).single {
                    it.channel == NotificationChannel.EMAIL && it.recipientMembershipId == recipient
                }
            assertThat(enabled.claimEmailDelivery(mail.id)).isNull()
            val status =
                jdbcTemplate.queryForObject(
                    "select status from notification_deliveries where id = ?",
                    String::class.java,
                    mail.id.toString(),
                )
            assertThat(status).isEqualTo("SKIPPED")
            assertThat(countRows(command, "member_notifications")).isEqualTo(command.appCount)
        }
    }

    @Test
    fun `neither recovery nor late original can announce replaced feedback`() {
        val command = delayedFeedback()
        val message = requireNotNull(outbox.loadMessage(command.eventId))
        TransactionTemplate(transactionManager).executeWithoutResult { tx ->
            tx.setRollbackOnly()
            jdbcTemplate.update(
                "update session_feedback_documents set version = version + 1 where club_id = ? and session_id = ?",
                clubId.toString(),
                sessionId.toString(),
            )
            assertThatThrownBy { recovery.recover(deliveryOwner, command) }.isInstanceOf(NotificationApplicationException::class.java)
            assertThat(planning.persistPlannedDeliveries(message)).isEmpty()
            assertThat(countRows(command, "notification_deliveries")).isZero()
        }
    }

    @Test
    fun `later resend supersedes the unstarted original on both paths`() {
        val original = delayedFeedback()
        jdbcTemplate.update(
            "update notification_event_outbox set published_at = utc_timestamp(6) - interval 6 minute where id = ?",
            original.eventId.toString(),
        )
        val latest = delayedFeedback(resend = true)
        val operations = JdbcAdminNotificationOperationsAdapter(jdbcTemplate, NotificationRuntimeProperties())
        val page = PageRequest.cursor(5, null, defaultLimit = 50, maxLimit = 100)
        val waiting = operations.listEvents(AdminNotificationFilter(clubId = clubId, waitingOnly = true), page)
        assertThat(waiting.items.map { it.eventId }).containsExactly(latest.eventId)
        assertThatThrownBy { recovery.recover(deliveryOwner, original) }.isInstanceOf(NotificationApplicationException::class.java)
        assertThat(planning.persistPlannedDeliveries(requireNotNull(outbox.loadMessage(original.eventId)))).isEmpty()
        planning.persistPlannedDeliveries(requireNotNull(outbox.loadMessage(latest.eventId)))
        assertThat(countRows(original, "member_notifications")).isZero()
        assertThat(countRows(latest, "member_notifications")).isEqualTo(latest.appCount)
    }

    @Test
    fun `published notice without deliveries blocks only a fresh resend until the first row or the deadline`() {
        val now = OffsetDateTime.now(ZoneOffset.UTC)
        val current = selection()
        val snapshot = adapter.previewTargets(clubId, current)

        fun preview() = adapter.insertPreview(clubId, hostMembershipId, "a".repeat(64), snapshot.snapshotHash(), now.plusMinutes(10))

        val operations = JdbcAdminNotificationOperationsAdapter(jdbcTemplate, NotificationRuntimeProperties())
        val page = PageRequest.cursor(1, null, defaultLimit = 50, maxLimit = 100)
        val filter = AdminNotificationFilter(clubId = clubId, waitingOnly = true)
        val before = operations.snapshot().outboxSummary.waitingOverTwoMinutes
        val original = preview()
        val event = confirmed(confirm(original, now, current)).eventId.toString()
        val second = preview()
        jdbcTemplate.update(
            "update notification_event_outbox set status = 'PUBLISHED', published_at = utc_timestamp(6) where id = ?",
            event,
        )
        assertThat(confirmed(confirm(original, now, current)).status).isEqualTo(ManualNotificationConfirmInsertStatus.ALREADY_CONSUMED)
        assertThat(confirm(second, now, current, resend = true))
            .isEqualTo(ManualNotificationConfirmAttempt.Rejected(ManualNotificationConfirmRejection.DELIVERY_PENDING))
        val recent = { adapter.recentDispatches(clubId, sessionId, current.eventType, current.contentRevision).first() }
        assertThat(recent().resendAfter).isNotNull()
        val waiting = operations.listEvents(filter, page).items.single()
        assertThat(waiting.eventId.toString()).isEqualTo(event)
        assertThat(operations.listEvents(filter.copy(clubId = UUID.randomUUID()), page).items).isEmpty()
        assertThat(operations.snapshot().outboxSummary.waitingOverTwoMinutes).isEqualTo(before)
        jdbcTemplate.update(
            """
            insert into notification_deliveries (id, event_id, club_id, recipient_membership_id, channel, status, dedupe_key)
            values (uuid(), ?, ?, ?, 'IN_APP', 'SENT', uuid())
            """.trimIndent(),
            event,
            clubId.toString(),
            hostMembershipId.toString(),
        )
        assertThat(recent().resendAfter).isNull()
        assertThat(operations.listEvents(filter, page).items).isEmpty()
        jdbcTemplate.update("delete from notification_deliveries where event_id = ?", event)
        jdbcTemplate.update("update notification_event_outbox set published_at = utc_timestamp(6) - interval 5 minute where id = ?", event)
        assertThat(recent().resendAfter).isNull()
        assertThat(operations.snapshot().outboxSummary.waitingOverTwoMinutes).isEqualTo(before + 1)
        assertThat(confirmed(confirm(second, now, current, resend = true)).status).isEqualTo(ManualNotificationConfirmInsertStatus.CREATED)
    }

    @Test
    fun `confirm replays persisted summary after revision member channel and ttl changes`() {
        val now = OffsetDateTime.of(2026, 7, 23, 0, 0, 0, 0, ZoneOffset.UTC)
        val currentSelection = selection()
        val snapshot = adapter.previewTargets(clubId, currentSelection)
        val previewId =
            adapter.insertPreview(
                clubId,
                hostMembershipId,
                "a".repeat(64),
                snapshot.snapshotHash(),
                now.plusMinutes(10),
            )
        val first = confirmed(confirm(previewId, now, currentSelection))
        val mutableMembershipId = snapshot.emailMembershipIds.first { it != hostMembershipId }
        val originalState = mutableReplayState(mutableMembershipId)

        try {
            makeReplayStateIneligible(mutableMembershipId, originalState.date.plusDays(1))
            val second = confirmed(confirm(previewId, now.plusMinutes(11), currentSelection))

            assertThat(first.status).isEqualTo(ManualNotificationConfirmInsertStatus.CREATED)
            assertThat(second.status).isEqualTo(ManualNotificationConfirmInsertStatus.ALREADY_CONSUMED)
            assertThat(first.eventId).isEqualTo(second.eventId)
            assertThat(first.manualDispatchId).isEqualTo(second.manualDispatchId)
            assertThat(first.createdAt).isEqualTo(second.createdAt)
            assertThat(second.summary).isEqualTo(first.summary)
            assertThat(second.summary.targetCount).isEqualTo(snapshot.finalTargetCount)
            assertThat(second.summary.expectedInAppCount).isEqualTo(snapshot.inAppEligibleCount)
            assertThat(second.summary.expectedEmailCount).isEqualTo(snapshot.emailEligibleCount)
            assertThat(eventCount(first.eventId)).isEqualTo(1)
            assertThat(previewManualDispatchCount(previewId)).isEqualTo(1)
        } finally {
            restoreMutableReplayState(mutableMembershipId, originalState)
        }
    }

    @Test
    fun `distinct previews confirmed concurrently create one dispatch without resend approval`() {
        val now = OffsetDateTime.of(2026, 7, 23, 0, 0, 0, 0, ZoneOffset.UTC)
        val currentSelection = selection()
        val snapshot = adapter.previewTargets(clubId, currentSelection)
        val previewIds =
            listOf(
                adapter.insertPreview(
                    clubId,
                    hostMembershipId,
                    "a".repeat(64),
                    snapshot.snapshotHash(),
                    now.plusMinutes(10),
                ),
                adapter.insertPreview(
                    clubId,
                    hostMembershipId,
                    "a".repeat(64),
                    snapshot.snapshotHash(),
                    now.plusMinutes(10),
                ),
            )
        val start = CountDownLatch(1)
        val executor = Executors.newFixedThreadPool(2)

        try {
            val results =
                previewIds.mapIndexed { index, previewId ->
                    CompletableFuture.supplyAsync(
                        {
                            start.await()
                            adapter.confirmManualDispatch(
                                ManualNotificationConfirmTransactionInput(
                                    previewId = previewId,
                                    clubId = clubId,
                                    hostMembershipId = hostMembershipId,
                                    selectionHash = "a".repeat(64),
                                    now = now,
                                    selection = currentSelection,
                                    resendConfirmed = false,
                                ),
                            )
                        },
                        executor,
                    )
                }
            start.countDown()
            val stored = results.map { it.get() }

            assertThat(stored)
                .describedAs("confirmation attempts")
                .allMatch { it is ManualNotificationConfirmAttempt.Confirmed }
            val dispatches = stored.map { (it as ManualNotificationConfirmAttempt.Confirmed).dispatch }
            assertThat(dispatches.count { it.status == ManualNotificationConfirmInsertStatus.CREATED }).isEqualTo(1)
            assertThat(dispatches.count { it.status == ManualNotificationConfirmInsertStatus.DUPLICATE }).isEqualTo(1)
            assertThat(revisionManualDispatchCount(currentSelection.contentRevision)).isEqualTo(1)
        } finally {
            executor.shutdownNow()
        }
    }

    @Test
    @Suppress("LongMethod")
    fun `different hosts confirm the same revision concurrently without deadlock or duplicate outbox`() {
        val now = OffsetDateTime.of(2026, 7, 23, 0, 0, 0, 0, ZoneOffset.UTC)
        val secondHostMembershipId = membershipId("member1@example.com")
        val currentSelection = selection()
        val snapshot = adapter.previewTargets(clubId, currentSelection)
        val start = CountDownLatch(1)
        val executor = Executors.newFixedThreadPool(2)

        try {
            jdbcTemplate.update(
                "update memberships set role = 'HOST' where club_id = ? and id = ?",
                clubId.toString(),
                secondHostMembershipId.toString(),
            )
            val hosts = listOf(hostMembershipId, secondHostMembershipId)
            val previewIds =
                hosts.map { membershipId ->
                    adapter.insertPreview(
                        clubId,
                        membershipId,
                        "a".repeat(64),
                        snapshot.snapshotHash(),
                        now.plusMinutes(10),
                    )
                }
            val results =
                previewIds.zip(hosts).map { (previewId, membershipId) ->
                    CompletableFuture.supplyAsync(
                        {
                            start.await()
                            adapter.confirmManualDispatch(
                                ManualNotificationConfirmTransactionInput(
                                    previewId = previewId,
                                    clubId = clubId,
                                    hostMembershipId = membershipId,
                                    selectionHash = "a".repeat(64),
                                    now = now,
                                    selection = currentSelection,
                                    resendConfirmed = false,
                                ),
                            )
                        },
                        executor,
                    )
                }

            start.countDown()
            val attempts = results.map { it.get() }

            assertThat(attempts)
                .describedAs("confirmation attempts")
                .allMatch { it is ManualNotificationConfirmAttempt.Confirmed }
            val dispatches = attempts.map { (it as ManualNotificationConfirmAttempt.Confirmed).dispatch }
            assertThat(dispatches.count { it.status == ManualNotificationConfirmInsertStatus.CREATED }).isEqualTo(1)
            assertThat(dispatches.count { it.status == ManualNotificationConfirmInsertStatus.DUPLICATE }).isEqualTo(1)
            assertThat(revisionManualDispatchCount(currentSelection.contentRevision)).isEqualTo(1)
        } finally {
            executor.shutdownNow()
            jdbcTemplate.update(
                "update memberships set role = 'MEMBER' where club_id = ? and id = ?",
                clubId.toString(),
                secondHostMembershipId.toString(),
            )
        }
    }

    @Test
    @Suppress("LongMethod")
    fun `different hosts confirm different sessions concurrently with the shared club lock`() {
        val now = OffsetDateTime.of(2026, 7, 23, 0, 0, 0, 0, ZoneOffset.UTC)
        val secondSessionId = UUID.fromString("00000000-0000-0000-0000-000000000302")
        val secondHostMembershipId = membershipId("member1@example.com")
        val firstSelection = selection()
        val start = CountDownLatch(1)
        val executor = Executors.newFixedThreadPool(2)

        try {
            jdbcTemplate.update(
                "update memberships set role = 'HOST' where club_id = ? and id = ?",
                clubId.toString(),
                secondHostMembershipId.toString(),
            )
            jdbcTemplate.update(
                "update sessions set state = 'DRAFT', visibility = 'HOST_ONLY' where club_id = ? and id = ?",
                clubId.toString(),
                secondSessionId.toString(),
            )
            val secondSelection = selection(sessionId = secondSessionId)
            val attempts =
                listOf(
                    hostMembershipId to firstSelection,
                    secondHostMembershipId to secondSelection,
                ).map { (membershipId, currentSelection) ->
                    val snapshot = adapter.previewTargets(clubId, currentSelection)
                    val previewId =
                        adapter.insertPreview(
                            clubId,
                            membershipId,
                            "a".repeat(64),
                            snapshot.snapshotHash(),
                            now.plusMinutes(10),
                        )
                    CompletableFuture.supplyAsync(
                        {
                            start.await()
                            adapter.confirmManualDispatch(
                                ManualNotificationConfirmTransactionInput(
                                    previewId = previewId,
                                    clubId = clubId,
                                    hostMembershipId = membershipId,
                                    selectionHash = "a".repeat(64),
                                    now = now,
                                    selection = currentSelection,
                                    resendConfirmed = false,
                                ),
                            )
                        },
                        executor,
                    )
                }

            start.countDown()
            val confirmed = attempts.map { it.get(10, TimeUnit.SECONDS) }

            assertThat(confirmed)
                .allMatch {
                    it is ManualNotificationConfirmAttempt.Confirmed &&
                        it.dispatch.status == ManualNotificationConfirmInsertStatus.CREATED
                }
            assertThat(revisionManualDispatchCount(firstSelection.contentRevision)).isEqualTo(1)
            assertThat(
                revisionManualDispatchCount(
                    secondSelection.contentRevision,
                    secondSelection.sessionId,
                ),
            ).isEqualTo(1)
        } finally {
            executor.shutdownNow()
            jdbcTemplate.update(
                "update memberships set role = 'MEMBER' where club_id = ? and id = ?",
                clubId.toString(),
                secondHostMembershipId.toString(),
            )
            jdbcTemplate.update(
                "update sessions set state = 'PUBLISHED', visibility = 'PUBLIC' where club_id = ? and id = ?",
                clubId.toString(),
                secondSessionId.toString(),
            )
        }
    }

    @Test
    fun `confirm waits behind a real member lifecycle mutation using the same club lock`() {
        val now = OffsetDateTime.of(2026, 7, 23, 0, 0, 0, 0, ZoneOffset.UTC)
        val changedMembershipId = membershipId("member1@example.com")
        val originalParticipation = participantStatus("participation_status", changedMembershipId)
        val currentSelection = selection()
        val previewId = insertLockTestPreview(now, currentSelection)
        val lifecycleMutationApplied = CountDownLatch(1)
        val releaseLifecycle = CountDownLatch(1)
        val executor = Executors.newFixedThreadPool(2)
        val transactionTemplate = TransactionTemplate(transactionManager)

        try {
            val lifecycle =
                CompletableFuture.runAsync(
                    {
                        transactionTemplate.executeWithoutResult {
                            memberLifecycleService.suspend(
                                host.toClubActor(),
                                changedMembershipId,
                                MemberLifecycleRequest(),
                            )
                            lifecycleMutationApplied.countDown()
                            check(releaseLifecycle.await(10, TimeUnit.SECONDS))
                        }
                    },
                    executor,
                )
            check(lifecycleMutationApplied.await(10, TimeUnit.SECONDS))
            assertThat(
                awaitConfirmAfterMutation(
                    executor,
                    previewId,
                    now,
                    currentSelection,
                    releaseLifecycle,
                    lifecycle,
                ),
            ).isEqualTo(
                ManualNotificationConfirmAttempt.Rejected(
                    ManualNotificationConfirmRejection.RECIPIENTS_CHANGED,
                ),
            )
        } finally {
            releaseLifecycle.countDown()
            executor.shutdownNow()
            restoreLifecycleLockTestState(changedMembershipId, originalParticipation)
        }
    }

    @Test
    fun `confirm waits behind a real viewer activation using the same club lock`() {
        val now = OffsetDateTime.of(2026, 7, 23, 0, 0, 0, 0, ZoneOffset.UTC)
        val changedMembershipId = membershipId("member1@example.com")
        val originalState = viewerActivationState(changedMembershipId)
        val activationApplied = CountDownLatch(1)
        val releaseActivation = CountDownLatch(1)
        val executor = Executors.newFixedThreadPool(2)
        val transactionTemplate = TransactionTemplate(transactionManager)

        try {
            jdbcTemplate.update(
                "update memberships set status = 'VIEWER' where club_id = ? and id = ?",
                clubId.toString(),
                changedMembershipId.toString(),
            )
            val currentSelection = selection()
            val previewId = insertLockTestPreview(now, currentSelection)
            val activation =
                CompletableFuture.runAsync(
                    {
                        transactionTemplate.executeWithoutResult {
                            memberApprovalService.activateViewer(host.toClubActor(), changedMembershipId)
                            activationApplied.countDown()
                            check(releaseActivation.await(10, TimeUnit.SECONDS))
                        }
                    },
                    executor,
                )
            check(activationApplied.await(10, TimeUnit.SECONDS))
            assertThat(
                awaitConfirmAfterMutation(
                    executor,
                    previewId,
                    now,
                    currentSelection,
                    releaseActivation,
                    activation,
                ),
            ).isEqualTo(
                ManualNotificationConfirmAttempt.Rejected(
                    ManualNotificationConfirmRejection.RECIPIENTS_CHANGED,
                ),
            )
        } finally {
            releaseActivation.countDown()
            executor.shutdownNow()
            restoreViewerActivationState(changedMembershipId, originalState)
        }
    }

    @Test
    fun `confirm waits behind a real attendance mutation using the same club lock`() {
        val now = OffsetDateTime.of(2026, 7, 23, 0, 0, 0, 0, ZoneOffset.UTC)
        val changedMembershipId = membershipId("member1@example.com")
        val originalState = attendanceState(changedMembershipId)
        val changedAttendance = if (originalState.status == "ATTENDED") "ABSENT" else "ATTENDED"
        val auditRequestId = "manual-confirm-lock-${UUID.randomUUID()}"
        val currentSelection = selection()
        val previewId = insertLockTestPreview(now, currentSelection)
        val attendanceApplied = CountDownLatch(1)
        val releaseAttendance = CountDownLatch(1)
        val executor = Executors.newFixedThreadPool(2)
        val transactionTemplate = TransactionTemplate(transactionManager)

        try {
            val attendance =
                CompletableFuture.runAsync(
                    {
                        transactionTemplate.executeWithoutResult {
                            MDC.put("requestId", auditRequestId)
                            try {
                                attendanceService.confirmAttendance(
                                    ConfirmAttendanceCommand(
                                        host = host,
                                        sessionId = sessionId,
                                        entries =
                                            listOf(
                                                AttendanceEntryCommand(
                                                    membershipId = changedMembershipId.toString(),
                                                    attendanceStatus = changedAttendance,
                                                ),
                                            ),
                                    ),
                                )
                                attendanceApplied.countDown()
                                check(releaseAttendance.await(10, TimeUnit.SECONDS))
                            } finally {
                                MDC.remove("requestId")
                            }
                        }
                    },
                    executor,
                )
            check(attendanceApplied.await(10, TimeUnit.SECONDS))
            assertThat(
                awaitConfirmAfterMutation(
                    executor,
                    previewId,
                    now,
                    currentSelection,
                    releaseAttendance,
                    attendance,
                ),
            ).isInstanceOf(ManualNotificationConfirmAttempt.Confirmed::class.java)
        } finally {
            releaseAttendance.countDown()
            executor.shutdownNow()
            restoreAttendanceLockTestState(changedMembershipId, originalState, auditRequestId)
        }
    }

    @Test
    fun `confirm rechecks current content revision after session lock without outbox`() {
        val now = OffsetDateTime.of(2026, 7, 23, 0, 0, 0, 0, ZoneOffset.UTC)
        val currentSelection = selection()
        val snapshot = adapter.previewTargets(clubId, currentSelection)
        val previewId =
            adapter.insertPreview(
                clubId,
                hostMembershipId,
                "b".repeat(64),
                snapshot.snapshotHash(),
                now.plusMinutes(10),
            )
        val originalDate =
            jdbcTemplate.queryForObject(
                "select session_date from sessions where club_id = ? and id = ?",
                java.time.LocalDate::class.java,
                clubId.toString(),
                sessionId.toString(),
            )
        requireNotNull(originalDate)

        try {
            jdbcTemplate.update(
                "update sessions set session_date = ? where club_id = ? and id = ?",
                originalDate.plusDays(1),
                clubId.toString(),
                sessionId.toString(),
            )

            val attempt =
                confirm(
                    previewId,
                    now,
                    currentSelection,
                    selectionHash = "b".repeat(64),
                )

            assertThat(attempt)
                .isEqualTo(
                    ManualNotificationConfirmAttempt.Rejected(
                        ManualNotificationConfirmRejection.CONTENT_REVISION_STALE,
                    ),
                )
            assertThat(revisionManualDispatchCount(currentSelection.contentRevision)).isZero()
        } finally {
            jdbcTemplate.update(
                "update sessions set session_date = ? where club_id = ? and id = ?",
                originalDate,
                clubId.toString(),
                sessionId.toString(),
            )
        }
    }

    @Test
    fun `confirm rejects when host role is revoked after preview without outbox`() {
        val now = OffsetDateTime.of(2026, 7, 23, 0, 0, 0, 0, ZoneOffset.UTC)
        val currentSelection = selection()
        val snapshot = adapter.previewTargets(clubId, currentSelection)
        val previewId =
            adapter.insertPreview(
                clubId,
                hostMembershipId,
                "a".repeat(64),
                snapshot.snapshotHash(),
                now.plusMinutes(10),
            )

        try {
            jdbcTemplate.update(
                "update memberships set role = 'MEMBER' where club_id = ? and id = ?",
                clubId.toString(),
                hostMembershipId.toString(),
            )

            val attempt = confirm(previewId, now, currentSelection)

            assertThat(attempt)
                .isEqualTo(
                    ManualNotificationConfirmAttempt.Rejected(
                        ManualNotificationConfirmRejection.HOST_NOT_AUTHORIZED,
                    ),
                )
            assertThat(previewManualDispatchCount(previewId)).isZero()
        } finally {
            jdbcTemplate.update(
                "update memberships set role = 'HOST' where club_id = ? and id = ?",
                clubId.toString(),
                hostMembershipId.toString(),
            )
        }
    }

    @Test
    fun `confirm rejects when selected membership becomes inactive after preview without outbox`() {
        val now = OffsetDateTime.of(2026, 7, 23, 0, 0, 0, 0, ZoneOffset.UTC)
        val selectedMembershipId = membershipId("member1@example.com")
        val currentSelection =
            selection().copy(
                audience = ManualNotificationAudience.SELECTED_MEMBERS,
                selectedMembershipIds = listOf(selectedMembershipId),
            )
        val snapshot = adapter.previewTargets(clubId, currentSelection)
        val previewId =
            adapter.insertPreview(
                clubId,
                hostMembershipId,
                "a".repeat(64),
                snapshot.snapshotHash(),
                now.plusMinutes(10),
            )

        try {
            jdbcTemplate.update(
                "update memberships set status = 'INACTIVE' where club_id = ? and id = ?",
                clubId.toString(),
                selectedMembershipId.toString(),
            )

            val attempt = confirm(previewId, now, currentSelection)

            assertThat(attempt)
                .isEqualTo(
                    ManualNotificationConfirmAttempt.Rejected(
                        ManualNotificationConfirmRejection.RECIPIENT_INVALID,
                    ),
                )
            assertThat(previewManualDispatchCount(previewId)).isZero()
        } finally {
            jdbcTemplate.update(
                "update memberships set status = 'ACTIVE' where club_id = ? and id = ?",
                clubId.toString(),
                selectedMembershipId.toString(),
            )
        }
    }

    @Test
    fun `confirm rejects when attendance eligibility changes after preview without outbox`() {
        val now = OffsetDateTime.of(2026, 7, 23, 0, 0, 0, 0, ZoneOffset.UTC)
        val feedbackRevision =
            requireNotNull(
                adapter
                    .findSessionContext(clubId, sessionId)
                    ?.contentRevision(NotificationEventType.FEEDBACK_DOCUMENT_PUBLISHED),
            )
        val currentSelection =
            selection().copy(
                eventType = NotificationEventType.FEEDBACK_DOCUMENT_PUBLISHED,
                contentRevision = feedbackRevision,
                audience = ManualNotificationAudience.CONFIRMED_ATTENDEES,
            )
        val snapshot = adapter.previewTargets(clubId, currentSelection)
        val changedMembershipId = membershipId("member1@example.com")
        val previewId =
            adapter.insertPreview(
                clubId,
                hostMembershipId,
                "a".repeat(64),
                snapshot.snapshotHash(),
                now.plusMinutes(10),
            )

        try {
            jdbcTemplate.update(
                """
                update session_participants
                set attendance_status = 'ABSENT'
                where club_id = ? and session_id = ? and membership_id = ?
                """.trimIndent(),
                clubId.toString(),
                sessionId.toString(),
                changedMembershipId.toString(),
            )

            val attempt = confirm(previewId, now, currentSelection)

            assertThat(attempt)
                .isEqualTo(
                    ManualNotificationConfirmAttempt.Rejected(
                        ManualNotificationConfirmRejection.RECIPIENTS_CHANGED,
                    ),
                )
            assertThat(previewManualDispatchCount(previewId)).isZero()
        } finally {
            jdbcTemplate.update(
                """
                update session_participants
                set attendance_status = 'ATTENDED'
                where club_id = ? and session_id = ? and membership_id = ?
                """.trimIndent(),
                clubId.toString(),
                sessionId.toString(),
                changedMembershipId.toString(),
            )
        }
    }

    @Test
    fun `confirm rejects when recipient preference changes after preview without outbox`() {
        val now = OffsetDateTime.of(2026, 7, 23, 0, 0, 0, 0, ZoneOffset.UTC)
        val changedMembershipId = membershipId("member1@example.com")
        val originalPreference = mutableReplayState(changedMembershipId).preference
        val currentSelection = selection(requestedChannels = ManualNotificationRequestedChannels.EMAIL)
        val snapshot = adapter.previewTargets(clubId, currentSelection)
        val previewId =
            adapter.insertPreview(
                clubId,
                hostMembershipId,
                "a".repeat(64),
                snapshot.snapshotHash(),
                now.plusMinutes(10),
            )

        try {
            disablePreference("member1@example.com")

            val attempt = confirm(previewId, now, currentSelection)

            assertThat(attempt)
                .isEqualTo(
                    ManualNotificationConfirmAttempt.Rejected(
                        ManualNotificationConfirmRejection.RECIPIENTS_CHANGED,
                    ),
                )
            assertThat(previewManualDispatchCount(previewId)).isZero()
        } finally {
            restorePreference(changedMembershipId, originalPreference)
        }
    }

    private fun insertManualDispatchFixture(identitySeed: String = "manual-dispatch-list") =
        adapter.insertManualDispatch(
            clubId = clubId,
            hostMembershipId = hostMembershipId,
            selection = selection(),
            payload =
                NotificationEventPayload(
                    sessionId = sessionId,
                    sessionNumber = 7,
                    bookTitle = "Example Book",
                    manualDispatch =
                        NotificationManualDispatchPayload(
                            id = UUID.nameUUIDFromBytes(identitySeed.toByteArray()),
                            source = NotificationDispatchSource.MANUAL,
                            requestedByMembershipId = hostMembershipId,
                            requestedChannels = ManualNotificationRequestedChannels.BOTH,
                            audience = ManualNotificationAudience.ALL_ACTIVE_MEMBERS,
                            contentRevision = reminderRevision(),
                            resend = true,
                            sendMode = ManualNotificationSendMode.NOW,
                        ),
                ),
            targetSnapshot = ManualNotificationTargetSnapshot(3, 0, 0, 3, 3, 2, 1, 0),
            resend = true,
        )

    private fun selection(
        sessionId: UUID = this.sessionId,
        requestedChannels: ManualNotificationRequestedChannels = ManualNotificationRequestedChannels.BOTH,
        excludedMembershipIds: List<UUID> = emptyList(),
        includedMembershipIds: List<UUID> = emptyList(),
    ) = ManualNotificationSelection(
        sessionId = sessionId,
        eventType = NotificationEventType.SESSION_REMINDER_DUE,
        contentRevision = reminderRevision(sessionId),
        audience = ManualNotificationAudience.ALL_ACTIVE_MEMBERS,
        requestedChannels = requestedChannels,
        excludedMembershipIds = excludedMembershipIds,
        includedMembershipIds = includedMembershipIds,
        sendMode = ManualNotificationSendMode.NOW,
    )

    private fun reminderRevision(sessionId: UUID = this.sessionId): String =
        requireNotNull(
            adapter
                .findSessionContext(clubId, sessionId)
                ?.contentRevision(NotificationEventType.SESSION_REMINDER_DUE),
        )

    private fun confirm(
        previewId: UUID,
        now: OffsetDateTime,
        selection: ManualNotificationSelection,
        selectionHash: String = "a".repeat(64),
        resend: Boolean = false,
    ): ManualNotificationConfirmAttempt =
        adapter.confirmManualDispatch(
            ManualNotificationConfirmTransactionInput(
                previewId = previewId,
                clubId = clubId,
                hostMembershipId = hostMembershipId,
                selectionHash = selectionHash,
                now = now,
                selection = selection,
                resendConfirmed = resend,
            ),
        )

    private fun confirmed(
        attempt: ManualNotificationConfirmAttempt,
    ): com.readmates.notification.application.port.out.ManualNotificationConfirmedDispatch {
        assertThat(attempt)
            .describedAs("confirmation attempt")
            .isInstanceOf(ManualNotificationConfirmAttempt.Confirmed::class.java)
        return (attempt as ManualNotificationConfirmAttempt.Confirmed).dispatch
    }

    private fun mutableReplayState(membershipId: UUID): MutableReplayState {
        val date =
            jdbcTemplate.queryForObject(
                "select session_date from sessions where club_id = ? and id = ?",
                LocalDate::class.java,
                clubId.toString(),
                sessionId.toString(),
            )
        val membershipStatus =
            jdbcTemplate.queryForObject(
                "select status from memberships where club_id = ? and id = ?",
                String::class.java,
                clubId.toString(),
                membershipId.toString(),
            )
        val preference =
            jdbcTemplate
                .query(
                    """
                    select email_enabled, session_reminder_due_enabled
                    from notification_preferences
                    where club_id = ? and membership_id = ?
                    """.trimIndent(),
                    { rs, _ -> rs.getBoolean("email_enabled") to rs.getBoolean("session_reminder_due_enabled") },
                    clubId.toString(),
                    membershipId.toString(),
                ).singleOrNull()
        return MutableReplayState(requireNotNull(date), requireNotNull(membershipStatus), preference)
    }

    private fun makeReplayStateIneligible(
        membershipId: UUID,
        changedDate: LocalDate,
    ) {
        jdbcTemplate.update(
            "update sessions set session_date = ? where club_id = ? and id = ?",
            changedDate,
            clubId.toString(),
            sessionId.toString(),
        )
        jdbcTemplate.update(
            "update memberships set status = 'INACTIVE' where club_id = ? and id = ?",
            clubId.toString(),
            membershipId.toString(),
        )
        jdbcTemplate.update(
            """
            insert into notification_preferences (membership_id, club_id, email_enabled, session_reminder_due_enabled)
            values (?, ?, false, false)
            on duplicate key update email_enabled = false, session_reminder_due_enabled = false
            """.trimIndent(),
            membershipId.toString(),
            clubId.toString(),
        )
    }

    private fun restoreMutableReplayState(
        membershipId: UUID,
        state: MutableReplayState,
    ) {
        jdbcTemplate.update(
            "update sessions set session_date = ? where club_id = ? and id = ?",
            state.date,
            clubId.toString(),
            sessionId.toString(),
        )
        jdbcTemplate.update(
            "update memberships set status = ? where club_id = ? and id = ?",
            state.membershipStatus,
            clubId.toString(),
            membershipId.toString(),
        )
        restorePreference(membershipId, state.preference)
    }

    private fun restorePreference(
        membershipId: UUID,
        preference: Pair<Boolean, Boolean>?,
    ) {
        if (preference == null) {
            jdbcTemplate.update(
                "delete from notification_preferences where club_id = ? and membership_id = ?",
                clubId.toString(),
                membershipId.toString(),
            )
            return
        }
        jdbcTemplate.update(
            """
            update notification_preferences
            set email_enabled = ?, session_reminder_due_enabled = ?
            where club_id = ? and membership_id = ?
            """.trimIndent(),
            preference.first,
            preference.second,
            clubId.toString(),
            membershipId.toString(),
        )
    }

    private fun disablePreference(email: String) {
        val membershipId = membershipId(email)
        jdbcTemplate.update(
            """
            insert into notification_preferences (membership_id, club_id, email_enabled, session_reminder_due_enabled)
            values (?, ?, false, false)
            on duplicate key update email_enabled = false, session_reminder_due_enabled = false
            """.trimIndent(),
            membershipId.toString(),
            clubId.toString(),
        )
    }

    private fun membershipId(email: String): UUID =
        UUID.fromString(
            jdbcTemplate.queryForObject(
                """
                select memberships.id
                from memberships
                join users on users.id = memberships.user_id
                where memberships.club_id = ?
                  and users.email = ?
                """.trimIndent(),
                String::class.java,
                clubId.toString(),
                email,
            )!!,
        )

    private fun eventCount(eventId: UUID): Int =
        jdbcTemplate.queryForObject(
            "select count(*) from notification_event_outbox where id = ?",
            Int::class.java,
            eventId.toString(),
        ) ?: 0

    private fun manualDispatchCount(dispatchId: UUID): Int =
        jdbcTemplate.queryForObject(
            "select count(*) from notification_manual_dispatches where id = ?",
            Int::class.java,
            dispatchId.toString(),
        ) ?: 0

    private fun previewManualDispatchCount(previewId: UUID): Int =
        jdbcTemplate.queryForObject(
            "select count(*) from notification_manual_dispatches where preview_id = ?",
            Int::class.java,
            previewId.toString(),
        ) ?: 0

    private fun revisionManualDispatchCount(
        contentRevision: String,
        sessionId: UUID = this.sessionId,
    ): Int =
        jdbcTemplate.queryForObject(
            """
            select count(*)
            from notification_manual_dispatches
            where club_id = ?
              and session_id = ?
              and event_type = ?
              and content_revision = ?
            """.trimIndent(),
            Int::class.java,
            clubId.toString(),
            sessionId.toString(),
            NotificationEventType.SESSION_REMINDER_DUE.name,
            contentRevision,
        ) ?: 0

    private fun insertLockTestPreview(
        now: OffsetDateTime,
        currentSelection: ManualNotificationSelection,
    ): UUID {
        val snapshot = adapter.previewTargets(clubId, currentSelection)
        return adapter.insertPreview(
            clubId,
            hostMembershipId,
            "a".repeat(64),
            snapshot.snapshotHash(),
            now.plusMinutes(10),
        )
    }

    private fun awaitConfirmAfterMutation(
        executor: java.util.concurrent.Executor,
        previewId: UUID,
        now: OffsetDateTime,
        currentSelection: ManualNotificationSelection,
        releaseMutation: CountDownLatch,
        mutation: CompletableFuture<Void>,
    ): ManualNotificationConfirmAttempt {
        val confirmStarted = CountDownLatch(1)
        val confirmation =
            CompletableFuture.supplyAsync(
                {
                    confirmStarted.countDown()
                    confirm(previewId, now, currentSelection)
                },
                executor,
            )
        check(confirmStarted.await(10, TimeUnit.SECONDS))
        assertThatThrownBy { confirmation.get(250, TimeUnit.MILLISECONDS) }
            .isInstanceOf(TimeoutException::class.java)
        assertMutationOwnsClubBeforeConfirmReachesPreview(previewId)

        releaseMutation.countDown()
        mutation.get(10, TimeUnit.SECONDS)
        return confirmation.get(10, TimeUnit.SECONDS)
    }

    private fun participantStatus(
        column: String,
        membershipId: UUID,
    ): String {
        check(column == "participation_status" || column == "attendance_status")
        return jdbcTemplate.queryForObject(
            """
            select $column
            from session_participants
            where club_id = ? and session_id = ? and membership_id = ?
            """.trimIndent(),
            String::class.java,
            clubId.toString(),
            sessionId.toString(),
            membershipId.toString(),
        )!!
    }

    private fun assertMutationOwnsClubBeforeConfirmReachesPreview(previewId: UUID) {
        openProbeConnection().use { connection ->
            connection.autoCommit = false
            assertThatThrownBy {
                connection.prepareStatement("select id from clubs where id = ? for update nowait").use { statement ->
                    statement.setString(1, clubId.toString())
                    statement.executeQuery().use { it.next() }
                }
            }.isInstanceOf(SQLException::class.java)
            connection.rollback()
        }
        openProbeConnection().use { connection ->
            connection.autoCommit = false
            connection
                .prepareStatement(
                    "select id from notification_manual_dispatch_previews where id = ? for update nowait",
                ).use { statement ->
                    statement.setString(1, previewId.toString())
                    statement.executeQuery().use { resultSet ->
                        assertThat(resultSet.next()).isTrue()
                        assertThat(resultSet.getString("id")).isEqualTo(previewId.toString())
                    }
                }
            connection.rollback()
        }
    }

    private fun assertConfirmOwnsPreviewRow(previewId: UUID) {
        openProbeConnection().use { connection ->
            connection.autoCommit = false
            assertThatThrownBy {
                connection
                    .prepareStatement(
                        "select id from notification_manual_dispatch_previews where id = ? for update nowait",
                    ).use { statement ->
                        statement.setString(1, previewId.toString())
                        statement.executeQuery().use { it.next() }
                    }
            }.isInstanceOf(SQLException::class.java)
            connection.rollback()
        }
    }

    private fun openProbeConnection(): Connection =
        DriverManager.getConnection(
            environment.getRequiredProperty("spring.datasource.url"),
            environment.getRequiredProperty("spring.datasource.username"),
            environment.getRequiredProperty("spring.datasource.password"),
        )

    private fun viewerActivationState(membershipId: UUID): ViewerActivationState =
        jdbcTemplate.queryForObject(
            """
            select
              memberships.status,
              memberships.joined_at,
              memberships.updated_at,
              session_participants.participation_status,
              session_participants.updated_at as participant_updated_at
            from memberships
            join session_participants
              on session_participants.club_id = memberships.club_id
             and session_participants.membership_id = memberships.id
             and session_participants.session_id = ?
            where memberships.club_id = ? and memberships.id = ?
            """.trimIndent(),
            { rs, _ ->
                ViewerActivationState(
                    status = rs.getString("status"),
                    joinedAt = rs.getObject("joined_at", LocalDateTime::class.java),
                    updatedAt = rs.getObject("updated_at", LocalDateTime::class.java),
                    participationStatus = rs.getString("participation_status"),
                    participantUpdatedAt = rs.getObject("participant_updated_at", LocalDateTime::class.java),
                )
            },
            sessionId.toString(),
            clubId.toString(),
            membershipId.toString(),
        )

    private fun restoreViewerActivationState(
        membershipId: UUID,
        state: ViewerActivationState,
    ) {
        jdbcTemplate.update(
            """
            update memberships
            set status = ?, joined_at = ?, updated_at = ?
            where club_id = ? and id = ?
            """.trimIndent(),
            state.status,
            state.joinedAt,
            state.updatedAt,
            clubId.toString(),
            membershipId.toString(),
        )
        jdbcTemplate.update(
            """
            update session_participants
            set participation_status = ?, updated_at = ?
            where club_id = ? and session_id = ? and membership_id = ?
            """.trimIndent(),
            state.participationStatus,
            state.participantUpdatedAt,
            clubId.toString(),
            sessionId.toString(),
            membershipId.toString(),
        )
    }

    private fun attendanceState(membershipId: UUID): AttendanceState =
        jdbcTemplate.queryForObject(
            """
            select attendance_status, updated_at
            from session_participants
            where club_id = ? and session_id = ? and membership_id = ?
            """.trimIndent(),
            { rs, _ ->
                AttendanceState(
                    status = rs.getString("attendance_status"),
                    updatedAt = rs.getObject("updated_at", LocalDateTime::class.java),
                )
            },
            clubId.toString(),
            sessionId.toString(),
            membershipId.toString(),
        )

    private fun restoreAttendanceState(
        membershipId: UUID,
        state: AttendanceState,
    ) {
        jdbcTemplate.update(
            """
            update session_participants
            set attendance_status = ?, updated_at = ?
            where club_id = ? and session_id = ? and membership_id = ?
            """.trimIndent(),
            state.status,
            state.updatedAt,
            clubId.toString(),
            sessionId.toString(),
            membershipId.toString(),
        )
    }

    private fun restoreAttendanceLockTestState(
        membershipId: UUID,
        state: AttendanceState,
        auditRequestId: String,
    ) {
        restoreAttendanceState(membershipId, state)
        jdbcTemplate.update(
            "delete from host_session_change_audit where request_id = ?",
            auditRequestId,
        )
    }

    private fun restoreLifecycleLockTestState(
        membershipId: UUID,
        originalParticipation: String,
    ) {
        jdbcTemplate.update(
            "update memberships set status = 'ACTIVE' where club_id = ? and id = ?",
            clubId.toString(),
            membershipId.toString(),
        )
        jdbcTemplate.update(
            """
            update session_participants
            set participation_status = ?
            where club_id = ? and session_id = ? and membership_id = ?
            """.trimIndent(),
            originalParticipation,
            clubId.toString(),
            sessionId.toString(),
            membershipId.toString(),
        )
    }

    private data class MutableReplayState(
        val date: LocalDate,
        val membershipStatus: String,
        val preference: Pair<Boolean, Boolean>?,
    )

    private data class ViewerActivationState(
        val status: String,
        val joinedAt: LocalDateTime?,
        val updatedAt: LocalDateTime?,
        val participationStatus: String,
        val participantUpdatedAt: LocalDateTime?,
    )

    private data class AttendanceState(
        val status: String,
        val updatedAt: LocalDateTime?,
    )
}
