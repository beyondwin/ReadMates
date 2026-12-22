package com.readmates.notification.adapter.out.persistence

import com.readmates.notification.application.config.NotificationRuntimeProperties
import com.readmates.notification.application.model.HostNotificationEvent
import com.readmates.notification.application.model.HostNotificationManualDispatchMetadata
import com.readmates.notification.application.model.ManualNotificationAudience
import com.readmates.notification.application.model.ManualNotificationRequestedChannels
import com.readmates.notification.application.model.NotificationDispatchSource
import com.readmates.notification.application.model.NotificationEventMessage
import com.readmates.notification.application.model.NotificationEventOutboxItem
import com.readmates.notification.application.model.NotificationEventPayload
import com.readmates.notification.application.model.sanitizeNotificationError
import com.readmates.notification.application.port.out.NotificationEventOutboxPort
import com.readmates.notification.domain.NotificationEventOutboxStatus
import com.readmates.notification.domain.NotificationEventType
import com.readmates.shared.db.dbString
import com.readmates.shared.db.toUtcLocalDateTime
import com.readmates.shared.db.utcOffsetDateTime
import com.readmates.shared.db.uuid
import com.readmates.shared.paging.CursorCodec
import com.readmates.shared.paging.CursorPage
import com.readmates.shared.paging.PageRequest
import org.slf4j.MDC
import org.springframework.beans.factory.annotation.Value
import org.springframework.dao.CannotAcquireLockException
import org.springframework.dao.DuplicateKeyException
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Isolation
import org.springframework.transaction.annotation.Transactional
import tools.jackson.databind.ObjectMapper
import java.sql.ResultSet
import java.time.LocalDate
import java.time.OffsetDateTime
import java.util.UUID
import kotlin.math.max

private const val MAX_EVENT_LAST_ERROR_LENGTH = 500
private const val LEASE_RECOVERY_BATCH_SIZE = 200

