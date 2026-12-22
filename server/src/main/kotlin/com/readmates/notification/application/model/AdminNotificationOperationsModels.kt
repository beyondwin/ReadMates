package com.readmates.notification.application.model

import com.readmates.notification.domain.NotificationChannel
import com.readmates.notification.domain.NotificationDeliveryStatus
import com.readmates.notification.domain.NotificationEventOutboxStatus
import com.readmates.notification.domain.NotificationEventType
import com.readmates.shared.security.Sha256
import java.nio.charset.StandardCharsets
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatterBuilder
import java.time.temporal.ChronoUnit
import java.util.UUID

data class AdminNotificationOperationsSnapshot(
    val generatedAt: OffsetDateTime,
    val outboxSummary: AdminNotificationStatusSummary,
    val deliverySummary: AdminNotificationStatusSummary,
    val relaySummary: AdminNotificationRelaySummary,
    val failureClusters: List<AdminNotificationFailureCluster>,
    val clubHealth: List<AdminNotificationClubHealth>,
    val recentManualDispatches: List<AdminNotificationManualDispatchSummary>,
    val mailWorker: AdminMailWorkerActivity? = null,
)

data class AdminMailWorkerActivity(
    val state: String,
    val startedAt: OffsetDateTime?,
    val completedAt: OffsetDateTime?,
    val failedAt: OffsetDateTime?,
    val processedCount: Int?,
)

data class AdminNotificationStatusSummary(
    val pending: Int,
    val active: Int,
    val failed: Int,
    val dead: Int,
    val sentOrPublishedLast24h: Int,
    val held: Int = 0,
    val heldOverDay: Int = 0,
    val waitingOverTwoMinutes: Int = 0,
)

data class AdminNotificationRelaySummary(
    val publishing: Int,
    val sending: Int,
    val stalePublishing: Int,
    val staleSending: Int,
    val replaying: Int = 0,
)

data class AdminNotificationFailureCluster(
    val safeErrorCode: String,
    val status: String,
    val count: Int,
    val latestAt: OffsetDateTime?,
)

data class AdminNotificationClubHealth(
    val clubId: UUID,
    val slug: String,
    val name: String,
    val pending: Int,
    val failed: Int,
    val dead: Int,
    val lastSuccessAt: OffsetDateTime?,
    val replaying: Int = 0,
)

data class AdminNotificationManualDispatchSummary(
    val manualDispatchId: UUID,
    val eventId: UUID,
    val clubId: UUID,
    val clubName: String,
    val eventType: NotificationEventType,
    val eventStatus: NotificationEventOutboxStatus,
    val targetCount: Int,
    val createdAt: OffsetDateTime,
)

data class AdminNotificationOutboxEvent(
    val eventId: UUID,
    val club: AdminNotificationClubRef,
    val eventType: NotificationEventType,
    val source: NotificationDispatchSource,
    val status: NotificationEventOutboxStatus,
    val attemptCount: Int,
    val nextAttemptAt: OffsetDateTime?,
    val createdAt: OffsetDateTime,
    val updatedAt: OffsetDateTime,
    val safeErrorCode: String?,
    val manualDispatch: AdminNotificationManualDispatchMetadata?,
    val sessionNumber: Int? = null,
    val waitingSeconds: Long? = null,
)

data class AdminNotificationDelivery(
    val deliveryId: UUID,
    val eventId: UUID,
    val club: AdminNotificationClubRef,
    val channel: NotificationChannel,
    val status: NotificationDeliveryStatus,
    val maskedRecipient: String?,
    val sessionNumber: Int? = null,
    val eventType: NotificationEventType? = null,
    val attemptCount: Int,
    val createdAt: OffsetDateTime,
    val updatedAt: OffsetDateTime,
    val attemptSuffix: String? = null,
    val providerDecision: String? = null,
    val reviewId: String? = null,
    val heldMinutes: Long? = null,
    val handoff: MailHandoff? = null,
    val safeErrorCode: String?,
)

