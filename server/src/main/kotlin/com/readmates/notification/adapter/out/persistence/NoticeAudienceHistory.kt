package com.readmates.notification.adapter.out.persistence

import com.readmates.notification.application.model.ManualNotificationSelection
import com.readmates.notification.application.model.NoticeAudienceComparison
import com.readmates.notification.application.model.NoticeChannelChange
import com.readmates.notification.application.model.NotificationEventPayload
import com.readmates.notification.application.model.NotificationManualDispatchPayload
import com.readmates.notification.application.port.out.ManualNotificationTargetSnapshot
import com.readmates.notification.domain.NotificationEventType
import com.readmates.shared.db.dbString
import com.readmates.shared.db.utcOffsetDateTime
import com.readmates.shared.db.uuid
import org.springframework.jdbc.core.JdbcTemplate
import tools.jackson.core.JacksonException
import tools.jackson.databind.ObjectMapper
import java.sql.ResultSet
import java.util.UUID

internal class NoticeAudienceHistory(
    private val jdbc: JdbcTemplate,
    private val mapper: ObjectMapper,
) {
    fun compare(
        clubId: UUID,
        selection: ManualNotificationSelection,
        current: ManualNotificationTargetSnapshot,
    ): ManualNotificationTargetSnapshot {
        if (selection.eventType !in RECORD_EVENTS) return current
        return jdbc
            .query(
                """
                select d.id, d.event_type, d.created_at, d.target_count, d.requested_channels,
                       d.expected_in_app_count, d.expected_email_count, o.payload_json
                from notification_manual_dispatches d
                left join notification_event_outbox o on o.id = d.event_id and o.club_id = d.club_id
                  and o.aggregate_type = 'SESSION' and o.aggregate_id = d.session_id and o.event_type = d.event_type
                where d.club_id = ? and d.session_id = ?
                  and d.event_type in ('SESSION_RECORD_UPDATED', 'FEEDBACK_DOCUMENT_PUBLISHED')
                order by d.created_at desc, d.id desc limit 1
                """.trimIndent(),
                { row, _ -> comparison(row, selection.sessionId, current) },
                clubId.dbString(),
                selection.sessionId.dbString(),
            ).firstOrNull() ?: current
    }

    private fun comparison(
        row: ResultSet,
        sessionId: UUID,
        current: ManualNotificationTargetSnapshot,
    ): ManualNotificationTargetSnapshot {
        val previous = row.getString("payload_json")?.let { decode(it, sessionId) }?.takeIf { it.matches(row) }
        return current.copy(
            previousDispatchId = row.uuid("id"),
            comparison =
                NoticeAudienceComparison(
                    eventType = NotificationEventType.valueOf(row.getString("event_type")),
                    requestedAt = row.utcOffsetDateTime("created_at").toString(),
                    inApp = previous?.inAppMembershipIds?.let { difference(it, current.inAppMembershipIds) },
                    email = previous?.emailMembershipIds?.let { difference(it, current.emailMembershipIds) },
                ),
        )
    }

    private fun decode(
        json: String,
        sessionId: UUID,
    ): NotificationManualDispatchPayload? =
        try {
            mapper.readValue(json, NotificationEventPayload::class.java)?.takeIf { it.sessionId == sessionId }?.manualDispatch
        } catch (_: JacksonException) {
            null
        }
}

private val RECORD_EVENTS = setOf(NotificationEventType.SESSION_RECORD_UPDATED, NotificationEventType.FEEDBACK_DOCUMENT_PUBLISHED)

private fun NotificationManualDispatchPayload.matches(row: ResultSet): Boolean {
    val targets = targetMembershipIds.toSet()
    val app = inAppMembershipIds.toSet()
    val email = emailMembershipIds.toSet()
    val complete =
        targets.isNotEmpty() && targets.size == row.getInt("target_count") &&
            app.size == row.getInt("expected_in_app_count") && email.size == row.getInt("expected_email_count")
    val unique = targets.size == targetMembershipIds.size && app.size == inAppMembershipIds.size && email.size == emailMembershipIds.size
    return complete && unique && id == row.uuid("id") && requestedChannels.name == row.getString("requested_channels") &&
        targets.containsAll(app) && targets.containsAll(email)
}

private fun difference(
    previous: List<UUID>,
    current: List<UUID>,
): NoticeChannelChange {
    val old = previous.toSet()
    val kept = current.count { it in old }
    return NoticeChannelChange(kept, current.size - kept, old.size - kept)
}
