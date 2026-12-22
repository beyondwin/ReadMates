package com.readmates.notification.adapter.out.persistence

import com.readmates.notification.application.model.ManualNotificationAudience
import com.readmates.notification.application.model.NotificationEventMessage
import com.readmates.notification.application.model.NotificationManualDispatchPayload
import com.readmates.notification.application.model.RecordDeliveryRecovery
import com.readmates.notification.application.port.out.ManualNotificationSessionContext
import com.readmates.notification.application.port.out.contentRevision
import com.readmates.notification.domain.NotificationEventType
import com.readmates.shared.db.dbString
import org.springframework.jdbc.core.JdbcTemplate
import java.util.UUID

private const val MAX_RECOVERY_TARGETS = 500

internal val recoverableRecords =
    setOf(NotificationEventType.SESSION_RECORD_UPDATED, NotificationEventType.FEEDBACK_DOCUMENT_PUBLISHED)

/** Both Kafka and an owner can reach this gate. Acquire locks in the same order as manual confirmation. */
internal class RecordDeliveryGate(
    private val jdbc: JdbcTemplate,
) {
    fun lock(
        message: NotificationEventMessage,
        recovery: RecordDeliveryRecovery?,
    ): Boolean {
        val manual = message.payload.manualDispatch ?: return false
        if (!activeClub(message.clubId)) return false
        val session =
            ManualNotificationDispatchReadQueries(jdbc, ManualNotificationDispatchRows)
                .findSessionContext(message.clubId, message.aggregateId, forUpdate = true) ?: return false
        return session.matches(message, manual) && latest(message, manual) &&
            (recovery == null || validSnapshot(manual, recovery))
    }

    private fun activeClub(clubId: UUID): Boolean =
        jdbc
            .queryForList("select status from clubs where id = ? for update", String::class.java, clubId.dbString())
            .singleOrNull() == "ACTIVE"

    private fun ManualNotificationSessionContext.matches(
        message: NotificationEventMessage,
        manual: NotificationManualDispatchPayload,
    ): Boolean {
        if (message.aggregateType != "SESSION" || message.payload.sessionId != sessionId) return false
        if (manual.contentRevision == null || manual.contentRevision != contentRevision(message.eventType)) return false
        return when (message.eventType) {
            NotificationEventType.FEEDBACK_DOCUMENT_PUBLISHED ->
                feedbackDocumentUploaded && state in setOf("OPEN", "CLOSED", "PUBLISHED")
            NotificationEventType.SESSION_RECORD_UPDATED ->
                state in setOf("CLOSED", "PUBLISHED") && visibility in setOf("MEMBER", "PUBLIC", "MEMBER_ONLY")
            else -> false
        }
    }

    private fun latest(
        message: NotificationEventMessage,
        manual: NotificationManualDispatchPayload,
    ): Boolean =
        jdbc
            .queryForList(
                """
                select d.id from notification_manual_dispatches d
                join notification_event_outbox o on o.id = d.event_id and o.club_id = d.club_id
                where d.club_id = ? and d.session_id = ? and d.event_type = ? and d.content_revision = ?
                order by d.created_at desc, d.id desc limit 1 for update
                """.trimIndent(),
                String::class.java,
                message.clubId.dbString(),
                message.aggregateId.dbString(),
                message.eventType.name,
                manual.contentRevision,
            ).singleOrNull() == manual.id.dbString()

    private fun validSnapshot(
        manual: NotificationManualDispatchPayload,
        recovery: RecordDeliveryRecovery,
    ): Boolean {
        val targets = manual.targetMembershipIds.toSet()
        val app = manual.inAppMembershipIds.toSet()
        val mail = manual.emailMembershipIds.toSet()
        return targets.size in 1..MAX_RECOVERY_TARGETS &&
            app.size == recovery.appCount && mail.size == recovery.emailCount &&
            targets.containsAll(app) && targets.containsAll(mail) && manual.id == recovery.manualDispatchId
    }

    fun eligible(message: NotificationEventMessage): Set<UUID> {
        val manual = requireNotNull(message.payload.manualDispatch)
        val ids = manual.targetMembershipIds.distinct()
        if (ids.isEmpty()) return emptySet()
        val audience =
            when (manual.audience) {
                ManualNotificationAudience.CONFIRMED_ATTENDEES -> "and p.attendance_status = 'ATTENDED'"
                ManualNotificationAudience.SESSION_PARTICIPANTS -> "and p.membership_id is not null"
                ManualNotificationAudience.ALL_ACTIVE_MEMBERS, ManualNotificationAudience.SELECTED_MEMBERS -> ""
                ManualNotificationAudience.RSVP_PENDING -> return emptySet()
            }
        return jdbc
            .queryForList(
                """
                select m.id from memberships m
                left join session_participants p on p.club_id = m.club_id and p.membership_id = m.id
                  and p.session_id = ? and p.participation_status = 'ACTIVE'
                where m.club_id = ? and m.status = 'ACTIVE' and m.id in (${ids.joinToString(",") { "?" }})
                $audience for update
                """.trimIndent(),
                String::class.java,
                message.aggregateId.dbString(),
                message.clubId.dbString(),
                *ids.map(UUID::dbString).toTypedArray(),
            ).map(UUID::fromString)
            .toSet()
    }
}
