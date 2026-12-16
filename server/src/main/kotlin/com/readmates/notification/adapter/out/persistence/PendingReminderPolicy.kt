package com.readmates.notification.adapter.out.persistence

import com.readmates.notification.application.NotificationApplicationError
import com.readmates.notification.application.NotificationApplicationException
import com.readmates.shared.db.dbString
import org.springframework.jdbc.core.JdbcTemplate
import java.time.Clock
import java.time.LocalDate
import java.time.ZoneOffset
import java.util.UUID

internal const val PENDING_REMINDER_TARGETS = """
    from memberships
    join clubs on memberships.club_id = clubs.id and clubs.status = 'ACTIVE'
    join session_participants p on p.membership_id = memberships.id and p.club_id = memberships.club_id
    join sessions s on s.id = p.session_id and s.club_id = p.club_id
    where s.id = ? and s.state = 'OPEN' and memberships.club_id = ?
      and memberships.status = 'ACTIVE'
      and p.participation_status = 'ACTIVE' and p.rsvp_status = 'NO_RESPONSE'
"""

internal class PendingReminderPolicy(
    private val db: JdbcTemplate,
    private val clock: Clock,
) {
    fun checkAvailable(
        clubId: UUID,
        sessionId: UUID,
    ) {
        val today = LocalDate.now(clock)
        val scheduled =
            db
                .query(
                    """
                    select p.session_reminder_enabled and s.session_date = ? and s.visibility in ('MEMBER', 'PUBLIC')
                    from sessions s
                    join club_notification_policies p on p.club_id = s.club_id
                    where s.club_id = ? and s.id = ? and s.state = 'OPEN' and s.session_date is not null
                    for share
                    """.trimIndent(),
                    { row, _ -> row.getBoolean(1) },
                    today.plusDays(1),
                    clubId.dbString(),
                    sessionId.dbString(),
                ).singleOrNull() ?: throw NotificationApplicationException(
                NotificationApplicationError.MANUAL_NOTIFICATION_POLICY_UNAVAILABLE,
                "Missing reminder policy or schedule",
            )
        if (scheduled || alreadyRequested(clubId, sessionId, today)) {
            throw NotificationApplicationException(
                NotificationApplicationError.MANUAL_NOTIFICATION_REMINDER_DUPLICATE,
                "An automatic reminder is scheduled or was requested today",
            )
        }
    }

    private fun alreadyRequested(
        clubId: UUID,
        sessionId: UUID,
        today: LocalDate,
    ): Boolean =
        db
            .queryForList(
                """
                select id from notification_event_outbox
                where club_id = ? and aggregate_type = 'SESSION' and aggregate_id = ?
                  and event_type = 'SESSION_REMINDER_DUE' and dedupe_key like 'session-reminder:%'
                  and created_at >= ? and created_at < ?
                limit 1 for share
                """.trimIndent(),
                String::class.java,
                clubId.dbString(),
                sessionId.dbString(),
                today.atStartOfDay(clock.zone).withZoneSameInstant(ZoneOffset.UTC).toLocalDateTime(),
                today
                    .plusDays(1)
                    .atStartOfDay(clock.zone)
                    .withZoneSameInstant(ZoneOffset.UTC)
                    .toLocalDateTime(),
            ).isNotEmpty()
}
