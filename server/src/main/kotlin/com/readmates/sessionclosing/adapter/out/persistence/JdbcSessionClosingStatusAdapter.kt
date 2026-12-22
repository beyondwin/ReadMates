package com.readmates.sessionclosing.adapter.out.persistence

import com.readmates.feedback.application.FeedbackDocumentParser
import com.readmates.feedback.application.isReadable
import com.readmates.session.domain.PublicSiteVisibility
import com.readmates.session.domain.SessionAccessScope
import com.readmates.session.domain.SessionExposure
import com.readmates.session.domain.toCompatibility
import com.readmates.sessionclosing.application.model.FeedbackDocumentClosingState
import com.readmates.sessionclosing.application.model.NotificationClosingEvent
import com.readmates.sessionclosing.application.model.NotificationClosingStatus
import com.readmates.sessionclosing.application.model.SessionClosingSnapshot
import com.readmates.sessionclosing.application.port.out.LoadSessionClosingStatusPort
import com.readmates.sessionrecord.application.model.SessionRecordVisibility
import com.readmates.shared.db.CLOSING_DELIVERY_STATUS
import com.readmates.shared.db.CLOSING_EVENT_TYPES
import com.readmates.shared.db.CLOSING_REPLAY_SKIP
import com.readmates.shared.db.CLOSING_SEND_SKIP
import com.readmates.shared.db.dbString
import com.readmates.shared.db.utcOffsetDateTime
import com.readmates.shared.security.CurrentMember
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Component
import java.sql.ResultSet
import java.time.LocalDate
import java.util.UUID

internal object SessionClosingStatusSql {
    val CLOSING_BASE =
        """
        select
          sessions.id,
          sessions.number,
          sessions.book_title,
          sessions.session_date,
          sessions.state,
          sessions.visibility,
          sessions.access_scope,
          public_session_publications.public_summary,
          public_session_publications.is_public,
          public_session_publications.site_visibility,
          public_session_publications.published_at,
          (
            select source_text
            from session_feedback_documents
            where session_feedback_documents.club_id = sessions.club_id
              and session_feedback_documents.session_id = sessions.id
            order by version desc, created_at desc
            limit 1
          ) as feedback_source,
          (
            select count(*)
            from highlights
            where highlights.club_id = sessions.club_id
              and highlights.session_id = sessions.id
          ) as highlight_count,
          (
            select count(*)
            from one_line_reviews
            where one_line_reviews.club_id = sessions.club_id
              and one_line_reviews.session_id = sessions.id
          ) as one_liner_count
        from sessions
        left join public_session_publications
          on public_session_publications.club_id = sessions.club_id
         and public_session_publications.session_id = sessions.id
        where sessions.id = ?
          and sessions.club_id = ?
        """.trimIndent()

    val LATEST_NOTIFICATION_EVENT =
        """
        select e.event_type, e.created_at, $CLOSING_DELIVERY_STATUS as status,
          m.expected_email_count, m.expected_in_app_count,
          (select count(*) from notification_deliveries d force index (notification_deliveries_event_club_idx)
            where d.event_id = e.id and d.club_id = e.club_id and $CLOSING_REPLAY_SKIP) as replay_skipped,
          (select count(*) from notification_deliveries d force index (notification_deliveries_event_club_idx)
            where d.event_id = e.id and d.club_id = e.club_id and $CLOSING_SEND_SKIP) as send_skipped,
          (select count(*) from notification_deliveries d force index (notification_deliveries_event_club_idx)
            where d.event_id = e.id and d.club_id = e.club_id and d.channel = 'EMAIL'
              and d.status = 'DEAD' and d.last_error = 'MAIL_AMBIGUOUS') as unknown_emails,
          (select count(*) from notification_event_outbox earlier
            join notification_deliveries prior on prior.event_id = earlier.id and prior.club_id = earlier.club_id
            where earlier.club_id = e.club_id and earlier.aggregate_id = e.aggregate_id and earlier.id <> e.id
              and earlier.event_type in $CLOSING_EVENT_TYPES and prior.channel = 'EMAIL'
              and prior.status in ('FAILED', 'DEAD')) as previous_failed_emails,
          (select count(*) from notification_deliveries d force index (notification_deliveries_event_club_idx)
            where d.event_id = e.id and d.club_id = e.club_id and d.status = 'SENT' and d.channel = 'EMAIL') as email_sent,
          (select count(*) from notification_deliveries d force index (notification_deliveries_event_club_idx)
            where d.event_id = e.id and d.club_id = e.club_id and d.status = 'SENT' and d.channel = 'IN_APP') as in_app_sent
        from notification_event_outbox e
        left join notification_manual_dispatches m on m.event_id = e.id and m.club_id = e.club_id
        where e.club_id = ?
          and e.aggregate_id = ?
          and e.event_type in $CLOSING_EVENT_TYPES
        order by e.created_at desc, e.id desc
        limit 1
        """.trimIndent()
}

