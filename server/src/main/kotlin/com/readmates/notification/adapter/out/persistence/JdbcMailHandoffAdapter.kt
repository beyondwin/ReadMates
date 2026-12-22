package com.readmates.notification.adapter.out.persistence

import com.readmates.notification.application.model.HoldAction
import com.readmates.notification.application.model.MailHandoffCommand
import com.readmates.notification.application.port.out.MailHandoffPort
import com.readmates.shared.db.dbString
import com.readmates.shared.db.uuidOrNull
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository
import java.time.LocalDateTime
import java.util.UUID

internal const val OWNER_REASON = """
    case
      when activity.assignee_id is not null and investigator.user_id is null then 'ACCESS_LOST'
      when activity.assignee_id is not null and activity.occurred_at <= utc_timestamp(6) - interval 24 hour then 'INACTIVE'
      when activity.last_check = 'OWNER_REVIEW' then 'REQUESTED'
    end
"""

internal const val HELD_MAIL =
    "notification_deliveries.channel = 'EMAIL' and notification_deliveries.status = 'DEAD' " +
        "and notification_deliveries.last_error = 'MAIL_AMBIGUOUS'"

// Never expose the full SMTP attempt reference to a handoff client.
internal const val HOLD_KEY = """
    sha2(concat_ws(':', notification_deliveries.id, coalesce(notification_deliveries.smtp_attempt_id, '-'),
         coalesce(notification_deliveries.smtp_review_id, '-'), notification_deliveries.updated_at), 256)
"""

@Repository
class JdbcMailHandoffAdapter(
    private val jdbc: JdbcTemplate,
) : MailHandoffPort {
    override fun append(
        command: MailHandoffCommand,
        actorId: UUID,
        owner: Boolean,
    ): Boolean {
        val key =
            jdbc
                .query(
                    """
                    select $HOLD_KEY as hold_key from notification_deliveries
                    where id = ? and event_id = ? and club_id = ? and $HELD_MAIL for update
                    """.trimIndent(),
                    { row, _ -> row.getString("hold_key") },
                    command.deliveryId.dbString(),
                    command.eventId.dbString(),
                    command.clubId.dbString(),
                ).singleOrNull()
        if (key != command.key) return false
        val previous = latest(command)
        return previous.version == command.version && previous.allows(command.action, actorId, owner) &&
            record(command, actorId, previous)
    }

    private fun latest(command: MailHandoffCommand): Assignment =
        jdbc
            .query(
                """
                select version, assignee_id, last_check, checked_at from notification_mail_hold_activity
                where delivery_id = ? and hold_key = ? order by version desc limit 1 for update
                """.trimIndent(),
                { row, _ ->
                    Assignment(
                        row.getLong("version"),
                        row.uuidOrNull("assignee_id"),
                        row.getString("last_check"),
                        row.getObject("checked_at", LocalDateTime::class.java),
                    )
                },
                command.deliveryId.dbString(),
                command.key,
            ).singleOrNull() ?: Assignment(0, null, null, null)

    private fun record(
        command: MailHandoffCommand,
        actorId: UUID,
        previous: Assignment,
    ): Boolean {
        val check = command.action != HoldAction.TAKE && command.action != HoldAction.RELEASE
        return jdbc.update(
            """
            insert into notification_mail_hold_activity
                (delivery_id, hold_key, version, actor_id, action, assignee_id, last_check, checked_at)
            values (?, ?, ?, ?, ?, ?, ?, if(?, utc_timestamp(6), ?))
            """.trimIndent(),
            command.deliveryId.dbString(),
            command.key,
            previous.version + 1,
            actorId.dbString(),
            command.action.name,
            if (command.action == HoldAction.RELEASE) null else actorId.dbString(),
            if (check) command.action.name else previous.lastCheck,
            check,
            previous.checkedAt,
        ) == 1
    }
}

private data class Assignment(
    val version: Long,
    val assignee: UUID?,
    val lastCheck: String?,
    val checkedAt: LocalDateTime?,
) {
    fun allows(
        action: HoldAction,
        actorId: UUID,
        owner: Boolean,
    ): Boolean =
        when (action) {
            HoldAction.TAKE -> assignee == null
            HoldAction.RELEASE -> assignee != null && (owner || assignee == actorId)
            else -> assignee == actorId
        }
}
