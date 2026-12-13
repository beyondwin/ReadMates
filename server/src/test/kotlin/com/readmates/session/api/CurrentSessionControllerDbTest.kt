package com.readmates.session.api

import com.readmates.support.ReadmatesMySqlIntegrationTestSupport
import org.hamcrest.Matchers.greaterThan
import org.hamcrest.Matchers.hasItem
import org.hamcrest.Matchers.not
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Tag
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.MediaType
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user
import org.springframework.test.context.jdbc.Sql
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import java.util.UUID

@SpringBootTest(
    properties = [
        "spring.flyway.locations=classpath:db/mysql/migration,classpath:db/mysql/dev",
    ],
)
@AutoConfigureMockMvc
@Tag("integration")
// These fixtures reuse episode 7. Restore the shared development records for other test classes.
@Sql(
    scripts = ["classpath:db/mysql/dev/R__readmates_dev_seed.sql"],
    executionPhase = Sql.ExecutionPhase.AFTER_TEST_CLASS,
)
class CurrentSessionControllerDbTest(
    @param:Autowired private val mockMvc: MockMvc,
    @param:Autowired private val jdbcTemplate: JdbcTemplate,
) : ReadmatesMySqlIntegrationTestSupport() {
    @Test
    fun `returns empty current session when only seeded sessions exist`() {
        mockMvc
            .get("/api/sessions/current") {
                with(user("member5@example.com"))
            }.andExpect {
                status { isOk() }
                jsonPath("$.currentSession") { value(null) }
            }
    }

    @Test
    @Sql(
        statements = [CLEANUP_GENERATED_SESSIONS_SQL],
        executionPhase = Sql.ExecutionPhase.BEFORE_TEST_METHOD,
    )
    @Sql(
        statements = [CLEANUP_GENERATED_SESSIONS_SQL],
        executionPhase = Sql.ExecutionPhase.AFTER_TEST_METHOD,
    )
    fun `new current session reviews default to public without rewriting legacy visibility`() {
        val memberId = membershipIdFor("member5@example.com")
        insertReviewVisibilitySession(CURRENT_REVIEW_SESSION_ID, 78, "OPEN")
        insertReviewVisibilitySession(LEGACY_REVIEW_SESSION_ID, 77, "CLOSED")
        insertReviewParticipant(CURRENT_REVIEW_SESSION_ID, memberId)
        insertReviewParticipant(LEGACY_REVIEW_SESSION_ID, memberId)
        jdbcTemplate.update(
            """
            insert into one_line_reviews (id, club_id, session_id, membership_id, text, visibility)
            values (?, ?, ?, ?, '기존 세션 한줄평', 'SESSION')
            """.trimIndent(),
            LEGACY_ONE_LINE_REVIEW_ID,
            READING_SAI_CLUB_ID,
            LEGACY_REVIEW_SESSION_ID,
            memberId,
        )
        jdbcTemplate.update(
            """
            insert into long_reviews (id, club_id, session_id, membership_id, body, visibility)
            values (?, ?, ?, ?, '기존 비공개 서평', 'PRIVATE')
            """.trimIndent(),
            LEGACY_LONG_REVIEW_ID,
            READING_SAI_CLUB_ID,
            LEGACY_REVIEW_SESSION_ID,
            memberId,
        )

        mockMvc
            .post("/api/sessions/current/one-line-reviews") {
                with(user("member5@example.com"))
                with(csrf())
                contentType = MediaType.APPLICATION_JSON
                content = """{"text":"새 한줄평"}"""
            }.andExpect { status { isOk() } }
        mockMvc
            .post("/api/sessions/current/reviews") {
                with(user("member5@example.com"))
                with(csrf())
                contentType = MediaType.APPLICATION_JSON
                content = """{"body":"새 서평"}"""
            }.andExpect { status { isOk() } }

        assertEquals("PUBLIC", reviewVisibility("one_line_reviews", CURRENT_REVIEW_SESSION_ID, memberId))
        assertEquals("PUBLIC", reviewVisibility("long_reviews", CURRENT_REVIEW_SESSION_ID, memberId))
        assertEquals("SESSION", reviewVisibility("one_line_reviews", LEGACY_REVIEW_SESSION_ID, memberId))
        assertEquals("PRIVATE", reviewVisibility("long_reviews", LEGACY_REVIEW_SESSION_ID, memberId))
    }

    @Test
    @Sql(statements = [CLEANUP_GENERATED_SESSIONS_SQL], executionPhase = Sql.ExecutionPhase.BEFORE_TEST_METHOD)
    @Sql(statements = [CLEANUP_GENERATED_SESSIONS_SQL], executionPhase = Sql.ExecutionPhase.AFTER_TEST_METHOD)
    fun `review board checks both participants and returns all shared lines with server computed authorship`() {
        val id = CURRENT_REVIEW_SESSION_ID
        insertReviewVisibilitySession(id, 78, "OPEN")
        val reader = membershipIdFor("member5@example.com")
        val host = membershipIdFor("host@example.com")
        val peer = membershipIdFor("member1@example.com")
        listOf(host to "SESSION", peer to "PRIVATE", reader to "PUBLIC").forEach { (author, scope) ->
            insertReviewParticipant(id, author)
            jdbcTemplate.update(
                "insert into one_line_reviews (id, club_id, session_id, membership_id, text, visibility) values (uuid(), ?, ?, ?, ?, ?)",
                READING_SAI_CLUB_ID,
                id,
                author,
                scope,
                scope,
            )
        }

        fun load(
            sessionId: String = id,
            email: String = "member5@example.com",
        ) = mockMvc.get("/api/sessions/current/one-line-reviews?sessionId=$sessionId") { with(user(email)) }

        load().andExpect {
            status { isOk() }
            jsonPath("$.length()") { value(2) }
            jsonPath("$[0].mine") { value(true) }
            jsonPath("$[0].text") { value("PUBLIC") }
            jsonPath("$[1].mine") { value(false) }
            jsonPath("$[1].text") { value("SESSION") }
            jsonPath("$[1].authorName") { isNotEmpty() }
            jsonPath("$[1].avatarKey") { isNotEmpty() }
            jsonPath("$[1].membershipId") { doesNotExist() }
        }
        load(LEGACY_REVIEW_SESSION_ID).andExpect { status { isForbidden() } }
        mockMvc
            .post("/api/sessions/current/one-line-reviews") {
                with(user("member5@example.com"))
                with(csrf())
                contentType = MediaType.APPLICATION_JSON
                content = """{"sessionId":"$LEGACY_REVIEW_SESSION_ID","text":"이전 모임에서 시작한 글"}"""
            }.andExpect { status { isConflict() } }
        load().andExpect { jsonPath("$[0].text") { value("PUBLIC") } }
        jdbcTemplate.update(
            "update session_participants set participation_status = 'REMOVED' where session_id = ? and membership_id = ?",
            id,
            reader,
        )
        load().andExpect { status { isForbidden() } }
        load(email = "host@example.com").andExpect {
            status { isOk() }
            jsonPath("$.length()") { value(1) }
            jsonPath("$[0].mine") { value(true) }
        }
        jdbcTemplate.update("update one_line_reviews set visibility = 'PRIVATE' where session_id = ?", id)
        load(email = "host@example.com").andExpect { jsonPath("$.length()") { value(0) } }
        jdbcTemplate.update("update sessions set state = 'CLOSED' where id = ?", id)
        load(email = "host@example.com").andExpect { status { isForbidden() } }
    }

    private fun membershipIdFor(email: String): String =
        requireNotNull(
            jdbcTemplate.queryForObject(
                """
                select memberships.id
                from memberships
                join users on users.id = memberships.user_id
                where users.email = ?
                  and memberships.club_id = ?
                """.trimIndent(),
                String::class.java,
                email,
                READING_SAI_CLUB_ID,
            ),
        )

    private fun insertReviewVisibilitySession(
        sessionId: String,
        number: Int,
        state: String,
    ) {
        jdbcTemplate.update(
            """
            insert into sessions (
              id, club_id, number, title, book_title, book_author, session_date,
              start_time, end_time, location_label, question_deadline_at, state
            )
            values (?, ?, ?, ?, ?, '테스트 저자', '2026-08-20',
                    '20:00:00', '22:00:00', '온라인', '2026-08-19 18:00:00', ?)
            """.trimIndent(),
            sessionId,
            READING_SAI_CLUB_ID,
            number,
            "$number 회차 리뷰 공개 기본값",
            "$number 회차 리뷰 책",
            state,
        )
    }

    private fun insertReviewParticipant(
        sessionId: String,
        membershipId: String,
    ) {
        jdbcTemplate.update(
            """
            insert into session_participants (
              id, club_id, session_id, membership_id, rsvp_status, attendance_status, participation_status
            )
            values (uuid(), ?, ?, ?, 'GOING', 'UNKNOWN', 'ACTIVE')
            """.trimIndent(),
            READING_SAI_CLUB_ID,
            sessionId,
            membershipId,
        )
    }

    private fun reviewVisibility(
        table: String,
        sessionId: String,
        membershipId: String,
    ): String =
        requireNotNull(
            jdbcTemplate.queryForObject(
                "select visibility from $table where session_id = ? and membership_id = ?",
                String::class.java,
                sessionId,
                membershipId,
            ),
        )

    @Test
    @Sql(
        statements = [
            CLEANUP_GENERATED_SESSIONS_SQL,
        ],
        executionPhase = Sql.ExecutionPhase.BEFORE_TEST_METHOD,
    )
    @Sql(
        statements = [
            CLEANUP_GENERATED_SESSIONS_SQL,
        ],
        executionPhase = Sql.ExecutionPhase.AFTER_TEST_METHOD,
    )
    fun `draft upcoming sessions do not appear as current session`() {
        insertDraftSession(number = 77, visibility = "MEMBER")

        mockMvc
            .get("/api/sessions/current") {
                with(user("member1@example.com"))
            }.andExpect {
                status { isOk() }
                jsonPath("$.currentSession") { value(null) }
            }
    }

    @Test
    @Sql(
        statements = [
            CLEANUP_GENERATED_SESSIONS_SQL,
            SEED_CURRENT_SESSION_AVATAR_KEYS_SQL,
            """
            insert into sessions (
              id, club_id, number, title, book_title, book_author, book_translator, book_link,
              session_date, start_time, end_time, location_label, question_deadline_at, state
            )
            values (
              '00000000-0000-0000-0000-000000000777',
              '00000000-0000-0000-0000-000000000001',
              7, '7회차 · 테스트 책', '테스트 책', '테스트 저자', null, null,
              '2026-05-20', '20:00', '22:00', '온라인',
              '2026-05-19 14:59:00.000000', 'OPEN'
            )
            on duplicate key update state = values(state);
            """,
            """
            insert into session_participants (id, club_id, session_id, membership_id, rsvp_status, attendance_status)
            select uuid(), memberships.club_id, '00000000-0000-0000-0000-000000000777', memberships.id, 'GOING', 'UNKNOWN'
            from memberships
            where memberships.club_id = '00000000-0000-0000-0000-000000000001'
            on duplicate key update rsvp_status = values(rsvp_status);
            """,
            """
            insert into questions (id, club_id, session_id, membership_id, priority, text, draft_thought)
            select '00000000-0000-0000-0000-000000009001', memberships.club_id, '00000000-0000-0000-0000-000000000777', memberships.id,
                   1, '현재 세션 hydrate 질문', 'hydrate 초안'
            from memberships join users on users.id = memberships.user_id
            where users.email = 'member5@example.com'
            on duplicate key update text = values(text), draft_thought = values(draft_thought);
            """,
            """
            insert into reading_checkins (id, club_id, session_id, membership_id, reading_progress)
            select '00000000-0000-0000-0000-000000009002', memberships.club_id, '00000000-0000-0000-0000-000000000777', memberships.id,
                   72
            from memberships join users on users.id = memberships.user_id
            where users.email = 'member5@example.com'
            on duplicate key update reading_progress = values(reading_progress);
            """,
            """
            insert into one_line_reviews (id, club_id, session_id, membership_id, text, visibility)
            select '00000000-0000-0000-0000-000000009003', memberships.club_id, '00000000-0000-0000-0000-000000000777', memberships.id,
                   '현재 세션 hydrate 한줄평', 'PRIVATE'
            from memberships join users on users.id = memberships.user_id
            where users.email = 'member5@example.com'
            on duplicate key update text = values(text), visibility = values(visibility);
            """,
            """
            insert into long_reviews (id, club_id, session_id, membership_id, body, visibility)
            select '00000000-0000-0000-0000-000000009004', memberships.club_id, '00000000-0000-0000-0000-000000000777', memberships.id,
                   '현재 세션 hydrate 서평', 'PRIVATE'
            from memberships join users on users.id = memberships.user_id
            where users.email = 'member5@example.com'
            on duplicate key update body = values(body), visibility = values(visibility);
            """,
        ],
        executionPhase = Sql.ExecutionPhase.BEFORE_TEST_METHOD,
    )
    @Sql(
        statements = [
            CLEANUP_GENERATED_SESSIONS_SQL,
            RESET_CURRENT_SESSION_AVATAR_KEYS_SQL,
        ],
        executionPhase = Sql.ExecutionPhase.AFTER_TEST_METHOD,
    )
    @Suppress("LongMethod")
    fun `current session returns my saved notes and shared board`() {
        mockMvc
            .get("/api/sessions/current") {
                with(user("member5@example.com"))
            }.andExpect {
                status { isOk() }
                jsonPath("$.currentSession.sessionId") { value("00000000-0000-0000-0000-000000000777") }
                jsonPath("$.currentSession.sessionNumber") { value(7) }
                jsonPath("$.currentSession.title") { value("7회차 · 테스트 책") }
                jsonPath("$.currentSession.bookTitle") { value("테스트 책") }
                jsonPath("$.currentSession.bookAuthor") { value("테스트 저자") }
                jsonPath("$.currentSession.bookLink") { value(null) }
                jsonPath("$.currentSession.bookImageUrl") { value(null) }
                jsonPath("$.currentSession.date") { value("2026-05-20") }
                jsonPath("$.currentSession.startTime") { value("20:00") }
                jsonPath("$.currentSession.endTime") { value("22:00") }
                jsonPath("$.currentSession.locationLabel") { value("온라인") }
                jsonPath("$.currentSession.meetingUrl") { value(null) }
                jsonPath("$.currentSession.meetingPasscode") { value(null) }
                jsonPath("$.currentSession.questionDeadlineAt") { value("2026-05-19T14:59Z") }
                jsonPath("$.currentSession.myRsvpStatus") { value("GOING") }
                jsonPath("$.currentSession.myCheckin.readingProgress") { value(72) }
                jsonPath(removedJsonPath("$.currentSession.my", "Checkin.", "note")) { doesNotExist() }
                jsonPath("$.currentSession.myQuestions[0].priority") { value(1) }
                jsonPath("$.currentSession.myQuestions[0].text") { value("현재 세션 hydrate 질문") }
                jsonPath("$.currentSession.myQuestions[0].draftThought") { value("hydrate 초안") }
                jsonPath("$.currentSession.myQuestions[0].authorName") { value("김멤버") }
                jsonPath("$.currentSession.myQuestions[0].authorShortName") { value("김멤버") }
                jsonPath("$.currentSession.myQuestions[0].avatarKey") { value("toast-brown-book") }
                jsonPath("$.currentSession.myQuestions[0].profileImageUrl") { doesNotExist() }
                jsonPath("$.currentSession.myOneLineReview.text") { value("현재 세션 hydrate 한줄평") }
                jsonPath("$.currentSession.myOneLineReview.avatarKey") { value("toast-brown-book") }
                jsonPath("$.currentSession.myOneLineReview.profileImageUrl") { doesNotExist() }
                jsonPath("$.currentSession.myLongReview.body") { value("현재 세션 hydrate 서평") }
                jsonPath("$.currentSession.myLongReview.avatarKey") { value("toast-brown-book") }
                jsonPath("$.currentSession.myLongReview.profileImageUrl") { doesNotExist() }
                jsonPath("$.currentSession.board.questions[0].authorName") { value("김멤버") }
                jsonPath("$.currentSession.board.questions[0].authorShortName") { value("김멤버") }
                jsonPath("$.currentSession.board.questions[0].priority") { value(1) }
                jsonPath("$.currentSession.board.questions[0].text") { value("현재 세션 hydrate 질문") }
                jsonPath("$.currentSession.board.questions[0].draftThought") { value("hydrate 초안") }
                jsonPath(removedJsonPath("$.currentSession.board.", "checkins")) { doesNotExist() }
                jsonPath("$.currentSession.board.oneLineReviews") { doesNotExist() }
                jsonPath("$.currentSession.board.highlights") { doesNotExist() }
                jsonPath("$.currentSession.board.longReviews.length()") { value(greaterThan(0)) }
                jsonPath("$.currentSession.board.longReviews[?(@.body == '현재 세션 hydrate 서평')].authorName") {
                    value(hasItem("김멤버"))
                }
                jsonPath("$.currentSession.board.longReviews[?(@.body == '현재 세션 hydrate 서평')].authorShortName") {
                    value(hasItem("김멤버"))
                }
                jsonPath("$.currentSession.board.longReviews[?(@.body == '현재 세션 hydrate 서평')].body") {
                    value(hasItem("현재 세션 hydrate 서평"))
                }
                jsonPath("$.currentSession.board.longReviews[?(@.body == '현재 세션 hydrate 서평')].avatarKey") {
                    value(hasItem("toast-brown-book"))
                }
                jsonPath("$.currentSession.board.longReviews[*].profileImageUrl") { doesNotExist() }
                jsonPath("$.currentSession.attendees[0].membershipId") { exists() }
                jsonPath("$.currentSession.attendees[0].displayName") { value("김호스트") }
                jsonPath("$.currentSession.attendees[0].accountName") { value("김호스트키") }
                jsonPath("$.currentSession.attendees[0].avatarKey") { value("mushroom-green-book") }
                jsonPath("$.currentSession.attendees[0].profileImageUrl") { doesNotExist() }
                jsonPath("$.currentSession.attendees[0].shortName") { doesNotExist() }
                jsonPath("$.currentSession.attendees[0].role") { value("HOST") }
                jsonPath("$.currentSession.attendees[0].rsvpStatus") { value("GOING") }
                jsonPath("$.currentSession.attendees[0].attendanceStatus") { value("UNKNOWN") }
            }
    }

    @Test
    @Sql(
        statements = [
            CLEANUP_GENERATED_SESSIONS_SQL,
            """
            insert into sessions (
              id, club_id, number, title, book_title, book_author, book_translator, book_link,
              session_date, start_time, end_time, location_label, question_deadline_at, state
            )
            values (
              '00000000-0000-0000-0000-000000000778',
              '00000000-0000-0000-0000-000000000001',
              8, '8회차 · 제외 테스트 책', '제외 테스트 책', '제외 테스트 저자', null, null,
              '2026-06-17', '20:00', '22:00', '온라인',
              '2026-06-16 14:59:00.000000', 'OPEN'
            )
            on duplicate key update state = values(state);
            """,
            """
            insert into session_participants (
              id, club_id, session_id, membership_id, rsvp_status, attendance_status, participation_status
            )
            select uuid(), memberships.club_id, '00000000-0000-0000-0000-000000000778', memberships.id,
                   case when users.email = 'member5@example.com' then 'GOING' else 'NO_RESPONSE' end,
                   'UNKNOWN',
                   case when users.email = 'member5@example.com' then 'REMOVED' else 'ACTIVE' end
            from memberships
            join users on users.id = memberships.user_id
            where users.email in ('host@example.com', 'member1@example.com', 'member5@example.com')
            on duplicate key update
              rsvp_status = values(rsvp_status),
              participation_status = values(participation_status);
            """,
            """
            insert into questions (id, club_id, session_id, membership_id, priority, text, draft_thought)
            select '00000000-0000-0000-0000-000000009011', memberships.club_id, '00000000-0000-0000-0000-000000000778', memberships.id,
                   1, '제외된 참가자의 질문', '제외된 초안'
            from memberships join users on users.id = memberships.user_id
            where users.email = 'member5@example.com'
            on duplicate key update text = values(text), draft_thought = values(draft_thought);
            """,
            """
            insert into reading_checkins (id, club_id, session_id, membership_id, reading_progress)
            select '00000000-0000-0000-0000-000000009012', memberships.club_id, '00000000-0000-0000-0000-000000000778', memberships.id,
                   64
            from memberships join users on users.id = memberships.user_id
            where users.email = 'member5@example.com'
            on duplicate key update reading_progress = values(reading_progress);
            """,
            """
            insert into long_reviews (id, club_id, session_id, membership_id, body, visibility)
            select '00000000-0000-0000-0000-000000009013', memberships.club_id, '00000000-0000-0000-0000-000000000778', memberships.id,
                   '제외된 참가자의 서평', 'PRIVATE'
            from memberships join users on users.id = memberships.user_id
            where users.email = 'member5@example.com'
            on duplicate key update body = values(body), visibility = values(visibility);
            """,
            """
            insert into long_reviews (id, club_id, session_id, membership_id, body, visibility)
            select '00000000-0000-0000-0000-000000009014', memberships.club_id, '00000000-0000-0000-0000-000000000778', memberships.id,
                   '활성 호스트의 서평', 'PRIVATE'
            from memberships join users on users.id = memberships.user_id
            where users.email = 'host@example.com'
            on duplicate key update body = values(body), visibility = values(visibility);
            """,
            """
            insert into long_reviews (id, club_id, session_id, membership_id, body, visibility)
            select '00000000-0000-0000-0000-000000009015', memberships.club_id, '00000000-0000-0000-0000-000000000778', memberships.id,
                   '활성 멤버의 공개 서평', 'PUBLIC'
            from memberships join users on users.id = memberships.user_id
            where users.email = 'member1@example.com'
            on duplicate key update body = values(body), visibility = values(visibility);
            """,
        ],
        executionPhase = Sql.ExecutionPhase.BEFORE_TEST_METHOD,
    )
    @Sql(
        statements = [
            CLEANUP_GENERATED_SESSIONS_SQL,
        ],
        executionPhase = Sql.ExecutionPhase.AFTER_TEST_METHOD,
    )
    fun `removed current-session participant cannot see active board long reviews`() {
        mockMvc
            .get("/api/sessions/current") {
                with(user("member5@example.com"))
            }.andExpect {
                status { isOk() }
                jsonPath("$.currentSession.sessionId") { value("00000000-0000-0000-0000-000000000778") }
                jsonPath("$.currentSession.myRsvpStatus") { value("NO_RESPONSE") }
                jsonPath("$.currentSession.myCheckin") { value(null) }
                jsonPath("$.currentSession.myQuestions.length()") { value(0) }
                jsonPath("$.currentSession.board.questions.length()") { value(0) }
                jsonPath(removedJsonPath("$.currentSession.board.", "checkins")) { doesNotExist() }
                jsonPath("$.currentSession.board.longReviews.length()") { value(0) }
                jsonPath("$.currentSession.board.longReviews[*].authorName") { value(not(hasItem("멤버1"))) }
                jsonPath("$.currentSession.board.longReviews[*].body") { value(not(hasItem("활성 호스트의 서평"))) }
                jsonPath("$.currentSession.board.longReviews[*].body") { value(not(hasItem("활성 멤버의 공개 서평"))) }
                jsonPath("$.currentSession.attendees.length()") { value(2) }
                jsonPath("$.currentSession.attendees[0].displayName") { value("김호스트") }
                jsonPath("$.currentSession.attendees[0].accountName") { value("김호스트") }
            }
    }

    @Test
    @Sql(
        statements = [
            CLEANUP_GENERATED_SESSIONS_SQL,
            MARK_MEMBER1_LEFT_SQL,
            """
            insert into sessions (
              id, club_id, number, title, book_title, book_author, book_translator, book_link,
              session_date, start_time, end_time, location_label, question_deadline_at, state
            )
            values (
              '00000000-0000-0000-0000-000000000779',
              '00000000-0000-0000-0000-000000000001',
              9, '9회차 · 탈퇴 익명화 테스트 책', '탈퇴 익명화 테스트 책', '탈퇴 익명화 저자', null, null,
              '2026-07-15', '20:00', '22:00', '온라인',
              '2026-07-14 14:59:00.000000', 'OPEN'
            )
            on duplicate key update state = values(state);
            """,
            """
            insert into session_participants (
              id, club_id, session_id, membership_id, rsvp_status, attendance_status, participation_status
            )
            select uuid(), memberships.club_id, '00000000-0000-0000-0000-000000000779', memberships.id,
                   case when users.email = 'member1@example.com' then 'GOING' else 'NO_RESPONSE' end,
                   'UNKNOWN',
                   'ACTIVE'
            from memberships
            join users on users.id = memberships.user_id
            where users.email in ('host@example.com', 'member1@example.com', 'member5@example.com')
            on duplicate key update
              rsvp_status = values(rsvp_status),
              participation_status = values(participation_status);
            """,
            """
            insert into questions (id, club_id, session_id, membership_id, priority, text, draft_thought)
            select '00000000-0000-0000-0000-000000009021', memberships.club_id, '00000000-0000-0000-0000-000000000779', memberships.id,
                   1, '탈퇴 회원 기존 질문', '탈퇴 회원 기존 초안'
            from memberships join users on users.id = memberships.user_id
            where users.email = 'member1@example.com'
            on duplicate key update text = values(text), draft_thought = values(draft_thought);
            """,
            """
            insert into long_reviews (id, club_id, session_id, membership_id, body, visibility)
            select '00000000-0000-0000-0000-000000009022', memberships.club_id, '00000000-0000-0000-0000-000000000779', memberships.id,
                   '탈퇴 회원 기존 서평', 'PRIVATE'
            from memberships join users on users.id = memberships.user_id
            where users.email = 'member1@example.com'
            on duplicate key update body = values(body), visibility = values(visibility);
            """,
        ],
        executionPhase = Sql.ExecutionPhase.BEFORE_TEST_METHOD,
    )
    @Sql(
        statements = [
            CLEANUP_GENERATED_SESSIONS_SQL,
            RESET_MEMBER1_ACTIVE_SQL,
        ],
        executionPhase = Sql.ExecutionPhase.AFTER_TEST_METHOD,
    )
    fun `current session member board anonymizes left member authored records`() {
        mockMvc
            .get("/api/sessions/current") {
                with(user("member5@example.com"))
            }.andExpect {
                status { isOk() }
                jsonPath("$.currentSession.sessionId") { value("00000000-0000-0000-0000-000000000779") }
                jsonPath("$.currentSession.board.questions[?(@.text == '탈퇴 회원 기존 질문')].authorName") {
                    value(hasItem("탈퇴한 멤버"))
                }
                jsonPath("$.currentSession.board.questions[*].authorName") { value(not(hasItem("멤버1"))) }
                jsonPath("$.currentSession.board.questions[?(@.text == '탈퇴 회원 기존 질문')].authorShortName") {
                    value(hasItem("탈퇴한 멤버"))
                }
                jsonPath("$.currentSession.board.questions[*].authorShortName") { value(not(hasItem("멤버1"))) }
                jsonPath("$.currentSession.board.questions[?(@.text == '탈퇴 회원 기존 질문')].avatarKey") {
                    value(hasItem("cloud-green-book"))
                }
                jsonPath("$.currentSession.board.longReviews[?(@.body == '탈퇴 회원 기존 서평')].authorName") {
                    value(hasItem("탈퇴한 멤버"))
                }
                jsonPath("$.currentSession.board.longReviews[*].authorName") { value(not(hasItem("멤버1"))) }
                jsonPath("$.currentSession.board.longReviews[?(@.body == '탈퇴 회원 기존 서평')].authorShortName") {
                    value(hasItem("탈퇴한 멤버"))
                }
                jsonPath("$.currentSession.board.longReviews[*].authorShortName") { value(not(hasItem("멤버1"))) }
                jsonPath("$.currentSession.board.longReviews[?(@.body == '탈퇴 회원 기존 서평')].avatarKey") {
                    value(hasItem("cloud-green-book"))
                }
                jsonPath("$.currentSession.board.longReviews[*].avatarKey") { value(not(hasItem("lemon-green-book"))) }
                jsonPath("$.currentSession.attendees[*].displayName") { value(hasItem("탈퇴한 멤버")) }
                jsonPath("$.currentSession.attendees[*].displayName") { value(not(hasItem("멤버1"))) }
                jsonPath("$.currentSession.attendees[*].accountName") { value(hasItem("탈퇴한 멤버")) }
                jsonPath("$.currentSession.attendees[*].accountName") { value(not(hasItem("안멤버1"))) }
                jsonPath(
                    "$.currentSession.attendees[?(@.membershipId == '00000000-0000-0000-0000-000000000202')].avatarKey",
                ) {
                    value(hasItem("cloud-green-book"))
                }
                jsonPath("$.currentSession.attendees[*].shortName") { doesNotExist() }
            }
    }

    private fun insertDraftSession(
        number: Int,
        visibility: String,
    ) {
        jdbcTemplate.update(
            """
            insert into sessions (
              id, club_id, number, title, book_title, book_author, book_translator,
              book_link, book_image_url, session_date, start_time, end_time,
              location_label, meeting_url, meeting_passcode, question_deadline_at,
              state, visibility
            )
            values (
              ?, '00000000-0000-0000-0000-000000000001', ?, ?,
              ?, '테스트 저자', null, null, null, '2026-07-15',
              '20:00:00', '22:00:00', '온라인', null, null,
              '2026-07-14 14:59:00.000000', 'DRAFT', ?
            )
            """.trimIndent(),
            UUID.randomUUID().toString(),
            number,
            "${number}회차 · 예정",
            "예정 책 $number",
            visibility,
        )
    }

    companion object {
        private fun removedJsonPath(vararg parts: String) = parts.joinToString(separator = "")

        private const val READING_SAI_CLUB_ID = "00000000-0000-0000-0000-000000000001"
        private const val CURRENT_REVIEW_SESSION_ID = "00000000-0000-0000-0000-000000000780"
        private const val LEGACY_REVIEW_SESSION_ID = "00000000-0000-0000-0000-000000000781"
        private const val LEGACY_ONE_LINE_REVIEW_ID = "00000000-0000-0000-0000-000000009031"
        private const val LEGACY_LONG_REVIEW_ID = "00000000-0000-0000-0000-000000009032"

        private const val MARK_MEMBER1_LEFT_SQL = """
            update memberships
            join users on users.id = memberships.user_id
            set memberships.status = 'LEFT',
                memberships.avatar_key = 'toast-brown-book'
            where users.email = 'member1@example.com'
              and memberships.club_id = '00000000-0000-0000-0000-000000000001';
        """
        private const val SEED_CURRENT_SESSION_AVATAR_KEYS_SQL = """
            update memberships
            join users on users.id = memberships.user_id
            set memberships.avatar_key = case users.email
                  when 'host@example.com' then 'mushroom-green-book'
                  when 'member5@example.com' then 'toast-brown-book'
                end,
                memberships.short_name = case users.email
                  when 'host@example.com' then '김호스트'
                  when 'member5@example.com' then '김멤버'
                end,
                users.name = case users.email
                  when 'host@example.com' then '김호스트키'
                  when 'member5@example.com' then '김멤버키'
                end
            where memberships.club_id = '00000000-0000-0000-0000-000000000001'
              and users.email in ('host@example.com', 'member5@example.com');
        """
        private const val RESET_CURRENT_SESSION_AVATAR_KEYS_SQL = """
            update memberships
            join users on users.id = memberships.user_id
            set memberships.avatar_key = case users.email
                  when 'host@example.com' then 'mushroom-green-book'
                  when 'member5@example.com' then 'apple-green-book'
                end,
                memberships.short_name = case users.email
                  when 'host@example.com' then '김호스트'
                  when 'member5@example.com' then '이멤버5'
                end,
                users.name = case users.email
                  when 'host@example.com' then '김호스트'
                  when 'member5@example.com' then '이멤버5'
                end
            where memberships.club_id = '00000000-0000-0000-0000-000000000001'
              and users.email in ('host@example.com', 'member5@example.com');
        """
        private const val RESET_MEMBER1_ACTIVE_SQL = """
            update memberships
            join users on users.id = memberships.user_id
            set memberships.status = 'ACTIVE',
                memberships.avatar_key = 'lemon-green-book'
            where users.email = 'member1@example.com'
              and memberships.club_id = '00000000-0000-0000-0000-000000000001';
        """

        private const val CLEANUP_GENERATED_SESSIONS_SQL = """
            delete from admin_closing_risk_ledger
            where club_id = '00000000-0000-0000-0000-000000000001'
              and session_id in (
                select id from sessions
                where club_id = '00000000-0000-0000-0000-000000000001'
                  and number >= 7
            );
            delete from feedback_reports
            where session_id in (
              select id from sessions
              where club_id = '00000000-0000-0000-0000-000000000001'
                and number >= 7
            );
            delete from session_feedback_documents
            where session_id in (
              select id from sessions
              where club_id = '00000000-0000-0000-0000-000000000001'
                and number >= 7
            );
            delete from public_session_publications
            where session_id in (
              select id from sessions
              where club_id = '00000000-0000-0000-0000-000000000001'
                and number >= 7
            );
            delete from highlights
            where session_id in (
              select id from sessions
              where club_id = '00000000-0000-0000-0000-000000000001'
                and number >= 7
            );
            delete from long_reviews
            where session_id in (
              select id from sessions
              where club_id = '00000000-0000-0000-0000-000000000001'
                and number >= 7
            );
            delete from one_line_reviews
            where session_id in (
              select id from sessions
              where club_id = '00000000-0000-0000-0000-000000000001'
                and number >= 7
            );
            delete from questions
            where session_id in (
              select id from sessions
              where club_id = '00000000-0000-0000-0000-000000000001'
                and number >= 7
            );
            delete from reading_checkins
            where session_id in (
              select id from sessions
              where club_id = '00000000-0000-0000-0000-000000000001'
                and number >= 7
            );
            delete from session_participants
            where session_id in (
              select id from sessions
              where club_id = '00000000-0000-0000-0000-000000000001'
                and number >= 7
            );
            delete from sessions
            where club_id = '00000000-0000-0000-0000-000000000001'
              and number >= 7;
        """
    }
}