@Repository
class JdbcNotificationEventOutboxAdapter(
    private val jdbcTemplate: JdbcTemplate,
    private val objectMapper: ObjectMapper,
    @param:Value("\${readmates.notifications.kafka.events-topic:readmates.notification.events.v1}") private val eventsTopic: String,
    runtimeProperties: NotificationRuntimeProperties,
) : NotificationEventOutboxPort {
    private val payloadType = objectMapper.typeFactory.constructType(NotificationEventPayload::class.java)
    private val claimLeaseMicroseconds = runtimeProperties.worker.claimLeaseMicroseconds

    override fun enqueueEvent(
        clubId: UUID,
        eventType: NotificationEventType,
        aggregateType: String,
        aggregateId: UUID,
        payload: NotificationEventPayload,
        dedupeKey: String,
    ): Boolean =
        enqueueEvent(
            eventId = UUID.randomUUID(),
            clubId = clubId,
            eventType = eventType,
            aggregateType = aggregateType,
            aggregateId = aggregateId,
            payload = payload,
            dedupeKey = dedupeKey,
        )

    override fun enqueueEvent(
        eventId: UUID,
        clubId: UUID,
        eventType: NotificationEventType,
        aggregateType: String,
        aggregateId: UUID,
        payload: NotificationEventPayload,
        dedupeKey: String,
    ): Boolean =
        try {
            jdbcTemplate.update(
                """
                insert into notification_event_outbox (
                  id,
                  club_id,
                  event_type,
                  request_id,
                  aggregate_type,
                  aggregate_id,
                  payload_json,
                  kafka_topic,
                  kafka_key,
                  status,
                  dedupe_key
                )
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)
                """.trimIndent(),
                eventId.dbString(),
                clubId.dbString(),
                eventType.name,
                currentRequestId(),
                aggregateType,
                aggregateId.dbString(),
                objectMapper.writeValueAsString(payload),
                eventsTopic,
                clubId.dbString(),
                dedupeKey,
            ) > 0
        } catch (_: DuplicateKeyException) {
            false
        }

    @Transactional
    override fun enqueueSessionReminderDue(targetDate: LocalDate): Int =
        jdbcTemplate.update(
            """
            insert ignore into notification_event_outbox (
              id,
              club_id,
              event_type,
              request_id,
              aggregate_type,
              aggregate_id,
              payload_json,
              kafka_topic,
              kafka_key,
              status,
              dedupe_key
            )
            select
              uuid(),
              sessions.club_id,
              'SESSION_REMINDER_DUE',
              ?,
              'SESSION',
              sessions.id,
              json_object(
                'sessionId', sessions.id,
                'sessionNumber', sessions.number,
                'bookTitle', sessions.book_title,
                'targetDate', ?
              ),
              ?,
              sessions.club_id,
              'PENDING',
              concat('session-reminder:', ?, ':', sessions.id)
            from sessions
            join club_notification_policies
              on club_notification_policies.club_id = sessions.club_id
             and club_notification_policies.session_reminder_enabled = true
            where sessions.session_date = ?
              and sessions.state in ('DRAFT', 'OPEN')
              and sessions.visibility in ('MEMBER', 'PUBLIC')
            """.trimIndent(),
            currentRequestId(),
            targetDate.toString(),
            eventsTopic,
            targetDate.toString(),
            targetDate,
        )

    // Concurrent stale-row scans must not hold gap locks where another worker moves its claimed rows.
    @Transactional(isolation = Isolation.READ_COMMITTED)
    @Suppress("SpreadOperator", "ReturnCount")
    override fun claimPublishable(limit: Int): List<NotificationEventOutboxItem> {
        if (limit <= 0) {
            return emptyList()
        }

        resetStalePublishingRows(jdbcTemplate)
        val ids =
            jdbcTemplate.query(
                """
                select id
                from notification_event_outbox force index (notification_event_outbox_ready_idx)
                where can_publish = true and next_attempt_at <= utc_timestamp(6)
                order by next_attempt_at, created_at, id
                limit ?
                for update skip locked
                """.trimIndent(),
                { resultSet, _ -> resultSet.uuid("id") },
                limit,
            )
        if (ids.isEmpty()) {
            return emptyList()
        }

        val placeholders = ids.joinToString(",") { "?" }
        val idArgs = ids.map { it.dbString() as Any }.toTypedArray()
        jdbcTemplate.update(
            """
            update notification_event_outbox
            set status = 'PUBLISHING',
                locked_at = utc_timestamp(6),
                updated_at = utc_timestamp(6)
            where id in ($placeholders)
              and status in ('PENDING', 'FAILED')
            """.trimIndent(),
            *idArgs,
        )

        val orderedArgs = (ids.map { it.dbString() as Any } + ids.map { it.dbString() as Any }).toTypedArray()
        return jdbcTemplate.query(
            """
            select id, club_id, event_type, aggregate_type, aggregate_id, payload_json,
                   status, kafka_topic, kafka_key, attempt_count, locked_at, created_at, request_id
            from notification_event_outbox
            where id in ($placeholders)
            order by field(id, $placeholders)
            """.trimIndent(),
            { resultSet, _ -> resultSet.toNotificationEventOutboxItem() },
            *orderedArgs,
        )
    }

    override fun markPublished(
        id: UUID,
        lockedAt: OffsetDateTime,
    ): Boolean =
        try {
            acknowledgePublication(id, lockedAt)
        } catch (_: CannotAcquireLockException) {
            // Kafka already accepted the event. Retry only this lease-guarded, single SQL statement.
            acknowledgePublication(id, lockedAt)
        }

    private fun acknowledgePublication(
        id: UUID,
        lockedAt: OffsetDateTime,
    ): Boolean =
        jdbcTemplate.update(
            """
            update notification_event_outbox
            set status = 'PUBLISHED',
                published_at = utc_timestamp(6),
                locked_at = null,
                last_error = null,
                updated_at = utc_timestamp(6)
            where id = ?
              and status = 'PUBLISHING'
              and locked_at = ?
            """.trimIndent(),
            id.dbString(),
            lockedAt.toUtcLocalDateTime(),
        ) > 0

    override fun markPublishFailed(
        id: UUID,
        lockedAt: OffsetDateTime,
        error: String,
        nextAttemptDelayMinutes: Long,
    ): Boolean =
        jdbcTemplate.update(
            """
            update notification_event_outbox
            set status = 'FAILED',
                attempt_count = attempt_count + 1,
                next_attempt_at = timestampadd(MINUTE, ?, utc_timestamp(6)),
                locked_at = null,
                last_error = ?,
                updated_at = utc_timestamp(6)
            where id = ?
              and status = 'PUBLISHING'
              and locked_at = ?
            """.trimIndent(),
            max(0L, nextAttemptDelayMinutes),
            sanitizeNotificationError(error, MAX_EVENT_LAST_ERROR_LENGTH),
            id.dbString(),
            lockedAt.toUtcLocalDateTime(),
        ) > 0

    override fun markPublishDead(
        id: UUID,
        lockedAt: OffsetDateTime,
        error: String,
    ): Boolean =
        jdbcTemplate.update(
            """
            update notification_event_outbox
            set status = 'DEAD',
                attempt_count = attempt_count + 1,
                next_attempt_at = utc_timestamp(6),
                locked_at = null,
                last_error = ?,
                updated_at = utc_timestamp(6)
            where id = ?
              and status = 'PUBLISHING'
              and locked_at = ?
            """.trimIndent(),
            sanitizeNotificationError(error, MAX_EVENT_LAST_ERROR_LENGTH),
            id.dbString(),
            lockedAt.toUtcLocalDateTime(),
        ) > 0

    override fun loadMessage(eventId: UUID): NotificationEventMessage? =
        jdbcTemplate
            .query(
                """
                select notification_event_outbox.id,
                       notification_event_outbox.club_id,
                       clubs.slug as club_slug,
                       notification_event_outbox.event_type,
                       notification_event_outbox.aggregate_type,
                       notification_event_outbox.aggregate_id,
                       notification_event_outbox.payload_json,
                       notification_event_outbox.created_at,
                       clubs.name as club_name
                from notification_event_outbox
                join clubs on clubs.id = notification_event_outbox.club_id
                where notification_event_outbox.id = ?
                """.trimIndent(),
                { resultSet, _ -> resultSet.toNotificationEventMessage() },
                eventId.dbString(),
            ).firstOrNull()

    override fun listHostEvents(
        clubId: UUID,
        status: NotificationEventOutboxStatus?,
        pageRequest: PageRequest,
    ): CursorPage<HostNotificationEvent> {
        val cursor = NotificationEventUpdatedAtDescCursor.from(pageRequest.cursor)
        val statusPredicate = if (status == null) "" else "and notification_event_outbox.status = ?"
        val cursorPredicate =
            if (cursor == null) {
                ""
            } else {
                """
                and (
                  notification_event_outbox.updated_at < ?
                  or (notification_event_outbox.updated_at = ? and notification_event_outbox.created_at < ?)
                  or (
                    notification_event_outbox.updated_at = ?
                    and notification_event_outbox.created_at = ?
                    and notification_event_outbox.id < ?
                  )
                )
                """.trimIndent()
            }
        val args = mutableListOf<Any>(clubId.dbString())
        status?.let { args += it.name }
        if (cursor != null) {
            args += cursor.updatedAt.toUtcLocalDateTime()
            args += cursor.updatedAt.toUtcLocalDateTime()
            args += cursor.createdAt.toUtcLocalDateTime()
            args += cursor.updatedAt.toUtcLocalDateTime()
            args += cursor.createdAt.toUtcLocalDateTime()
            args += cursor.id
        }
        args += pageRequest.limit + 1
        val rows =
            jdbcTemplate.query(
                """
                select
                  notification_event_outbox.id,
                  notification_event_outbox.event_type,
                  notification_event_outbox.status,
                  notification_event_outbox.attempt_count,
                  case
                    when notification_manual_dispatches.id is not null then 'MANUAL'
                    when host_action_notification_decisions.id is not null then 'HOST_CONFIRMED'
                    else 'AUTOMATIC'
                  end as source,
                  notification_manual_dispatches.id as manual_dispatch_id,
                  notification_manual_dispatches.requested_channels,
                  notification_manual_dispatches.audience,
                  notification_manual_dispatches.resend,
                  notification_manual_dispatches.target_count,
                  notification_manual_dispatches.expected_in_app_count,
                  notification_manual_dispatches.expected_email_count,
                  users.email as requested_by_email,
                  notification_event_outbox.created_at,
                  notification_event_outbox.updated_at
                from notification_event_outbox
                left join notification_manual_dispatches on notification_manual_dispatches.event_id = notification_event_outbox.id
                  and notification_manual_dispatches.club_id = notification_event_outbox.club_id
                left join host_action_notification_decisions on host_action_notification_decisions.event_id = notification_event_outbox.id
                  and host_action_notification_decisions.club_id = notification_event_outbox.club_id
                left join memberships on memberships.id = notification_manual_dispatches.requested_by_membership_id
                  and memberships.club_id = notification_manual_dispatches.club_id
                left join users on users.id = memberships.user_id
                where notification_event_outbox.club_id = ?
                  $statusPredicate
                  $cursorPredicate
                order by notification_event_outbox.updated_at desc, notification_event_outbox.created_at desc, notification_event_outbox.id desc
                limit ?
                """.trimIndent(),
                { resultSet, _ -> resultSet.toHostNotificationEvent() },
                *args.toTypedArray(),
            )
        return pageFromRows(rows, pageRequest.limit) { row ->
            notificationEventUpdatedAtDescCursor(row.updatedAt, row.createdAt, row.id.toString())
        }
    }

    private fun ResultSet.toNotificationEventOutboxItem(): NotificationEventOutboxItem =
        NotificationEventOutboxItem(
            id = uuid("id"),
            clubId = uuid("club_id"),
            eventType = NotificationEventType.valueOf(getString("event_type")),
            aggregateType = getString("aggregate_type"),
            aggregateId = uuid("aggregate_id"),
            payload = parsePayload(getString("payload_json")),
            status = NotificationEventOutboxStatus.valueOf(getString("status")),
            kafkaTopic = getString("kafka_topic"),
            kafkaKey = getString("kafka_key"),
            attemptCount = getInt("attempt_count"),
            lockedAt = utcOffsetDateTime("locked_at"),
            createdAt = utcOffsetDateTime("created_at"),
            requestId = getString("request_id"),
        )

    private fun ResultSet.toNotificationEventMessage(): NotificationEventMessage =
        NotificationEventMessage(
            eventId = uuid("id"),
            clubId = uuid("club_id"),
            clubSlug = getString("club_slug"),
            clubName = getString("club_name"),
            eventType = NotificationEventType.valueOf(getString("event_type")),
            aggregateType = getString("aggregate_type"),
            aggregateId = uuid("aggregate_id"),
            occurredAt = utcOffsetDateTime("created_at"),
            payload = parsePayload(getString("payload_json")),
        )

    private fun ResultSet.toHostNotificationEvent(): HostNotificationEvent =
        HostNotificationEvent(
            id = uuid("id"),
            eventType = NotificationEventType.valueOf(getString("event_type")),
            status = NotificationEventOutboxStatus.valueOf(getString("status")),
            attemptCount = getInt("attempt_count"),
            source = NotificationDispatchSource.valueOf(getString("source")),
            manualDispatch = toHostManualDispatchMetadata(),
            createdAt = utcOffsetDateTime("created_at"),
            updatedAt = utcOffsetDateTime("updated_at"),
        )

    private fun ResultSet.toHostManualDispatchMetadata(): HostNotificationManualDispatchMetadata? {
        val manualDispatchId = getString("manual_dispatch_id") ?: return null
        return HostNotificationManualDispatchMetadata(
            manualDispatchId = UUID.fromString(manualDispatchId),
            requestedChannels = ManualNotificationRequestedChannels.valueOf(getString("requested_channels")),
            audience = ManualNotificationAudience.valueOf(getString("audience")),
            resend = getBoolean("resend"),
            requestedBy = maskEmail(getString("requested_by_email")),
            targetCount = getInt("target_count"),
            expectedInAppCount = getInt("expected_in_app_count"),
            expectedEmailCount = getInt("expected_email_count"),
        )
    }

    private fun parsePayload(rawPayload: String): NotificationEventPayload = objectMapper.readValue(rawPayload, payloadType)

    private fun currentRequestId(): String? = MDC.get("requestId")?.takeIf { it.isNotBlank() }

    private fun resetStalePublishingRows(jdbcTemplate: JdbcTemplate) {
        // Take the same non-blocking locks as the pending claim. The owner may be
        // committing a broker acknowledgement while another relay is recovering leases.
        val expired =
            jdbcTemplate.queryForList(
                """
                select id from notification_event_outbox
                where status = 'PUBLISHING' and $NOTIFICATION_CLAIM_LEASE_EXPIRED_PREDICATE
                for update skip locked
                """.trimIndent(),
                String::class.java,
                -claimLeaseMicroseconds,
            )
        expired.chunked(LEASE_RECOVERY_BATCH_SIZE).forEach { ids ->
            jdbcTemplate.update(
                """
                update notification_event_outbox force index (primary)
                set status = 'PENDING',
                    locked_at = null,
                    next_attempt_at = utc_timestamp(6),
                    updated_at = utc_timestamp(6)
                where status = 'PUBLISHING' and $NOTIFICATION_CLAIM_LEASE_EXPIRED_PREDICATE
                  and id in (${ids.joinToString { "?" }})
                """.trimIndent(),
                -claimLeaseMicroseconds,
                *ids.toTypedArray(),
            )
        }
    }

    private fun maskEmail(email: String?): String {
        val value = email?.trim().orEmpty()
        val at = value.indexOf('@')
        if (at <= 0 || at == value.lastIndex) return "숨김"
        val domain = value.substring(at + 1)
        if (domain.isBlank()) return "숨김"
        return "${value.first()}***@$domain"
    }
}

