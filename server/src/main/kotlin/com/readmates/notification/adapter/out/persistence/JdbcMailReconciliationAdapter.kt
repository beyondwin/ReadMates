package com.readmates.notification.adapter.out.persistence

import com.readmates.notification.application.model.MailReconciliation
import com.readmates.notification.application.model.ProviderDecision
import com.readmates.notification.application.port.out.MailReconciliationPort
import com.readmates.shared.db.dbString
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository
import java.util.UUID

@Repository
class JdbcMailReconciliationAdapter(
    private val jdbc: JdbcTemplate,
) : MailReconciliationPort {
    override fun settle(command: MailReconciliation): Boolean {
        if (command.decision == ProviderDecision.REOPEN) return reopen(command)
        val accepted = command.decision == ProviderDecision.ACCEPTED
        return jdbc.update(
            """
            update notification_deliveries
            set status = if(?, 'SENT', 'DEAD'), last_error = if(?, null, 'MAIL_PERMANENT'),
                sent_at = if(?, utc_timestamp(6), null), updated_at = utc_timestamp(6),
                smtp_decision = ?, smtp_review_id = ?, smtp_lease_at = null, locked_at = null
            where club_id = ? and event_id = ? and id = ? and smtp_attempt_id = ?
              and channel = 'EMAIL' and status = 'DEAD' and last_error = 'MAIL_AMBIGUOUS' and smtp_decision is null
              and smtp_review_id <=> ?
            """.trimIndent(),
            accepted,
            accepted,
            accepted,
            command.decision.name,
            command.nextReviewId.dbString(),
            command.clubId.dbString(),
            command.eventId.dbString(),
            command.deliveryId.dbString(),
            command.attemptId.dbString(),
            command.reviewId?.dbString(),
        ) == 1
    }

    private fun reopen(command: MailReconciliation): Boolean =
        jdbc.update(
            """
            update notification_deliveries
            set status = 'DEAD', last_error = 'MAIL_AMBIGUOUS', sent_at = null, updated_at = utc_timestamp(6),
                smtp_decision = null, smtp_review_id = ?
            where club_id = ? and event_id = ? and id = ? and smtp_attempt_id = ?
              and channel = 'EMAIL' and locked_at is null and smtp_lease_at is null
              and smtp_review_id = ? and smtp_decision = ?
              and ((status = 'SENT' and smtp_decision = 'ACCEPTED' and last_error is null)
                or (status = 'DEAD' and smtp_decision = 'REJECTED' and last_error = 'MAIL_PERMANENT'))
            """.trimIndent(),
            command.nextReviewId.dbString(),
            command.clubId.dbString(),
            command.eventId.dbString(),
            command.deliveryId.dbString(),
            command.attemptId.dbString(),
            command.reviewId?.dbString(),
            command.previousDecision?.name,
        ) == 1

    override fun audit(
        actor: UUID,
        command: MailReconciliation,
    ) {
        jdbc.update(
            """
            insert into platform_audit_events (id, actor_user_id, actor_platform_role, event_type, metadata_json)
            values (?, ?, 'OWNER', 'ADMIN_MAIL_RECONCILED',
                json_object('clubId', ?, 'eventId', ?, 'deliveryId', ?, 'attemptId', ?,
                            'before', ?, 'evidence', ?, 'decision', ?, 'previousReviewId', ?, 'reopenReason', ?))
            """.trimIndent(),
            command.nextReviewId.dbString(),
            actor.dbString(),
            command.clubId.dbString(),
            command.eventId.dbString(),
            command.deliveryId.dbString(),
            command.attemptId.dbString(),
            command.previousDecision?.name ?: "MAIL_AMBIGUOUS",
            if (command.decision == ProviderDecision.REOPEN) "CORRECTION" else "PROVIDER_LOG",
            command.decision.name,
            command.reviewId?.dbString(),
            command.reason?.name,
        )
    }
}