@Component
class JdbcSessionClosingStatusAdapter(
    private val jdbcTemplate: JdbcTemplate,
) : LoadSessionClosingStatusPort {
    override fun loadHostSessionClosingSnapshot(
        host: CurrentMember,
        sessionId: UUID,
    ): SessionClosingSnapshot? {
        val base =
            jdbcTemplate
                .query(
                    SessionClosingStatusSql.CLOSING_BASE,
                    { rs, _ -> rs.toClosingBase(host.clubSlug) },
                    sessionId.dbString(),
                    host.clubId.dbString(),
                ).firstOrNull()
                ?: return null

        return base.copy(latestNotificationEvent = latestNotificationEvent(sessionId, host.clubId))
    }

    private fun latestNotificationEvent(
        sessionId: UUID,
        clubId: UUID,
    ): NotificationClosingEvent? =
        jdbcTemplate
            .query(
                SessionClosingStatusSql.LATEST_NOTIFICATION_EVENT,
                { rs, _ ->
                    NotificationClosingEvent(
                        eventType = rs.getString("event_type"),
                        status = rs.getString("status").toNotificationClosingStatus(),
                        createdAt = rs.utcOffsetDateTime("created_at"),
                        emailSent = rs.getInt("email_sent"),
                        replaySkipped = rs.getInt("replay_skipped"),
                        sendSkipped = rs.getInt("send_skipped"),
                        unknownEmails = rs.getInt("unknown_emails"),
                        previousFailedEmails = rs.getInt("previous_failed_emails"),
                        deliveryIssue = rs.getString("status").takeIf { it == "NO_DELIVERY" || it == "SOURCE_UNAVAILABLE" },
                        inAppSent = rs.getInt("in_app_sent"),
                        expectedEmail = rs.getObject("expected_email_count", Int::class.javaObjectType),
                        expectedInApp = rs.getObject("expected_in_app_count", Int::class.javaObjectType),
                    )
                },
                clubId.dbString(),
                sessionId.dbString(),
            ).firstOrNull()
}

private fun ResultSet.toClosingBase(clubSlug: String): SessionClosingSnapshot {
    val sessionId = UUID.fromString(getString("id"))
    val state = getString("state")
    val exposure =
        SessionExposure(
            SessionAccessScope.valueOf(getString("access_scope")),
            getString("site_visibility")?.let(PublicSiteVisibility::valueOf) ?: PublicSiteVisibility.HIDDEN,
        )
    val visibility = SessionRecordVisibility.valueOf(exposure.toCompatibility(state).sessionVisibility)
    val publicSummary = getString("public_summary")
    val publicReady = state == "PUBLISHED" && exposure.siteVisibility == PublicSiteVisibility.PUBLIC_RECORD

    val source = getString("feedback_source")
    return SessionClosingSnapshot(
        sessionId = sessionId,
        sessionNumber = getInt("number"),
        bookTitle = getString("book_title"),
        meetingDate = getObject("session_date", LocalDate::class.java),
        state = state,
        recordVisibility = visibility,
        summaryPublished = !publicSummary.isNullOrBlank(),
        highlightCount = getInt("highlight_count"),
        oneLinerCount = getInt("one_liner_count"),
        feedbackDocumentState =
            when {
                source == null -> FeedbackDocumentClosingState.MISSING
                FeedbackDocumentParser().isReadable(source) -> FeedbackDocumentClosingState.AVAILABLE
                else -> FeedbackDocumentClosingState.INVALID
            },
        latestNotificationEvent = null,
        publicVisible = publicReady,
        publicRecordHref = if (publicReady) "/clubs/$clubSlug/sessions/$sessionId" else null,
        memberReflectionHref = "/clubs/$clubSlug/app/sessions/$sessionId",
    )
}

private fun String.toNotificationClosingStatus(): NotificationClosingStatus =
    when (this) {
        "SENT" -> NotificationClosingStatus.PUBLISHED
        "FAILED" -> NotificationClosingStatus.FAILED
        "DEAD" -> NotificationClosingStatus.DEAD
        else -> NotificationClosingStatus.PENDING
    }