private fun notificationEventUpdatedAtDescCursor(
    updatedAt: OffsetDateTime,
    createdAt: OffsetDateTime,
    id: String,
): String? =
    CursorCodec.encode(
        mapOf(
            "updatedAt" to updatedAt.toString(),
            "createdAt" to createdAt.toString(),
            "id" to id,
        ),
    )

private fun <T> pageFromRows(
    rows: List<T>,
    limit: Int,
    cursorFor: (T) -> String?,
): CursorPage<T> {
    val visibleRows = rows.take(limit)
    return CursorPage(
        items = visibleRows,
        nextCursor = if (rows.size > limit) visibleRows.lastOrNull()?.let(cursorFor) else null,
    )
}

private data class NotificationEventUpdatedAtDescCursor(
    val updatedAt: OffsetDateTime,
    val createdAt: OffsetDateTime,
    val id: String,
) {
    companion object {
        fun from(cursor: Map<String, String>): NotificationEventUpdatedAtDescCursor? {
            val updatedAt =
                cursor["updatedAt"]?.let { runCatching { OffsetDateTime.parse(it) }.getOrNull() }
                    ?: return null
            val createdAt =
                cursor["createdAt"]?.let { runCatching { OffsetDateTime.parse(it) }.getOrNull() }
                    ?: return null
            val id = cursor["id"]?.takeIf { it.isNotBlank() } ?: return null
            return NotificationEventUpdatedAtDescCursor(updatedAt, createdAt, id)
        }
    }
}
