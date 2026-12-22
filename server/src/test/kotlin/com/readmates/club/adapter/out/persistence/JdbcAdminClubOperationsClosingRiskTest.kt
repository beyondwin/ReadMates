package com.readmates.club.adapter.out.persistence

import com.readmates.support.READABLE_CLOSING_FEEDBACK
import com.readmates.support.ReadmatesMySqlIntegrationTestSupport
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Tag
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.test.context.jdbc.Sql
import java.time.Clock
import java.time.LocalDate
import java.util.UUID

private const val CLOSING_RISK_CLUB_ID = "00000000-0000-0000-0000-0000000ce001"
private const val CLOSING_RISK_USER_ID = "00000000-0000-0000-0000-0000000ce002"
private const val CLOSING_RISK_MEMBERSHIP_ID = "00000000-0000-0000-0000-0000000ce003"
private const val BLOCKED_SESSION_ID = "00000000-0000-0000-0000-0000000ce101"
private const val IN_PROGRESS_SESSION_ID = "00000000-0000-0000-0000-0000000ce102"
private const val READY_SESSION_ID = "00000000-0000-0000-0000-0000000ce103"
private const val PUBLISHED_SESSION_ID = "00000000-0000-0000-0000-0000000ce104"

private const val CLOSING_RISK_CLEANUP_SQL = """
    delete from notification_deliveries where club_id = '$CLOSING_RISK_CLUB_ID';
    delete from notification_event_outbox where club_id = '$CLOSING_RISK_CLUB_ID';
    delete from session_feedback_documents where club_id = '$CLOSING_RISK_CLUB_ID';
    delete from one_line_reviews where club_id = '$CLOSING_RISK_CLUB_ID';
    delete from highlights where club_id = '$CLOSING_RISK_CLUB_ID';
    delete from public_session_publications where club_id = '$CLOSING_RISK_CLUB_ID';
    delete from sessions where club_id = '$CLOSING_RISK_CLUB_ID';
    delete from memberships where id = '$CLOSING_RISK_MEMBERSHIP_ID';
    delete from users where id = '$CLOSING_RISK_USER_ID';
    delete from clubs where id = '$CLOSING_RISK_CLUB_ID';
"""

