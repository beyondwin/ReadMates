package com.readmates.notification.adapter.out.persistence

import com.readmates.notification.application.config.NotificationRuntimeProperties
import com.readmates.notification.application.model.RecordDeliveryReceipt
import com.readmates.notification.application.model.RecordDeliveryRecovery
import com.readmates.notification.domain.NotificationChannel
import com.readmates.notification.domain.NotificationDeliveryStatus
import com.readmates.shared.db.dbString
import org.springframework.jdbc.core.JdbcTemplate
import java.util.UUID

internal class RecordDeliveryRestoration(
    private val jdbc: JdbcTemplate,
    private val runtime: NotificationRuntimeProperties,
) {
    fun restore(
        command: RecordDeliveryRecovery,
        planning: NotificationDeliveryPlanningOperations,
    ): RecordDeliveryReceipt? {
        if (!eligible(command)) return null
        val rows = planning.recover(jdbc, command)
        if (rows.isEmpty()) return null
        val registered = rows.count { it.channel == NotificationChannel.IN_APP && it.status == NotificationDeliveryStatus.SENT }
        val queued = rows.count { it.channel == NotificationChannel.EMAIL && it.status == NotificationDeliveryStatus.PENDING }
        return RecordDeliveryReceipt(command.eventId, registered, queued)
    }

    private fun eligible(command: RecordDeliveryRecovery): Boolean {
        if (command.emailCount > 0 && !(runtime.enabled && runtime.worker.enabled)) return false
        return jdbc.queryForObject(
            """
            select exists (
              select 1 from notification_manual_dispatches
              join notification_event_outbox on notification_event_outbox.id = notification_manual_dispatches.event_id
                and notification_event_outbox.club_id = notification_manual_dispatches.club_id
                and notification_event_outbox.aggregate_id = notification_manual_dispatches.session_id
                and notification_event_outbox.event_type = notification_manual_dispatches.event_type
              where notification_manual_dispatches.club_id = ? and notification_manual_dispatches.event_id = ?
                and notification_manual_dispatches.id = ? and notification_manual_dispatches.preview_id is not null
                and notification_manual_dispatches.expected_in_app_count = ?
                and notification_manual_dispatches.expected_email_count = ?
                and notification_event_outbox.published_at <= utc_timestamp(6) - interval 2 minute
                and notification_event_outbox.created_at > timestampadd(second, ?, utc_timestamp(6))
                and $MANUAL_DELIVERY_WAIT
            )
            """.trimIndent(),
            Boolean::class.java,
            command.clubId.dbString(),
            command.eventId.dbString(),
            command.manualDispatchId.dbString(),
            command.appCount,
            command.emailCount,
            -runtime.worker.eventMaxAge.seconds,
        ) == true
    }

    fun audit(
        actor: UUID,
        command: RecordDeliveryRecovery,
    ) {
        check(
            jdbc.update(
                """
                insert into platform_audit_events (id, actor_user_id, actor_platform_role, event_type, metadata_json)
                values (uuid(), ?, 'OWNER', 'ADMIN_RECORD_DELIVERY_RECOVERED',
                    json_object('clubId', ?, 'eventId', ?, 'appCount', ?, 'emailCount', ?))
                """.trimIndent(),
                actor.dbString(),
                command.clubId.dbString(),
                command.eventId.dbString(),
                command.appCount,
                command.emailCount,
            ) == 1,
        )
    }
}
