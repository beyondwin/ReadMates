package com.readmates.notification.adapter.out.persistence

import com.readmates.notification.application.model.ClaimedNotificationDeliveryItem
import com.readmates.notification.application.model.ManualNotificationAudience
import com.readmates.notification.application.model.ManualNotificationContentRevision
import com.readmates.notification.application.model.NotificationEventPayload
import com.readmates.shared.db.dbString
import org.springframework.jdbc.core.JdbcTemplate
import java.sql.ResultSet
import java.util.UUID

internal class NotificationDeliveryClaimOperations(
    private val rowMappers: NotificationDeliveryRowMappers,
    private val claimLeaseMicroseconds: Long,
) {
    fun claimEmailDelivery(
        jdbcTemplate: JdbcTemplate,
        id: UUID,
    ): ClaimedNotificationDeliveryItem? {
        resetStaleSendingRows(jdbcTemplate)
        val selectedId =
            jdbcTemplate
                .query(
                    """
                    select id
                    from notification_deliveries
                    where id = ?
                      and channel = 'EMAIL'
                      and status in ('PENDING', 'FAILED')
                      and next_attempt_at <= utc_timestamp(6)
                    limit 1
                    for update skip locked
                    """.trimIndent(),
                    { resultSet, _ -> resultSet.getString("id").let(UUID::fromString) },
                    id.dbString(),
                ).firstOrNull() ?: return null

        val updated =
            jdbcTemplate.update(
                """
                update notification_deliveries
                set status = 'SENDING',
                    locked_at = utc_timestamp(6),
                    updated_at = utc_timestamp(6)
                where id = ?
                  and channel = 'EMAIL'
                  and status in ('PENDING', 'FAILED')
                """.trimIndent(),
                selectedId.dbString(),
            )
        if (updated == 0) {
            return null
        }

        return claimedDeliveryItems(jdbcTemplate, listOf(selectedId)).firstOrNull()
    }

    fun claimEmailDeliveries(
        jdbcTemplate: JdbcTemplate,
        limit: Int,
    ): List<ClaimedNotificationDeliveryItem> {
        if (limit <= 0) {
            return emptyList()
        }

        resetStaleSendingRows(jdbcTemplate)
        val ids =
            jdbcTemplate.query(
                """
                select id
                from notification_deliveries force index (notification_deliveries_retry_idx)
                where channel = 'EMAIL'
                  and status in ('PENDING', 'FAILED')
                  and next_attempt_at <= utc_timestamp(6)
                order by next_attempt_at, created_at
                limit ?
                for update skip locked
                """.trimIndent(),
                { resultSet, _ -> resultSet.getString("id").let(UUID::fromString) },
                limit,
            )
        if (ids.isEmpty()) {
            return emptyList()
        }

        val placeholders = ids.joinToString(",") { "?" }
        jdbcTemplate.update(
            """
            update notification_deliveries
            set status = 'SENDING',
                locked_at = utc_timestamp(6),
                updated_at = utc_timestamp(6)
            where id in ($placeholders)
              and channel = 'EMAIL'
              and status in ('PENDING', 'FAILED')
            """.trimIndent(),
            *ids.map { it.dbString() as Any }.toTypedArray(),
        )

        return claimedDeliveryItems(jdbcTemplate, ids)
    }

    fun claimEmailDeliveriesForClub(
        jdbcTemplate: JdbcTemplate,
        clubId: UUID,
        limit: Int,
    ): List<ClaimedNotificationDeliveryItem> {
        if (limit <= 0) {
            return emptyList()
        }

        resetStaleSendingRows(jdbcTemplate, clubId)
        val ids =
            jdbcTemplate.query(
                """
                select id
                from notification_deliveries
                where club_id = ?
                  and channel = 'EMAIL'
                  and status in ('PENDING', 'FAILED')
                  and next_attempt_at <= utc_timestamp(6)
                order by next_attempt_at, created_at
                limit ?
                for update skip locked
                """.trimIndent(),
                { resultSet, _ -> resultSet.getString("id").let(UUID::fromString) },
                clubId.dbString(),
                limit,
            )
        if (ids.isEmpty()) {
            return emptyList()
        }

        val placeholders = ids.joinToString(",") { "?" }
        jdbcTemplate.update(
            """
            update notification_deliveries
            set status = 'SENDING',
                locked_at = utc_timestamp(6),
                updated_at = utc_timestamp(6)
            where club_id = ?
              and id in ($placeholders)
              and channel = 'EMAIL'
              and status in ('PENDING', 'FAILED')
            """.trimIndent(),
            *(listOf(clubId.dbString() as Any) + ids.map { it.dbString() as Any }).toTypedArray(),
        )

        return claimedDeliveryItems(jdbcTemplate, ids)
    }

    fun claimHostEmailDelivery(
        jdbcTemplate: JdbcTemplate,
        clubId: UUID,
        id: UUID,
    ): ClaimedNotificationDeliveryItem? {
        resetStaleSendingRows(jdbcTemplate, clubId)
        val selectedId =
            jdbcTemplate
                .query(
                    """
                    select id
                    from notification_deliveries
                    where club_id = ?
                      and id = ?
                      and channel = 'EMAIL'
                      and status in ('PENDING', 'FAILED')
                      and next_attempt_at <= utc_timestamp(6)
                    limit 1
                    for update skip locked
                    """.trimIndent(),
                    { resultSet, _ -> resultSet.getString("id").let(UUID::fromString) },
                    clubId.dbString(),
                    id.dbString(),
                ).firstOrNull() ?: return null

        val updated =
            jdbcTemplate.update(
                """
                update notification_deliveries
                set status = 'SENDING',
                    locked_at = utc_timestamp(6),
                    updated_at = utc_timestamp(6)
                where club_id = ?
                  and id = ?
                  and channel = 'EMAIL'
                  and status in ('PENDING', 'FAILED')
                """.trimIndent(),
                clubId.dbString(),
                selectedId.dbString(),
            )
        if (updated == 0) {
            return null
        }

        return claimedDeliveryItems(jdbcTemplate, listOf(selectedId)).firstOrNull()
    }

    private fun claimedDeliveryItems(
        jdbcTemplate: JdbcTemplate,
        ids: List<UUID>,
    ): List<ClaimedNotificationDeliveryItem> {
        if (ids.isEmpty()) {
            return emptyList()
        }

        val placeholders = ids.joinToString(",") { "?" }
        val orderedArgs = (ids.map { it.dbString() as Any } + ids.map { it.dbString() as Any }).toTypedArray()
        val skipped = mutableMapOf<String, MutableList<UUID>>()
        val claimed =
            jdbcTemplate.query(
                """
                select
                  notification_deliveries.id,
                  notification_deliveries.event_id,
                  notification_deliveries.club_id,
                  notification_deliveries.recipient_membership_id,
                  notification_deliveries.channel,
                  notification_deliveries.status,
                  notification_deliveries.attempt_count,
                  notification_deliveries.locked_at,
                  notification_deliveries.created_at,
                  notification_event_outbox.event_type,
                  notification_event_outbox.aggregate_id,
                  notification_event_outbox.payload_json,
                  notification_deliveries.last_replay_preview_id,
                  record_session.state as record_session_state,
                  record_session.visibility as record_visibility,
                  participant.attendance_status as record_attendance,
                  case when record_session.id is not null and notification_event_outbox.event_type = 'FEEDBACK_DOCUMENT_PUBLISHED'
                    then (select max(doc.version) from session_feedback_documents doc
                      where doc.club_id = record_session.club_id and doc.session_id = record_session.id)
                  end as document_version,
                  case when record_session.id is not null
                    then (select rev.snapshot_sha256 from session_record_revisions rev
                      where rev.club_id = record_session.club_id and rev.session_id = record_session.id
                      order by rev.version desc limit 1)
                  end as record_revision,
                  clubs.slug as club_slug,
                  clubs.name as club_name,
                  users.email as recipient_email,
                  coalesce(memberships.short_name, users.name) as display_name,
                  memberships.status = 'ACTIVE' and clubs.status = 'ACTIVE'
                      and nullif(trim(users.email), '') is not null
                      and coalesce(settings.email_enabled, true)
                      and case notification_event_outbox.event_type
                        when 'NEXT_BOOK_PUBLISHED' then coalesce(settings.next_book_published_enabled, true)
                        when 'SESSION_REMINDER_DUE' then coalesce(settings.session_reminder_due_enabled, true)
                        when 'FEEDBACK_DOCUMENT_PUBLISHED' then coalesce(settings.feedback_document_published_enabled, true)
                        when 'SESSION_RECORD_UPDATED' then coalesce(settings.feedback_document_published_enabled, true)
                        when 'REVIEW_PUBLISHED' then coalesce(settings.review_published_enabled, false)
                        else false
                      end
                      and (not ($PENDING_RSVP) or exists (
                        select 1 from session_participants p
                        join sessions s on s.club_id = p.club_id and s.id = p.session_id
                        where p.club_id = memberships.club_id and p.membership_id = memberships.id
                          and p.session_id = notification_event_outbox.aggregate_id
                          and s.state = 'OPEN' and p.participation_status = 'ACTIVE' and p.rsvp_status = 'NO_RESPONSE'
                      )) as still_eligible,
                  ($PENDING_RSVP) as pending_rsvp
                from notification_deliveries
                join notification_event_outbox on notification_event_outbox.id = notification_deliveries.event_id
                  and notification_event_outbox.club_id = notification_deliveries.club_id
                join clubs on clubs.id = notification_event_outbox.club_id
                join memberships on memberships.id = notification_deliveries.recipient_membership_id
                  and memberships.club_id = notification_deliveries.club_id
                join users on users.id = memberships.user_id
                left join notification_preferences settings on settings.membership_id = memberships.id
                  and settings.club_id = memberships.club_id
                left join sessions record_session
                  on notification_event_outbox.event_type in ('FEEDBACK_DOCUMENT_PUBLISHED', 'SESSION_RECORD_UPDATED')
                  and record_session.id = notification_event_outbox.aggregate_id
                  and record_session.club_id = notification_event_outbox.club_id
                left join session_participants participant on participant.session_id = record_session.id
                  and participant.club_id = record_session.club_id and participant.membership_id = memberships.id
                  and participant.participation_status = 'ACTIVE'
                where notification_deliveries.id in ($placeholders)
                order by field(notification_deliveries.id, $placeholders)
                """.trimIndent(),
                { resultSet, _ ->
                    val reason = skipReason(resultSet)
                    if (reason == null) {
                        with(rowMappers) { resultSet.toClaimedNotificationDeliveryItem() }
                    } else {
                        skipped.getOrPut(reason) { mutableListOf() }.add(UUID.fromString(resultSet.getString("id")))
                        null
                    }
                },
                *orderedArgs,
            )
        markSkipped(jdbcTemplate, skipped)
        return claimed.filterNotNull()
    }

    private fun markSkipped(
        jdbcTemplate: JdbcTemplate,
        skipped: Map<String, List<UUID>>,
    ) {
        skipped.forEach { (reason, skippedIds) ->
            jdbcTemplate.update(
                """
                update notification_deliveries
                set status = 'SKIPPED',
                    skip_reason = ?,
                    locked_at = null,
                    updated_at = utc_timestamp(6)
                where status = 'SENDING' and id in (${skippedIds.joinToString(",") { "?" }})
                """.trimIndent(),
                reason,
                *skippedIds.map { it.dbString() }.toTypedArray(),
            )
        }
    }

    private fun skipReason(row: ResultSet): String? {
        val replay = row.getString("last_replay_preview_id") != null
        val ineligible = if (replay) "REPLAY_INELIGIBLE" else "SEND_INELIGIBLE"
        if (!row.getBoolean("still_eligible")) {
            return if (!replay && row.getBoolean("pending_rsvp")) "RSVP_REMINDER_INELIGIBLE" else ineligible
        }
        val eventType = row.getString("event_type")
        if (eventType !in RECORD_EVENTS) return null
        val unavailable = if (replay) "REPLAY_SOURCE_UNAVAILABLE" else "SEND_SOURCE_UNAVAILABLE"
        val sessionId = UUID.fromString(row.getString("aggregate_id"))
        val payload = rowMappers.parsePayload(row.getString("payload_json"))
        if (payload.sessionId != null && payload.sessionId != sessionId) return unavailable
        val revision = currentRevision(row, eventType, sessionId, payload)
        val expectedRevision = payload.manualDispatch?.contentRevision
        return when {
            revision == null || (expectedRevision != null && revision != expectedRevision) -> unavailable
            !eligibleAudience(payload.manualDispatch?.audience, row.getString("record_attendance")) -> ineligible
            else -> null
        }
    }

    private fun currentRevision(
        row: ResultSet,
        eventType: String,
        sessionId: UUID,
        payload: NotificationEventPayload,
    ): String? {
        val state = row.getString("record_session_state")
        return if (eventType == "FEEDBACK_DOCUMENT_PUBLISHED") {
            val version = row.getObject("document_version", Int::class.javaObjectType)
            val matchingVersion = payload.documentVersion == null || payload.documentVersion == version
            if (state in FEEDBACK_STATES && version != null && matchingVersion) {
                ManualNotificationContentRevision.feedbackDispatch(sessionId, version, row.getString("record_revision"))
            } else {
                null
            }
        } else {
            row.getString("record_revision")?.takeIf {
                state in ARCHIVE_STATES && row.getString("record_visibility") in ARCHIVE_VISIBILITIES
            }
        }
    }

    private fun eligibleAudience(
        audience: ManualNotificationAudience?,
        attendance: String?,
    ): Boolean =
        when (audience) {
            null, ManualNotificationAudience.CONFIRMED_ATTENDEES -> attendance == "ATTENDED"
            ManualNotificationAudience.SESSION_PARTICIPANTS -> attendance != null
            ManualNotificationAudience.ALL_ACTIVE_MEMBERS, ManualNotificationAudience.SELECTED_MEMBERS -> true
            ManualNotificationAudience.RSVP_PENDING -> false
        }

    private fun resetStaleSendingRows(
        jdbcTemplate: JdbcTemplate,
        clubId: UUID? = null,
    ) {
        val clubPredicate = if (clubId == null) "" else "and club_id = ?"
        val args = if (clubId == null) emptyArray() else arrayOf(clubId.dbString() as Any)
        // A concurrent worker can be finishing a send while the lease expires.
        val expired =
            jdbcTemplate.queryForList(
                """
                select id from notification_deliveries
                where channel = 'EMAIL' and status = 'SENDING'
                  and $NOTIFICATION_CLAIM_LEASE_EXPIRED_PREDICATE
                  $clubPredicate
                for update skip locked
                """.trimIndent(),
                String::class.java,
                -claimLeaseMicroseconds,
                *args,
            )
        expired.chunked(DELIVERY_RECOVERY_BATCH_SIZE).forEach { ids ->
            jdbcTemplate.update(
                """
                update notification_deliveries force index (primary)
                set status = if(smtp_lease_at is null, 'PENDING', 'DEAD'),
                    last_error = if(smtp_lease_at is null, last_error, 'MAIL_AMBIGUOUS'),
                    attempt_count = attempt_count + if(smtp_lease_at is null, 0, 1),
                    locked_at = null,
                    next_attempt_at = utc_timestamp(6),
                    updated_at = utc_timestamp(6)
                where channel = 'EMAIL' and status = 'SENDING'
                  and $NOTIFICATION_CLAIM_LEASE_EXPIRED_PREDICATE
                  $clubPredicate
                  and id in (${ids.joinToString { "?" }})
                """.trimIndent(),
                -claimLeaseMicroseconds,
                *args,
                *ids.toTypedArray(),
            )
        }
    }
}

private const val DELIVERY_RECOVERY_BATCH_SIZE = 200
private const val PENDING_RSVP = """
notification_event_outbox.event_type = 'SESSION_REMINDER_DUE'
and coalesce(notification_event_outbox.payload_json ->> '$.manualDispatch.audience', '') = 'RSVP_PENDING'
"""
private val RECORD_EVENTS = setOf("FEEDBACK_DOCUMENT_PUBLISHED", "SESSION_RECORD_UPDATED")
private val ARCHIVE_STATES = setOf("CLOSED", "PUBLISHED")
private val FEEDBACK_STATES = ARCHIVE_STATES + "OPEN"
private val ARCHIVE_VISIBILITIES = setOf("MEMBER", "PUBLIC", "MEMBER_ONLY")