@SpringBootTest(properties = ["spring.flyway.locations=classpath:db/mysql/migration,classpath:db/mysql/dev"])
@Sql(statements = [CLOSING_RISK_CLEANUP_SQL], executionPhase = Sql.ExecutionPhase.BEFORE_TEST_METHOD)
@Sql(statements = [CLOSING_RISK_CLEANUP_SQL], executionPhase = Sql.ExecutionPhase.AFTER_TEST_METHOD)
@Tag("integration")
class JdbcAdminClubOperationsClosingRiskTest(
    @param:Autowired private val jdbcTemplate: JdbcTemplate,
) : ReadmatesMySqlIntegrationTestSupport() {
    private val adapter by lazy { JdbcAdminClubOperationsAdapter(jdbcTemplate, Clock.systemUTC()) }

    @Test
    fun `projects admin safe closing risks for blocked incomplete and ready sessions`() {
        seedClubWithHost()
        seedBlockedSession()
        seedInProgressSession()
        seedReadySession()
        seedPublishedSession()

        val snapshot = adapter.loadSnapshot(UUID.fromString(CLOSING_RISK_CLUB_ID))

        assertThat(snapshot).isNotNull
        assertThat(snapshot!!.schema).isEqualTo("admin.club_operations_snapshot.v1")
        assertThat(snapshot.closingRisks.incompleteCount).isEqualTo(3)
        assertThat(snapshot.closingRisks.blockedCount).isEqualTo(1)
        assertThat(snapshot.closingRisks.readyCount).isEqualTo(1)
        assertThat(snapshot.closingRisks.items).hasSize(3)

        val blocked = snapshot.closingRisks.items.single { it.sessionId == UUID.fromString(BLOCKED_SESSION_ID) }
        assertThat(blocked.sessionNumber).isEqualTo(10)
        assertThat(blocked.bookTitle).isEqualTo("Blocked Book")
        assertThat(blocked.meetingDate).isEqualTo(LocalDate.parse("2026-06-10"))
        assertThat(blocked.overallState).isEqualTo("BLOCKED")
        assertThat(blocked.primaryBlocker).isEqualTo("FEEDBACK_DOCUMENT_INVALID")
        assertThat(blocked.hostClosingHref)
            .isEqualTo("/clubs/admin-closing-risk/app/host/sessions/$BLOCKED_SESSION_ID/closing")

        val inProgress = snapshot.closingRisks.items.single { it.sessionId == UUID.fromString(IN_PROGRESS_SESSION_ID) }
        assertThat(inProgress.overallState).isEqualTo("IN_PROGRESS")
        assertThat(inProgress.primaryBlocker).isEqualTo("RECORD_PACKAGE_REQUIRED")

        val ready = snapshot.closingRisks.items.single { it.sessionId == UUID.fromString(READY_SESSION_ID) }
        assertThat(ready.overallState).isEqualTo("READY")
        assertThat(ready.primaryBlocker).isEqualTo("MEMBER_NOTIFICATION_REQUIRED")
        assertThat(ready.notificationIssue?.reason).isEqualTo("NOT_REQUESTED")
        assertThat(blocked.notificationIssue).isNull()

        assertThat(snapshot.closingRisks.items.map { it.sessionId })
            .doesNotContain(UUID.fromString(PUBLISHED_SESSION_ID))
        assertThat(snapshot.closingRisks.toString()).doesNotContain("RAW_PRIVATE_FEEDBACK_SENTINEL")
    }

    @Test
    fun `healthy later sessions do not hide an unresolved incident at the scan boundary`() {
        seedClubWithHost()
        seedBlockedSession()
        seedPublishedSession()
        jdbcTemplate.update(
            """
            insert into sessions
              (id, club_id, number, title, book_title, book_author, session_date,
               start_time, end_time, question_deadline_at, location_label, state, visibility)
            with recursive n(i) as (select 1 union all select i + 1 from n where i < 201)
            select uuid(), club_id, i + 100, title, book_title, book_author, session_date,
                   start_time, end_time, question_deadline_at, location_label, state, visibility
            from sessions cross join n where id = ?
            """.trimIndent(),
            PUBLISHED_SESSION_ID,
        )
        seedHealthyHistory()
        val risks = adapter.loadTodayClosingRisks(25).items.filter { it.clubId.toString() == CLOSING_RISK_CLUB_ID }
        assertThat(risks.map { it.sessionId.toString() }).containsExactly(BLOCKED_SESSION_ID)
    }

    @Test
    fun `closing and failed record mail stay independent until the original request is recovered`() {
        seedClubWithHost()
        seedPublishedSession()
        val club = UUID.fromString(CLOSING_RISK_CLUB_ID)
        val previous = UUID.randomUUID()
        jdbcTemplate.update(
            """
            insert into notification_event_outbox
              (id, club_id, event_type, aggregate_type, aggregate_id, payload_json, status, kafka_topic, kafka_key, dedupe_key, created_at)
            select ?, club_id, 'SESSION_RECORD_UPDATED', aggregate_type, aggregate_id, payload_json, status,
              kafka_topic, kafka_key, uuid(), created_at - interval 1 minute
            from notification_event_outbox where club_id = ? and aggregate_id = ?
            """.trimIndent(),
            previous.toString(),
            club.toString(),
            PUBLISHED_SESSION_ID,
        )
        jdbcTemplate.update(
            """
            insert into notification_deliveries (id, event_id, club_id, recipient_membership_id, channel, status, dedupe_key)
            values (uuid(), ?, ?, ?, 'EMAIL', 'DEAD', uuid())
            """.trimIndent(),
            previous.toString(),
            club.toString(),
            CLOSING_RISK_MEMBERSHIP_ID,
        )
        val snapshot = requireNotNull(adapter.loadSnapshot(club))
        assertThat(snapshot.closingRisks.incompleteCount).isZero()
        val failure = snapshot.notificationHealth.recordFailures.single()
        assertThat(failure.eventId).isEqualTo(previous)
        assertThat(failure.eventType).isEqualTo("SESSION_RECORD_UPDATED")
        assertThat(failure.sessionNumber).isEqualTo(13)
        assertThat(failure.failedEmails).isOne()
        jdbcTemplate.update("update notification_deliveries set status = 'SENT' where event_id = ?", previous.toString())
        assertThat(adapter.loadSnapshot(club)?.notificationHealth?.recordFailures).isEmpty()
    }

    @Test
    fun `today and club distinguish scheduled retries from late mail and clear the issue after recovery`() {
        seedClubWithHost()
        seedPublishedSession()
        val club = UUID.fromString(CLOSING_RISK_CLUB_ID)
        val session = UUID.fromString(PUBLISHED_SESSION_ID)

        fun issue() =
            adapter
                .loadTodayClosingRisks(null, setOf(session))
                .items
                .single()
                .notificationIssue

        jdbcTemplate.update(
            """
            insert into notification_deliveries
              (id, event_id, club_id, recipient_membership_id, channel, status, dedupe_key, next_attempt_at)
            select uuid(), id, club_id, ?, 'EMAIL', 'FAILED', uuid(), utc_timestamp(6) + interval 3 minute
            from notification_event_outbox where club_id = ? and aggregate_id = ?
            """.trimIndent(),
            CLOSING_RISK_MEMBERSHIP_ID,
            CLOSING_RISK_CLUB_ID,
            PUBLISHED_SESSION_ID,
        )
        val scheduled = requireNotNull(issue())
        assertThat(scheduled.reason).isEqualTo("RETRY_SCHEDULED")
        assertThat(scheduled.nextAttemptAt).isNotNull()
        assertThat(scheduled.overdueEmails).isZero()
        assertThat(scheduled.oldestOverdueMinutes).isNull()

        fun change(set: String) =
            jdbcTemplate.update(
                "update notification_deliveries set $set where club_id = ? and channel = 'EMAIL'",
                CLOSING_RISK_CLUB_ID,
            )
        change("next_attempt_at = utc_timestamp(6) - interval 4 minute")
        assertThat(issue()?.overdueEmails).isZero()
        change("next_attempt_at = utc_timestamp(6) - interval 5 minute")
        assertThat(issue()?.overdueEmails).isOne()
        change("next_attempt_at = utc_timestamp(6) - interval 8 minute")
        val late = requireNotNull(issue())
        assertThat(late.reason).isEqualTo("EMAIL_OVERDUE")
        assertThat(late.overdueEmails).isOne()
        assertThat(late.oldestOverdueMinutes).isEqualTo(8L)
        assertThat(late.eventId).isEqualTo(scheduled.eventId)
        val clubRisk = requireNotNull(adapter.loadSnapshot(club)).closingRisks.items.single()
        assertThat(clubRisk.notificationIssue).isEqualTo(late)

        change("status = 'PENDING'")
        assertThat(issue()?.overdueEmails).isOne()
        change("status = 'SENDING', locked_at = utc_timestamp(6)")
        assertThat(issue()?.overdueEmails).isZero()
        change("status = 'DEAD', locked_at = null")
        assertThat(issue()?.stoppedEmails).isOne()
        change("last_error = 'MAIL_AMBIGUOUS'")
        assertThat(issue()?.reason).isEqualTo("EMAIL_UNKNOWN")
        assertThat(issue()?.stoppedEmails).isZero()
        assertThat(issue()?.unknownEmails).isOne()
        change("status = 'SKIPPED', skip_reason = 'SEND_SOURCE_UNAVAILABLE'")
        assertThat(issue()?.reason).isEqualTo("SOURCE_UNAVAILABLE")
        change("status = 'SENT', skip_reason = null")
        assertThat(adapter.loadTodayClosingRisks(null, setOf(session)).items).isEmpty()
    }

    @Test
    fun `outbox rejection is not an email failure and no actual delivery remains open`() {
        seedClubWithHost()
        seedPublishedSession()
        val club = UUID.fromString(CLOSING_RISK_CLUB_ID)

        fun issue() =
            adapter
                .loadSnapshot(club)
                ?.closingRisks
                ?.items
                ?.single()
                ?.notificationIssue

        jdbcTemplate.update("update notification_event_outbox set status = 'DEAD' where club_id = ?", club.toString())
        assertThat(issue()?.reason).isEqualTo("RELAY_STOPPED")
        assertThat(issue()?.stoppedEmails).isZero()
        jdbcTemplate.update("update notification_event_outbox set status = 'PUBLISHED' where club_id = ?", club.toString())
        jdbcTemplate.update("update notification_deliveries set status = 'SKIPPED' where club_id = ?", club.toString())
        assertThat(issue()?.reason).isEqualTo("NO_DELIVERY")
        jdbcTemplate.update("delete from notification_deliveries where club_id = ?", club.toString())
        assertThat(issue()?.reason).isEqualTo("CHECK_DELIVERY")
    }

    private fun seedHealthyHistory() {
        jdbcTemplate.update(
            """
            insert into public_session_publications (id, club_id, session_id, public_summary, visibility, is_public, published_at)
            select uuid(), club_id, id, 'summary', 'PUBLIC', true, utc_timestamp(6)
            from sessions where club_id = ? and number > 100
            """.trimIndent(),
            CLOSING_RISK_CLUB_ID,
        )
        jdbcTemplate.update(
            """
            insert into session_feedback_documents (id, club_id, session_id, version, source_text, file_name, content_type, file_size)
            select uuid(), club_id, id, 1, ?, 'feedback.md', 'text/markdown', 100
            from sessions where club_id = ? and number > 100
            """.trimIndent(),
            READABLE_CLOSING_FEEDBACK,
            CLOSING_RISK_CLUB_ID,
        )
        jdbcTemplate.update(
            """
            insert into notification_event_outbox
              (id, club_id, event_type, aggregate_type, aggregate_id, payload_json, status, kafka_key, dedupe_key)
            select uuid(), club_id, 'SESSION_RECORD_UPDATED', 'SESSION', id, json_object(), 'PUBLISHED', id, id
            from sessions where club_id = ? and number > 100
            """.trimIndent(),
            CLOSING_RISK_CLUB_ID,
        )
        jdbcTemplate.update(
            """
            insert into notification_deliveries (id, event_id, club_id, recipient_membership_id, channel, status, dedupe_key)
            select uuid(), id, club_id, ?, 'IN_APP', 'SENT', id
            from notification_event_outbox where club_id = ? and event_type = 'SESSION_RECORD_UPDATED'
            """.trimIndent(),
            CLOSING_RISK_MEMBERSHIP_ID,
            CLOSING_RISK_CLUB_ID,
        )
    }

    private fun seedClubWithHost() {
        jdbcTemplate.update(
            "insert into clubs (id, slug, name, tagline, about, status, public_visibility) " +
                "values (?, 'admin-closing-risk', 'Admin Closing Risk', '', '', 'ACTIVE', 'PRIVATE')",
            CLOSING_RISK_CLUB_ID,
        )
        jdbcTemplate.update(
            "insert into users (id, google_subject_id, email, name, short_name, auth_provider) " +
                "values (?, 'admin-closing-risk-user', 'admin-closing-risk@example.com', " +
                "'Admin Closing', 'AC', 'GOOGLE')",
            CLOSING_RISK_USER_ID,
        )
        jdbcTemplate.update(
            "insert into memberships (id, club_id, user_id, role, status, joined_at, short_name, avatar_key) " +
                "values (?, ?, ?, 'HOST', 'ACTIVE', utc_timestamp(6), 'AC', 'globe-notebook')",
            CLOSING_RISK_MEMBERSHIP_ID,
            CLOSING_RISK_CLUB_ID,
            CLOSING_RISK_USER_ID,
        )
    }

    private fun seedBlockedSession() {
        insertSession(SessionSeed(BLOCKED_SESSION_ID, 10, "Blocked Book", "2026-06-10", "CLOSED", "MEMBER"))
        insertPublication("00000000-0000-0000-0000-0000000ce201", BLOCKED_SESSION_ID, false, "MEMBER")
        insertFeedbackDocument(
            "00000000-0000-0000-0000-0000000ce301",
            BLOCKED_SESSION_ID,
            "RAW_PRIVATE_FEEDBACK_SENTINEL without the required template marker",
        )
    }

    private fun seedInProgressSession() {
        insertSession(SessionSeed(IN_PROGRESS_SESSION_ID, 11, "Missing Records Book", "2026-06-11", "CLOSED", "MEMBER"))
    }

    private fun seedReadySession() {
        insertSession(SessionSeed(READY_SESSION_ID, 12, "Ready Book", "2026-06-12", "CLOSED", "MEMBER"))
        insertPublication("00000000-0000-0000-0000-0000000ce202", READY_SESSION_ID, false, "MEMBER")
        insertFeedbackDocument(
            "00000000-0000-0000-0000-0000000ce302",
            READY_SESSION_ID,
            READABLE_CLOSING_FEEDBACK,
        )
    }

    private fun seedPublishedSession() {
        insertSession(SessionSeed(PUBLISHED_SESSION_ID, 13, "Published Book", "2026-06-13", "PUBLISHED", "PUBLIC"))
        insertPublication("00000000-0000-0000-0000-0000000ce203", PUBLISHED_SESSION_ID, true, "PUBLIC")
        insertFeedbackDocument(
            "00000000-0000-0000-0000-0000000ce303",
            PUBLISHED_SESSION_ID,
            READABLE_CLOSING_FEEDBACK,
        )
        insertNotificationEvent(PUBLISHED_SESSION_ID)
    }

    private fun insertSession(seed: SessionSeed) {
        jdbcTemplate.update(
            """
            insert into sessions (
              id, club_id, number, title, book_title, book_author, session_date,
              start_time, end_time, question_deadline_at, location_label, state, visibility
            )
            values (?, ?, ?, ?, ?, 'Author', ?, '19:30:00', '21:30:00', ?,
              'Online', ?, ?)
            """.trimIndent(),
            seed.id,
            CLOSING_RISK_CLUB_ID,
            seed.number,
            "${seed.number} session",
            seed.bookTitle,
            seed.sessionDate,
            "${seed.sessionDate} 12:00:00",
            seed.state,
            seed.visibility,
        )
    }

    private fun insertPublication(
        id: String,
        sessionId: String,
        isPublic: Boolean,
        visibility: String,
    ) {
        jdbcTemplate.update(
            """
            insert into public_session_publications (
              id, club_id, session_id, public_summary, visibility, is_public, published_at
            )
            values (?, ?, ?, 'Safe public summary.', ?, ?, if(?, current_timestamp(6), null))
            """.trimIndent(),
            id,
            CLOSING_RISK_CLUB_ID,
            sessionId,
            visibility,
            isPublic,
            isPublic,
        )
    }

    private fun insertFeedbackDocument(
        id: String,
        sessionId: String,
        sourceText: String,
    ) {
        jdbcTemplate.update(
            """
            insert into session_feedback_documents (
              id, club_id, session_id, version, source_text, file_name, content_type, file_size
            )
            values (?, ?, ?, 1, ?, 'feedback.md', 'text/markdown', ?)
            """.trimIndent(),
            id,
            CLOSING_RISK_CLUB_ID,
            sessionId,
            sourceText,
            sourceText.length,
        )
    }

    private fun insertNotificationEvent(sessionId: String) {
        jdbcTemplate.update(
            """
            insert into notification_event_outbox (
              id, club_id, event_type, aggregate_type, aggregate_id, payload_json,
              status, kafka_topic, kafka_key, dedupe_key, published_at, created_at, updated_at
            )
            values (
              '00000000-0000-0000-0000-0000000ce401',
              ?,
              'FEEDBACK_DOCUMENT_PUBLISHED',
              'SESSION',
              ?,
              json_object('sessionId', ?),
              'PUBLISHED',
              'readmates.notification.events.v1',
              ?,
              ?,
              current_timestamp(6),
              current_timestamp(6),
              current_timestamp(6)
            )
            """.trimIndent(),
            CLOSING_RISK_CLUB_ID,
            sessionId,
            sessionId,
            sessionId,
            "closing-risk-notification-$sessionId",
        )
        jdbcTemplate.update(
            """
            insert into notification_deliveries
              (id, event_id, club_id, recipient_membership_id, channel, status, dedupe_key)
            values (uuid(), '00000000-0000-0000-0000-0000000ce401', ?, ?, 'IN_APP', 'SENT', uuid())
            """.trimIndent(),
            CLOSING_RISK_CLUB_ID,
            CLOSING_RISK_MEMBERSHIP_ID,
        )
    }
}

private data class SessionSeed(
    val id: String,
    val number: Int,
    val bookTitle: String,
    val sessionDate: String,
    val state: String,
    val visibility: String,
)
