package com.readmates.publication.api

import com.readmates.support.MySqlTestContainer
import org.hamcrest.Matchers.hasItem
import org.hamcrest.Matchers.hasItems
import org.hamcrest.Matchers.not
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.test.context.DynamicPropertyRegistry
import org.springframework.test.context.DynamicPropertySource
import org.springframework.test.context.jdbc.Sql
import org.springframework.test.context.jdbc.SqlMergeMode
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get

@SqlMergeMode(SqlMergeMode.MergeMode.MERGE)
@Sql(
    statements = [
        PublicControllerDbTest.RESET_SEED_PUBLICATION_VISIBILITY_SQL,
    ],
    executionPhase = Sql.ExecutionPhase.BEFORE_TEST_METHOD,
)
@SpringBootTest(
    properties = [
        "spring.flyway.locations=classpath:db/mysql/migration,classpath:db/mysql/dev",
    ],
)
@AutoConfigureMockMvc
class PublicControllerDbTest(
    @param:Autowired private val mockMvc: MockMvc,
) {
    @Test
    fun `public club returns real published sessions`() {
        mockMvc.get("/api/public/club")
            .andExpect {
                status { isOk() }
                jsonPath("$.clubName") { value("읽는사이") }
                jsonPath("$.stats.sessions") { value(6) }
                jsonPath("$.recentSessions[0].sessionNumber") { value(6) }
                jsonPath("$.recentSessions[0].bookTitle") { value("가난한 찰리의 연감") }
                jsonPath("$.recentSessions[0].bookImageUrl") { value("https://image.aladin.co.kr/product/35068/81/cover500/8934911387_1.jpg") }
                jsonPath("$.recentSessions[0].highlightCount") { value(3) }
                jsonPath("$.recentSessions[0].oneLinerCount") { value(3) }
                jsonPath("$.recentSessions[0].meetingUrl") { doesNotExist() }
                jsonPath("$.recentSessions[0].meetingPasscode") { doesNotExist() }
            }
    }

    @Test
    fun `public session returns details for published session`() {
        mockMvc.get("/api/public/sessions/00000000-0000-0000-0000-000000000306")
            .andExpect {
                status { isOk() }
                jsonPath("$.sessionNumber") { value(6) }
                jsonPath("$.bookTitle") { value("가난한 찰리의 연감") }
                jsonPath("$.bookImageUrl") { value("https://image.aladin.co.kr/product/35068/81/cover500/8934911387_1.jpg") }
                jsonPath("$.meetingUrl") { doesNotExist() }
                jsonPath("$.meetingPasscode") { doesNotExist() }
                jsonPath("$.summary") { exists() }
                jsonPath("$.highlights.length()") { value(3) }
                jsonPath("$.highlights[0].text") { value("6회차 예시 1: 어려운 장을 함께 다시 읽고 각자 이해한 내용을 짧게 요약했다.") }
                jsonPath("$.highlights[*].authorName") { value(hasItems("이멤버5", "최멤버2", "김호스트")) }
                jsonPath("$.highlights[*].authorShortName") { value(hasItems("멤버5", "멤버2", "호스트")) }
                jsonPath("$.oneLiners.length()") { value(3) }
            }
    }

    @Test
    @Sql(
        statements = [
            MARK_MEMBER5_SESSION_SIX_ONE_LINER_SESSION_SQL,
        ],
        executionPhase = Sql.ExecutionPhase.BEFORE_TEST_METHOD,
    )
    @Sql(
        statements = [
            RESET_MEMBER5_SESSION_SIX_ONE_LINER_PUBLIC_SQL,
        ],
        executionPhase = Sql.ExecutionPhase.AFTER_TEST_METHOD,
    )
    fun `public surfaces keep session one-liners private to members`() {
        mockMvc.get("/api/public/club")
            .andExpect {
                status { isOk() }
                jsonPath("$.recentSessions[0].sessionNumber") { value(6) }
                jsonPath("$.recentSessions[0].oneLinerCount") { value(2) }
            }

        mockMvc.get("/api/public/sessions/00000000-0000-0000-0000-000000000306")
            .andExpect {
                status { isOk() }
                jsonPath("$.oneLiners.length()") { value(2) }
                jsonPath("$.oneLiners[*].text") { value(not(hasItem("6회차 한줄평 예시 2. 질문 하나로 대화가 길게 이어졌다."))) }
            }
    }

    @Test
    @Sql(
        statements = [
            MARK_MEMBER2_SESSION_SIX_REMOVED_SQL,
        ],
        executionPhase = Sql.ExecutionPhase.BEFORE_TEST_METHOD,
    )
    @Sql(
        statements = [
            RESET_MEMBER2_SESSION_SIX_ACTIVE_SQL,
        ],
        executionPhase = Sql.ExecutionPhase.AFTER_TEST_METHOD,
    )
    fun `public surfaces exclude removed participant authored records`() {
        mockMvc.get("/api/public/club")
            .andExpect {
                status { isOk() }
                jsonPath("$.recentSessions[0].sessionNumber") { value(6) }
                jsonPath("$.recentSessions[0].highlightCount") { value(2) }
                jsonPath("$.recentSessions[0].oneLinerCount") { value(2) }
            }

        mockMvc.get("/api/public/sessions/00000000-0000-0000-0000-000000000306")
            .andExpect {
                status { isOk() }
                jsonPath("$.highlights.length()") { value(2) }
                jsonPath("$.highlights[*].text") {
                    value(not(hasItem("6회차 예시 2: 책의 사례를 다른 상황에 옮겨 보며 어디까지 통하는지 살폈다.")))
                }
                jsonPath("$.highlights[*].authorName") { value(not(hasItem("최멤버2"))) }
                jsonPath("$.oneLiners.length()") { value(2) }
                jsonPath("$.oneLiners[*].authorName") { value(not(hasItem("최멤버2"))) }
                jsonPath("$.oneLiners[*].text") { value(not(hasItem("6회차 한줄평 예시 3. 혼자 읽을 때 놓친 부분을 발견했다."))) }
            }
    }

    @Test
    @Sql(
        statements = [
            MARK_MEMBER1_LEFT_SQL,
        ],
        executionPhase = Sql.ExecutionPhase.BEFORE_TEST_METHOD,
    )
    @Sql(
        statements = [
            RESET_MEMBER1_ACTIVE_SQL,
        ],
        executionPhase = Sql.ExecutionPhase.AFTER_TEST_METHOD,
    )
    fun `public session anonymizes left member one-liner authors`() {
        mockMvc.get("/api/public/sessions/00000000-0000-0000-0000-000000000301")
            .andExpect {
                status { isOk() }
                jsonPath("$.highlights[*].authorName") { value(hasItem("탈퇴한 멤버")) }
                jsonPath("$.highlights[*].authorName") { value(not(hasItem("안멤버1"))) }
                jsonPath("$.highlights[*].authorShortName") { value(hasItem("탈퇴한 멤버")) }
                jsonPath("$.highlights[*].authorShortName") { value(not(hasItem("멤버1"))) }
                jsonPath("$.oneLiners[*].authorName") { value(hasItem("탈퇴한 멤버")) }
                jsonPath("$.oneLiners[*].authorName") { value(not(hasItem("안멤버1"))) }
                jsonPath("$.oneLiners[*].authorShortName") { value(hasItem("탈퇴한 멤버")) }
                jsonPath("$.oneLiners[*].authorShortName") { value(not(hasItem("멤버1"))) }
            }
    }

    @Test
    @Sql(
        statements = [
            CLEANUP_VISIBILITY_TEST_SESSIONS_SQL,
            INSERT_PUBLIC_OPEN_SESSION_SQL,
            INSERT_PUBLIC_OPEN_PUBLICATION_SQL,
        ],
        executionPhase = Sql.ExecutionPhase.BEFORE_TEST_METHOD,
    )
    @Sql(
        statements = [
            CLEANUP_VISIBILITY_TEST_SESSIONS_SQL,
        ],
        executionPhase = Sql.ExecutionPhase.AFTER_TEST_METHOD,
    )
    fun `public club includes public open session`() {
        mockMvc.get("/api/public/club")
            .andExpect {
                status { isOk() }
                jsonPath("$.stats.sessions") { value(7) }
                jsonPath("$.stats.books") { value(7) }
                jsonPath("$.recentSessions[*].bookTitle") { value(hasItem("외부 공개 테스트 책")) }
            }
    }

    @Test
    @Sql(
        statements = [
            CLEANUP_VISIBILITY_TEST_SESSIONS_SQL,
            INSERT_MEMBER_PUBLISHED_SESSION_SQL,
            INSERT_MEMBER_PUBLISHED_PUBLICATION_SQL,
        ],
        executionPhase = Sql.ExecutionPhase.BEFORE_TEST_METHOD,
    )
    @Sql(
        statements = [
            CLEANUP_VISIBILITY_TEST_SESSIONS_SQL,
        ],
        executionPhase = Sql.ExecutionPhase.AFTER_TEST_METHOD,
    )
    fun `public surfaces hide member visible published session`() {
        mockMvc.get("/api/public/sessions/00000000-0000-0000-0000-000000000997")
            .andExpect {
                status { isNotFound() }
            }

        mockMvc.get("/api/public/club")
            .andExpect {
                status { isOk() }
                jsonPath("$.stats.sessions") { value(6) }
                jsonPath("$.stats.books") { value(6) }
                jsonPath("$.recentSessions[*].bookTitle") { value(not(hasItem("멤버 공개 테스트 책"))) }
            }
    }

    @Test
    @Sql(
        statements = [
            CLEANUP_VISIBILITY_TEST_SESSIONS_SQL,
            INSERT_HOST_ONLY_PUBLISHED_SESSION_SQL,
            INSERT_HOST_ONLY_PUBLISHED_PUBLICATION_SQL,
        ],
        executionPhase = Sql.ExecutionPhase.BEFORE_TEST_METHOD,
    )
    @Sql(
        statements = [
            CLEANUP_VISIBILITY_TEST_SESSIONS_SQL,
        ],
        executionPhase = Sql.ExecutionPhase.AFTER_TEST_METHOD,
    )
    fun `public surfaces hide host only published session`() {
        mockMvc.get("/api/public/sessions/00000000-0000-0000-0000-000000000996")
            .andExpect {
                status { isNotFound() }
            }

        mockMvc.get("/api/public/club")
            .andExpect {
                status { isOk() }
                jsonPath("$.stats.sessions") { value(6) }
                jsonPath("$.stats.books") { value(6) }
                jsonPath("$.recentSessions[*].bookTitle") { value(not(hasItem("호스트 공개 테스트 책"))) }
            }
    }

    companion object {
        const val RESET_SEED_PUBLICATION_VISIBILITY_SQL = """
            update public_session_publications
            join sessions on sessions.id = public_session_publications.session_id
              and sessions.club_id = public_session_publications.club_id
            join clubs on clubs.id = sessions.club_id
            set public_session_publications.visibility = 'PUBLIC'
            where clubs.slug = 'reading-sai'
              and sessions.number in (1, 2, 3, 4, 5, 6);
        """

        private const val MARK_MEMBER5_SESSION_SIX_ONE_LINER_SESSION_SQL = """
            update one_line_reviews
            join memberships on memberships.id = one_line_reviews.membership_id
              and memberships.club_id = one_line_reviews.club_id
            join users on users.id = memberships.user_id
            set one_line_reviews.visibility = 'SESSION'
            where one_line_reviews.club_id = '00000000-0000-0000-0000-000000000001'
              and one_line_reviews.session_id = '00000000-0000-0000-0000-000000000306'
              and users.email = 'member5@example.com';
        """

        private const val RESET_MEMBER5_SESSION_SIX_ONE_LINER_PUBLIC_SQL = """
            update one_line_reviews
            join memberships on memberships.id = one_line_reviews.membership_id
              and memberships.club_id = one_line_reviews.club_id
            join users on users.id = memberships.user_id
            set one_line_reviews.visibility = 'PUBLIC'
            where one_line_reviews.club_id = '00000000-0000-0000-0000-000000000001'
              and one_line_reviews.session_id = '00000000-0000-0000-0000-000000000306'
              and users.email = 'member5@example.com';
        """

        private const val MARK_MEMBER1_LEFT_SQL = """
            update memberships
            join users on users.id = memberships.user_id
            set memberships.status = 'LEFT'
            where users.email = 'member1@example.com'
              and memberships.club_id = '00000000-0000-0000-0000-000000000001';
        """
        private const val RESET_MEMBER1_ACTIVE_SQL = """
            update memberships
            join users on users.id = memberships.user_id
            set memberships.status = 'ACTIVE'
            where users.email = 'member1@example.com'
              and memberships.club_id = '00000000-0000-0000-0000-000000000001';
        """

        private const val MARK_MEMBER2_SESSION_SIX_REMOVED_SQL = """
            update session_participants
            join memberships on memberships.id = session_participants.membership_id
              and memberships.club_id = session_participants.club_id
            join users on users.id = memberships.user_id
            set session_participants.participation_status = 'REMOVED',
                session_participants.attendance_status = 'ATTENDED'
            where session_participants.club_id = '00000000-0000-0000-0000-000000000001'
              and session_participants.session_id = '00000000-0000-0000-0000-000000000306'
              and users.email = 'member2@example.com';
        """

        private const val RESET_MEMBER2_SESSION_SIX_ACTIVE_SQL = """
            update session_participants
            join memberships on memberships.id = session_participants.membership_id
              and memberships.club_id = session_participants.club_id
            join users on users.id = memberships.user_id
            set session_participants.participation_status = 'ACTIVE',
                session_participants.attendance_status = 'ATTENDED'
            where session_participants.club_id = '00000000-0000-0000-0000-000000000001'
              and session_participants.session_id = '00000000-0000-0000-0000-000000000306'
              and users.email = 'member2@example.com';
        """

        private const val CLEANUP_VISIBILITY_TEST_SESSIONS_SQL = """
            delete from public_session_publications
            where session_id in (
              '00000000-0000-0000-0000-000000000998',
              '00000000-0000-0000-0000-000000000997',
              '00000000-0000-0000-0000-000000000996'
            );
            delete from sessions
            where id in (
              '00000000-0000-0000-0000-000000000998',
              '00000000-0000-0000-0000-000000000997',
              '00000000-0000-0000-0000-000000000996'
            );
        """

        private const val INSERT_PUBLIC_OPEN_SESSION_SQL = """
            insert into sessions (
              id, club_id, number, title, book_title, book_author, book_translator, book_link, book_image_url,
              session_date, start_time, end_time, location_label, question_deadline_at, state
            )
            values (
              '00000000-0000-0000-0000-000000000998',
              '00000000-0000-0000-0000-000000000001',
              98, '98회차 · 외부 공개 테스트 책', '외부 공개 테스트 책', '외부 공개 테스트 저자', null, null, null,
              '2026-12-30', '20:00', '22:00', '온라인',
              '2026-12-29 14:59:00.000000', 'OPEN'
            );
        """

        private const val INSERT_PUBLIC_OPEN_PUBLICATION_SQL = """
            insert into public_session_publications (
              id, club_id, session_id, public_summary, is_public, visibility, published_at
            )
            values (
              '00000000-0000-0000-0000-000000001998',
              '00000000-0000-0000-0000-000000000001',
              '00000000-0000-0000-0000-000000000998',
              '외부 공개 테스트 요약입니다.',
              true,
              'PUBLIC',
              '2026-04-25 00:00:00.000000'
            );
        """

        private const val INSERT_MEMBER_PUBLISHED_SESSION_SQL = """
            insert into sessions (
              id, club_id, number, title, book_title, book_author, book_translator, book_link, book_image_url,
              session_date, start_time, end_time, location_label, question_deadline_at, state
            )
            values (
              '00000000-0000-0000-0000-000000000997',
              '00000000-0000-0000-0000-000000000001',
              97, '97회차 · 멤버 공개 테스트 책', '멤버 공개 테스트 책', '멤버 공개 테스트 저자', null, null, null,
              '2026-12-29', '20:00', '22:00', '온라인',
              '2026-12-28 14:59:00.000000', 'PUBLISHED'
            );
        """

        private const val INSERT_MEMBER_PUBLISHED_PUBLICATION_SQL = """
            insert into public_session_publications (
              id, club_id, session_id, public_summary, is_public, visibility, published_at
            )
            values (
              '00000000-0000-0000-0000-000000001997',
              '00000000-0000-0000-0000-000000000001',
              '00000000-0000-0000-0000-000000000997',
              '멤버 공개 테스트 요약입니다.',
              true,
              'MEMBER',
              '2026-04-25 00:00:00.000000'
            );
        """

        private const val INSERT_HOST_ONLY_PUBLISHED_SESSION_SQL = """
            insert into sessions (
              id, club_id, number, title, book_title, book_author, book_translator, book_link, book_image_url,
              session_date, start_time, end_time, location_label, question_deadline_at, state
            )
            values (
              '00000000-0000-0000-0000-000000000996',
              '00000000-0000-0000-0000-000000000001',
              96, '96회차 · 호스트 공개 테스트 책', '호스트 공개 테스트 책', '호스트 공개 테스트 저자', null, null, null,
              '2026-12-28', '20:00', '22:00', '온라인',
              '2026-12-27 14:59:00.000000', 'PUBLISHED'
            );
        """

        private const val INSERT_HOST_ONLY_PUBLISHED_PUBLICATION_SQL = """
            insert into public_session_publications (
              id, club_id, session_id, public_summary, is_public, visibility, published_at
            )
            values (
              '00000000-0000-0000-0000-000000001996',
              '00000000-0000-0000-0000-000000000001',
              '00000000-0000-0000-0000-000000000996',
              '호스트 공개 테스트 요약입니다.',
              true,
              'HOST_ONLY',
              '2026-04-25 00:00:00.000000'
            );
        """

        @JvmStatic
        @DynamicPropertySource
        fun registerDatasourceProperties(registry: DynamicPropertyRegistry) {
            MySqlTestContainer.registerDatasourceProperties(registry)
        }
    }
}