data class AdminNotificationClubRef(
    val clubId: UUID,
    val slug: String,
    val name: String,
)

data class AdminNotificationManualDispatchMetadata(
    val manualDispatchId: UUID,
    val requestedBy: String,
    val targetCount: Int,
    val expectedInAppCount: Int? = null,
    val expectedEmailCount: Int? = null,
)

data class AdminNotificationFilter(
    val clubId: UUID? = null,
    val eventStatus: NotificationEventOutboxStatus? = null,
    val deliveryStatus: NotificationDeliveryStatus? = null,
    val channel: NotificationChannel? = null,
    val eventId: UUID? = null,
    val heldOnly: Boolean = false,
    val unassignedOnly: Boolean = false,
    val ownerReviewOnly: Boolean = false,
    val waitingOnly: Boolean = false,
)

data class AdminNotificationReplayPreviewRequest(
    val filter: AdminNotificationFilter,
)

data class AdminNotificationReplayPreview(
    val previewId: UUID,
    val selectionHash: String,
    val matchedCount: Int,
    val excludedCount: Int,
    val estimatedByStatus: Map<String, Int>,
    val warnings: List<String>,
    val expiresAt: OffsetDateTime,
)

data class AdminNotificationReplayConfirmCommand(
    val previewId: UUID,
    val selectionHash: String,
    val reason: String,
)

data class AdminNotificationReplayConfirmResult(
    val replayedCount: Int,
    val skippedCount: Int,
    val selectionHash: String,
)

data class AdminNotificationReplayTarget(
    val deliveryId: UUID,
    val clubId: UUID,
    val status: String,
    val attemptCount: Int,
    val failureCode: String,
    val updatedAt: OffsetDateTime,
)

data class AdminNotificationReplaySnapshot(
    val targets: List<AdminNotificationReplayTarget>,
    val excludedCount: Int,
    val warnings: List<String>,
)

fun adminNotificationReplaySelectionHash(
    filter: AdminNotificationFilter,
    targets: List<AdminNotificationReplayTarget>,
): String = Sha256.hex(adminNotificationReplayCanonicalBytes(filter, targets))

fun adminNotificationReplayCanonicalBytes(
    filter: AdminNotificationFilter,
    targets: List<AdminNotificationReplayTarget>,
): ByteArray =
    buildString {
        append("clubId=").append(filter.clubId?.toString() ?: "-").append('\n')
        append("channel=").append(filter.channel?.name ?: "-").append('\n')
        append("deliveryStatus=").append(filter.deliveryStatus?.name ?: "-").append('\n')
        filter.eventId?.let { append("eventId=").append(it).append('\n') }
        append("targets\n")
        targets.sortedBy { it.deliveryId.toString() }.forEachIndexed { index, target ->
            if (index > 0) append('\n')
            append(target.deliveryId.toString())
                .append('|')
                .append(target.clubId.toString())
                .append('|')
                .append(target.status)
                .append('|')
                .append(target.attemptCount)
                .append('|')
                .append(target.failureCode)
                .append('|')
                .append(REPLAY_TIMESTAMP_FORMATTER.format(target.updatedAt.toInstant().truncatedTo(ChronoUnit.MICROS)))
        }
    }.toByteArray(StandardCharsets.UTF_8)

private const val CANONICAL_TIMESTAMP_FRACTION_DIGITS = 6
private val REPLAY_TIMESTAMP_FORMATTER =
    DateTimeFormatterBuilder().appendInstant(CANONICAL_TIMESTAMP_FRACTION_DIGITS).toFormatter()

data class AdminNotificationReplayOutcome(
    val confirmedAt: OffsetDateTime,
    val replayedCount: Int,
    val skippedCount: Int,
    val pending: Int,
    val sending: Int,
    val sent: Int,
    val failed: Int,
    val dead: Int,
    val skipped: Int,
    val unknown: Int,
)
