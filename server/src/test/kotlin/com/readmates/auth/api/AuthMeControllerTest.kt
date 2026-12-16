package com.readmates.auth.api

import com.readmates.auth.adapter.`in`.security.AuthClubContextHeader
import com.readmates.auth.application.service.AuthSessionService
import com.readmates.auth.infrastructure.security.MemberAuthoritiesFilter
import com.readmates.auth.infrastructure.security.SessionCookieAuthenticationFilter
import com.readmates.support.ReadmatesMySqlIntegrationTestSupport
import jakarta.servlet.http.Cookie
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Tag
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.MediaType
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.mock.web.MockFilterChain
import org.springframework.mock.web.MockHttpServletRequest
import org.springframework.mock.web.MockHttpServletResponse
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken
import org.springframework.security.core.authority.SimpleGrantedAuthority
import org.springframework.security.core.context.SecurityContextHolder
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.patch
import org.springframework.transaction.annotation.Transactional
import java.util.UUID

@SpringBootTest(
    properties = [
        "spring.flyway.locations=classpath:db/mysql/migration,classpath:db/mysql/dev",
    ],
)
@AutoConfigureMockMvc
@Tag("integration")
class AuthMeControllerTest(
    @param:Autowired private val mockMvc: MockMvc,
    @param:Autowired private val authSessionService: AuthSessionService,
    @param:Autowired private val sessionCookieAuthenticationFilter: SessionCookieAuthenticationFilter,
    @param:Autowired private val memberAuthoritiesFilter: MemberAuthoritiesFilter,
    @param:Autowired private val jdbcTemplate: JdbcTemplate,
) : ReadmatesMySqlIntegrationTestSupport() {
    private val createdSessionTokenHashes = linkedSetOf<String>()
    private val createdMembershipIds = linkedSetOf<String>()
    private val createdUserIds = linkedSetOf<String>()
    private val createdPlatformAdminUserIds = linkedSetOf<String>()

    @AfterEach
    fun cleanupCreatedRows() {
        try {
            deleteWhereIn("auth_sessions", "session_token_hash", createdSessionTokenHashes)
            deleteWhereIn("auth_sessions", "user_id", createdUserIds)
            deleteWhereIn("platform_admins", "user_id", createdPlatformAdminUserIds)
            deleteWhereIn("memberships", "id", createdMembershipIds)
            deleteWhereIn("memberships", "user_id", createdUserIds)
            deleteWhereIn("users", "id", createdUserIds)
        } finally {
            createdSessionTokenHashes.clear()
            createdMembershipIds.clear()
            createdPlatformAdminUserIds.clear()
            createdUserIds.clear()
            SecurityContextHolder.clearContext()
        }
    }

    @Test
    fun `returns anonymous payload when no session exists`() {
        mockMvc
            .get("/api/auth/me")
            .andExpect {
                status { isOk() }
                jsonPath("$.authenticated") { value(false) }
                jsonPath("$.userId") { value(null) }
                jsonPath("$.membershipId") { value(null) }
                jsonPath("$.clubId") { value(null) }
                jsonPath("$.email") { value(null) }
                jsonPath("$.displayName") { value(null) }
                jsonPath("$.accountName") { value(null) }
                jsonPath("$.shortName") { doesNotExist() }
                jsonPath("$.role") { value(null) }
                jsonPath("$.membershipStatus") { value(null) }
                jsonPath("$.approvalState") { value("ANONYMOUS") }
            }
    }

    @Test
    fun `returns seeded member payload when authenticated email has active membership`() {
        mockMvc
            .get("/api/auth/me") {
                with(user("member5@example.com"))
            }.andExpect {
                status { isOk() }
                jsonPath("$.authenticated") { value(true) }
                jsonPath("$.userId") { value("00000000-0000-0000-0000-000000000106") }
                jsonPath("$.membershipId") { value("00000000-0000-0000-0000-000000000206") }
                jsonPath("$.clubId") { value("00000000-0000-0000-0000-000000000001") }
                jsonPath("$.email") { value("member5@example.com") }
                jsonPath("$.role") { value("MEMBER") }
                jsonPath("$.displayName") { value("이수현") }
                jsonPath("$.accountName") { value("이수현") }
                jsonPath("$.currentMembership.avatarKey") { value("apple-green-book") }
                jsonPath("$.avatarKey") { value("apple-green-book") }
                jsonPath("$.shortName") { doesNotExist() }
                jsonPath("$.membershipStatus") { value("ACTIVE") }
                jsonPath("$.approvalState") { value("ACTIVE") }
            }
    }

    @Test
    @Transactional
    fun `only club selection includes the active clubs open book and the readers own response`() {
        val sessionId = UUID.randomUUID().toString()
        val membershipId = "00000000-0000-0000-0000-000000000206"
        val clubId = "00000000-0000-0000-0000-000000000001"
        insertSampleClubMembershipForMember5()
        jdbcTemplate.update(
            """
            insert into sessions (
              id, club_id, number, title, book_title, book_author, book_image_url,
              session_date, start_time, end_time, location_label, question_deadline_at, state
            ) values (?, ?, 9001, '12월 모임', '작은 것들의 신', '아룬다티 로이', 'https://example.test/book.jpg',
              '2026-12-16', '20:00:00', '21:00:00', '온라인', utc_timestamp(6), 'OPEN')
            """.trimIndent(),
            sessionId,
            clubId,
        )
        jdbcTemplate.update(
            """
            insert into session_participants (id, club_id, session_id, membership_id, rsvp_status, attendance_status)
            values (?, ?, ?, ?, 'GOING', 'UNKNOWN')
            """.trimIndent(),
            UUID.randomUUID().toString(),
            clubId,
            sessionId,
            membershipId,
        )
        val selection = "/api/auth/me?view=club-selection"
        val member = user("member5@example.com")
        mockMvc
            .get(selection) { with(member) }
            .andExpect {
                status { isOk() }
                jsonPath("$.joinedClubs.length()") { value(2) }
                jsonPath("$.joinedClubs[0].clubSlug") { value("sample-book-club") }
                jsonPath("$.joinedClubs[0].currentSession") { value(null) }
                jsonPath("$.joinedClubs[1].clubSlug") { value("reading-sai") }
                jsonPath("$.joinedClubs[1].currentSession.bookTitle") { value("작은 것들의 신") }
                jsonPath("$.joinedClubs[1].currentSession.bookImageUrl") { value("https://example.test/book.jpg") }
                jsonPath("$.joinedClubs[1].currentSession.date") { value("2026-12-16") }
                jsonPath("$.joinedClubs[1].currentSession.startTime") { value("20:00") }
                jsonPath("$.joinedClubs[1].currentSession.myRsvpStatus") { value("GOING") }
                jsonPath("$.joinedClubs[1].currentSession.locationLabel") { doesNotExist() }
            }
        mockMvc
            .get(selection) { with(user("host@example.com")) }
            .andExpect {
                status { isOk() }
                jsonPath("$.joinedClubs[0].currentSession.bookTitle") { value("작은 것들의 신") }
                jsonPath("$.joinedClubs[0].currentSession.myRsvpStatus") { value(null) }
            }
        mockMvc
            .get("/api/auth/me") { with(member) }
            .andExpect { jsonPath("$.joinedClubs[1].currentSession") { value(null) } }
        mockMvc
            .get(selection) {
                with(member)
                header(AuthClubContextHeader.CLUB_SLUG, "sample-book-club")
            }.andExpect { jsonPath("$.joinedClubs[1].currentSession") { value(null) } }

        for (status in listOf("VIEWER", "SUSPENDED")) {
            jdbcTemplate.update("update memberships set status = ? where id = ?", status, membershipId)
            mockMvc
                .get(selection) { with(member) }
                .andExpect {
                    jsonPath("$.joinedClubs[1].status") { value(status) }
                    jsonPath("$.joinedClubs[1].currentSession") { value(null) }
                }
        }
    }

    @Test
    fun `auth me reports current membership for requested club and joined clubs`() {
        val sampleMembershipId = insertSampleClubMembershipForMember5()
        val cookie = sessionCookieForUser("00000000-0000-0000-0000-000000000106")

        mockMvc
            .get("/api/auth/me") {
                header(AuthClubContextHeader.CLUB_SLUG, "sample-book-club")
                cookie(cookie)
            }.andExpect {
                status { isOk() }
                jsonPath("$.authenticated") { value(true) }
                jsonPath("$.currentMembership.clubSlug") { value("sample-book-club") }
                jsonPath("$.joinedClubs.length()") { value(2) }
                jsonPath("$.membershipId") { value(sampleMembershipId) }
                jsonPath("$.clubId") { value("00000000-0000-0000-0000-000000000002") }
                jsonPath("$.displayName") { value("샘플멤버5") }
                jsonPath("$.role") { value("MEMBER") }
                jsonPath("$.membershipStatus") { value("ACTIVE") }
                jsonPath("$.approvalState") { value("ACTIVE") }
                jsonPath("$.currentMembership.avatarKey") { value("mushroom-green-book") }
                jsonPath("$.avatarKey") { value("mushroom-green-book") }
            }
    }

    @Test
    fun `auth me reports platform admin without club membership`() {
        val userId = UUID.randomUUID().toString()
        val email = "platform.${UUID.randomUUID()}@example.com"
        jdbcTemplate.update(
            """
            insert into users (id, email, name, short_name, auth_provider)
            values (?, ?, 'Platform Admin', 'Admin', 'GOOGLE')
            """.trimIndent(),
            userId,
            email,
        )
        createdUserIds += userId
        jdbcTemplate.update(
            """
            insert into platform_admins (user_id, role, status)
            values (?, 'OWNER', 'ACTIVE')
            """.trimIndent(),
            userId,
        )
        createdPlatformAdminUserIds += userId

        val cookie = sessionCookieForUser(userId)

        mockMvc
            .get("/api/auth/me") {
                cookie(cookie)
            }.andExpect {
                status { isOk() }
                jsonPath("$.authenticated") { value(true) }
                jsonPath("$.userId") { value(userId) }
                jsonPath("$.currentMembership") { value(null) }
                jsonPath("$.joinedClubs.length()") { value(0) }
                jsonPath("$.platformAdmin.role") { value("OWNER") }
                jsonPath("$.platformAdmin.email") { value(email) }
                jsonPath("$.role") { value(null) }
            }
    }

    @Test
    fun `session cookie host role is scoped to requested club`() {
        insertSampleClubMembershipForHost(role = "MEMBER")
        val cookie = sessionCookieForUser("00000000-0000-0000-0000-000000000101")

        mockMvc
            .get("/api/host/dashboard") {
                header(AuthClubContextHeader.CLUB_SLUG, "sample-book-club")
                cookie(cookie)
            }.andExpect {
                status { isForbidden() }
            }
    }

    @Test
    fun `auth me does not fall back to another club when requested club has no membership`() {
        val cookie = sessionCookieForUser("00000000-0000-0000-0000-000000000106")

        mockMvc
            .get("/api/auth/me") {
                header(AuthClubContextHeader.CLUB_SLUG, "sample-book-club")
                cookie(cookie)
            }.andExpect {
                status { isOk() }
                jsonPath("$.authenticated") { value(true) }
                jsonPath("$.userId") { value("00000000-0000-0000-0000-000000000106") }
                jsonPath("$.currentMembership") { value(null) }
                jsonPath("$.joinedClubs.length()") { value(1) }
                jsonPath("$.joinedClubs[0].clubSlug") { value("reading-sai") }
                jsonPath("$.clubId") { value(null) }
                jsonPath("$.role") { value(null) }
            }
    }

    @Test
    fun `auth me returns 404 when requested club slug is unresolved`() {
        val cookie = sessionCookieForUser("00000000-0000-0000-0000-000000000106")

        mockMvc
            .get("/api/auth/me") {
                header(AuthClubContextHeader.CLUB_SLUG, "missing-club")
                cookie(cookie)
            }.andExpect {
                status { isNotFound() }
                jsonPath("$.code") { value("CLUB_NOT_FOUND") }
                jsonPath("$.message") { value("클럽을 찾을 수 없습니다.") }
                jsonPath("$.status") { value(404) }
            }
    }

    @Test
    fun `auth me with unregistered host header falls back to session club without 404`() {
        // HOST_FALLBACK source + lookup miss must NOT 404 (unlike the SLUG branch).
        // In dev the BFF strips the host header to avoid scoping to a stranger's club,
        // so an unrecognised host must yield the session's own currentMembership.
        val cookie = sessionCookieForUser("00000000-0000-0000-0000-000000000106")

        mockMvc
            .get("/api/auth/me") {
                header(AuthClubContextHeader.CLUB_HOST, "not-a-registered-host.example.test")
                cookie(cookie)
            }.andExpect {
                status { isOk() }
                jsonPath("$.authenticated") { value(true) }
                jsonPath("$.userId") { value("00000000-0000-0000-0000-000000000106") }
                jsonPath("$.clubId") { value("00000000-0000-0000-0000-000000000001") }
                jsonPath("$.currentMembership.clubSlug") { value("reading-sai") }
                jsonPath("$.currentMembership.membershipStatus") { value("ACTIVE") }
                jsonPath("$.membershipStatus") { value("ACTIVE") }
                jsonPath("$.role") { value("MEMBER") }
            }
    }

    @Test
    fun `auth me with host header resolving to user's own club returns scoped response`() {
        val activeDomainId = UUID.randomUUID().toString()
        insertReadingSaiClubDomain(activeDomainId)
        try {
            val cookie = sessionCookieForUser("00000000-0000-0000-0000-000000000106")

            mockMvc
                .get("/api/auth/me") {
                    header(AuthClubContextHeader.CLUB_HOST, "readmates-authme.example.test")
                    cookie(cookie)
                }.andExpect {
                    status { isOk() }
                    jsonPath("$.authenticated") { value(true) }
                    jsonPath("$.userId") { value("00000000-0000-0000-0000-000000000106") }
                    jsonPath("$.clubId") { value("00000000-0000-0000-0000-000000000001") }
                    jsonPath("$.currentMembership.clubSlug") { value("reading-sai") }
                    jsonPath("$.currentMembership.membershipStatus") { value("ACTIVE") }
                    jsonPath("$.role") { value("MEMBER") }
                }
        } finally {
            deleteClubDomain(activeDomainId)
        }
    }

    private fun insertReadingSaiClubDomain(domainId: String) {
        // Mirrors the @Sql fixture from ClubContextResolverTest: registers a synthetic
        // hostname for the seeded reading-sai club so ResolveClubContextUseCase.resolveByHost
        // can hit a real row.
        jdbcTemplate.update(
            """
            insert into club_domains (id, club_id, hostname, kind, status, is_primary)
            values (?, '00000000-0000-0000-0000-000000000001', 'readmates-authme.example.test', 'SUBDOMAIN', 'ACTIVE', false)
            """.trimIndent(),
            domainId,
        )
    }

    private fun deleteClubDomain(domainId: String) {
        jdbcTemplate.update("delete from club_domains where id = ?", domainId)
    }

    @Test
    fun `auth me returns viewer status without member write role`() {
        val viewerEmail = uniqueViewerEmail()
        val viewerCookie = loginAsGoogleViewerUser(viewerEmail)

        mockMvc
            .get("/api/auth/me") {
                cookie(viewerCookie)
            }.andExpect {
                status { isOk() }
                jsonPath("$.authenticated") { value(true) }
                jsonPath("$.email") { value(viewerEmail) }
                jsonPath("$.membershipStatus") { value("VIEWER") }
                jsonPath("$.approvalState") { value("VIEWER") }
                jsonPath("$.role") { value("MEMBER") }
            }
    }

    @Test
    fun `session cookie authentication gives viewer users viewer role only`() {
        val viewerCookie = loginAsGoogleViewerUser(uniqueViewerEmail())

        SecurityContextHolder.clearContext()
        try {
            val request = MockHttpServletRequest("GET", "/api/auth/me")
            request.setCookies(viewerCookie)
            val response = MockHttpServletResponse()

            sessionCookieAuthenticationFilter.doFilter(request, response, MockFilterChain())

            val authentication =
                SecurityContextHolder.getContext().authentication
                    ?: error("Expected viewer member session to authenticate")
            val authorities =
                authentication.authorities
                    .map { it.authority }
                    .toSet()
            assertEquals(setOf("ROLE_VIEWER"), authorities)
            assertFalse("ROLE_MEMBER" in authorities)
        } finally {
            SecurityContextHolder.clearContext()
        }
    }

    @Test
    fun `session cookie authentication gives suspended users member role`() {
        val suspendedCookie = loginAsLifecycleUser(uniqueLifecycleEmail("suspended.cookie"), "SUSPENDED")

        SecurityContextHolder.clearContext()
        try {
            val request = MockHttpServletRequest("GET", "/api/auth/me")
            request.setCookies(suspendedCookie)
            val response = MockHttpServletResponse()

            sessionCookieAuthenticationFilter.doFilter(request, response, MockFilterChain())

            val authentication =
                SecurityContextHolder.getContext().authentication
                    ?: error("Expected suspended member session to authenticate")
            val authorities =
                authentication.authorities
                    .map { it.authority }
                    .toSet()
            assertEquals(setOf("ROLE_MEMBER"), authorities)
            assertFalse("ROLE_VIEWER" in authorities)
        } finally {
            SecurityContextHolder.clearContext()
        }
    }

    @Test
    fun `auth me returns blocked session-cookie members without member host or viewer roles`() {
        listOf("LEFT", "INACTIVE").forEach { status ->
            val email = uniqueLifecycleEmail("blocked.${status.lowercase()}")
            val cookie = loginAsLifecycleUser(email, status)

            mockMvc
                .get("/api/auth/me") {
                    cookie(cookie)
                }.andExpect {
                    status { isOk() }
                    jsonPath("$.authenticated") { value(true) }
                    jsonPath("$.email") { value(email) }
                    jsonPath("$.membershipStatus") { value(status) }
                    jsonPath("$.approvalState") { value("INACTIVE") }
                }

            SecurityContextHolder.clearContext()
            try {
                val request = MockHttpServletRequest("GET", "/api/auth/me")
                request.setCookies(cookie)
                val response = MockHttpServletResponse()

                sessionCookieAuthenticationFilter.doFilter(request, response, MockFilterChain())

                val authentication =
                    SecurityContextHolder.getContext().authentication
                        ?: error("Expected $status member session to authenticate for auth state")
                val authorities =
                    authentication.authorities
                        .map { it.authority }
                        .toSet()
                assertEquals(emptySet<String>(), authorities)
                assertFalse("ROLE_MEMBER" in authorities)
                assertFalse("ROLE_HOST" in authorities)
                assertFalse("ROLE_VIEWER" in authorities)
            } finally {
                SecurityContextHolder.clearContext()
            }
        }
    }

    @Test
    fun `member authority refresh strips stale member roles from viewer users`() {
        val viewerEmail = uniqueViewerEmail()
        loginAsGoogleViewerUser(viewerEmail)

        SecurityContextHolder.clearContext()
        try {
            SecurityContextHolder.getContext().authentication =
                UsernamePasswordAuthenticationToken(
                    viewerEmail,
                    null,
                    listOf(
                        SimpleGrantedAuthority("ROLE_HOST"),
                        SimpleGrantedAuthority("ROLE_MEMBER"),
                        SimpleGrantedAuthority("ROLE_VIEWER"),
                        SimpleGrantedAuthority("ROLE_OTHER"),
                    ),
                )
            val request = MockHttpServletRequest("GET", "/api/auth/me")
            val response = MockHttpServletResponse()

            memberAuthoritiesFilter.doFilter(request, response, MockFilterChain())

            val authentication =
                SecurityContextHolder.getContext().authentication
                    ?: error("Expected viewer member authority refresh to authenticate")
            val authorities =
                authentication.authorities
                    .map { it.authority }
                    .toSet()
            assertEquals(setOf("ROLE_VIEWER", "ROLE_OTHER"), authorities)
            assertFalse("ROLE_HOST" in authorities)
            assertFalse("ROLE_MEMBER" in authorities)
        } finally {
            SecurityContextHolder.clearContext()
        }
    }

    @Test
    fun `member authority refresh maps suspended users to member role`() {
        val suspendedEmail = uniqueLifecycleEmail("suspended.authority")
        loginAsLifecycleUser(suspendedEmail, "SUSPENDED")

        SecurityContextHolder.clearContext()
        try {
            SecurityContextHolder.getContext().authentication =
                UsernamePasswordAuthenticationToken(
                    suspendedEmail,
                    null,
                    listOf(
                        SimpleGrantedAuthority("ROLE_HOST"),
                        SimpleGrantedAuthority("ROLE_MEMBER"),
                        SimpleGrantedAuthority("ROLE_VIEWER"),
                        SimpleGrantedAuthority("ROLE_OTHER"),
                    ),
                )
            val request = MockHttpServletRequest("GET", "/api/auth/me")
            val response = MockHttpServletResponse()

            memberAuthoritiesFilter.doFilter(request, response, MockFilterChain())

            val authentication =
                SecurityContextHolder.getContext().authentication
                    ?: error("Expected suspended member authority refresh to authenticate")
            val authorities =
                authentication.authorities
                    .map { it.authority }
                    .toSet()
            assertEquals(setOf("ROLE_MEMBER", "ROLE_OTHER"), authorities)
            assertFalse("ROLE_HOST" in authorities)
            assertFalse("ROLE_VIEWER" in authorities)
        } finally {
            SecurityContextHolder.clearContext()
        }
    }

    @Test
    fun `auth me returns active approval state for active member`() {
        val activeCookie = loginAndReturnSessionCookie("host@example.com", "correct horse battery staple")

        mockMvc
            .get("/api/auth/me") {
                cookie(activeCookie)
            }.andExpect {
                status { isOk() }
                jsonPath("$.authenticated") { value(true) }
                jsonPath("$.membershipStatus") { value("ACTIVE") }
                jsonPath("$.approvalState") { value("ACTIVE") }
                jsonPath("$.currentMembership.avatarKey") { value("mushroom-green-book") }
                jsonPath("$.avatarKey") { value("mushroom-green-book") }
            }
    }

    @Test
    fun `auth me returns updated display name after profile mutation`() {
        val email = uniqueLifecycleEmail("profile.authme")
        val cookie = loginAsLifecycleUser(email, "ACTIVE")

        mockMvc
            .patch("/api/me/profile") {
                cookie(cookie)
                header("X-Readmates-Bff-Secret", "test-bff-secret")
                header("Origin", "http://localhost:3000")
                with(csrf())
                contentType = MediaType.APPLICATION_JSON
                content = """{"displayName":"UpdatedMe"}"""
            }.andExpect {
                status { isOk() }
            }

        mockMvc
            .get("/api/auth/me") {
                cookie(cookie)
            }.andExpect {
                status { isOk() }
                jsonPath("$.authenticated") { value(true) }
                jsonPath("$.email") { value(email) }
                jsonPath("$.displayName") { value("UpdatedMe") }
                jsonPath("$.shortName") { doesNotExist() }
            }
    }

    private fun loginAsGoogleViewerUser(email: String): Cookie {
        val userId = UUID.randomUUID().toString()
        val membershipId = UUID.randomUUID().toString()
        val shortName = "Viewer${userId.take(8)}"
        jdbcTemplate.update(
            """
            insert into users (id, google_subject_id, email, name, short_name, auth_provider)
            values (?, ?, ?, 'Viewer Member', ?, 'GOOGLE')
            """.trimIndent(),
            userId,
            "google-viewer-auth-me-$userId",
            email,
            shortName,
        )
        createdUserIds += userId
        jdbcTemplate.update(
            """
            insert into memberships (id, club_id, user_id, role, status, joined_at, short_name, avatar_key)
            select ?, clubs.id, ?, 'MEMBER', 'VIEWER', null, ?, 'mushroom-green-book'
            from clubs
            where clubs.slug = 'reading-sai'
            """.trimIndent(),
            membershipId,
            userId,
            shortName,
        )
        createdMembershipIds += membershipId

        return sessionCookieForUser(userId)
    }

    private fun insertSampleClubMembershipForMember5(): String {
        val membershipId = UUID.randomUUID().toString()
        jdbcTemplate.update(
            """
            insert into memberships (id, club_id, user_id, role, status, joined_at, short_name, avatar_key)
            select ?, clubs.id, users.id, 'MEMBER', 'ACTIVE', utc_timestamp(6), '샘플멤버5', 'mushroom-green-book'
            from clubs
            join users on users.email = 'member5@example.com'
            where clubs.slug = 'sample-book-club'
            """.trimIndent(),
            membershipId,
        )
        createdMembershipIds += membershipId
        return membershipId
    }

    private fun insertSampleClubMembershipForHost(role: String): String {
        val membershipId = UUID.randomUUID().toString()
        jdbcTemplate.update(
            """
            insert into memberships (id, club_id, user_id, role, status, joined_at, short_name, avatar_key)
            select ?, clubs.id, users.id, ?, 'ACTIVE', utc_timestamp(6), '샘플호스트', 'mushroom-green-book'
            from clubs
            join users on users.email = 'host@example.com'
            where clubs.slug = 'sample-book-club'
            """.trimIndent(),
            membershipId,
            role,
        )
        createdMembershipIds += membershipId
        return membershipId
    }

    private fun loginAsLifecycleUser(
        email: String,
        status: String,
    ): Cookie {
        val userId = UUID.randomUUID().toString()
        val membershipId = UUID.randomUUID().toString()
        val shortName = "Life${userId.take(8)}"
        jdbcTemplate.update(
            """
            insert into users (id, email, name, short_name, auth_provider)
            values (?, ?, 'Lifecycle Member', ?, 'PASSWORD')
            """.trimIndent(),
            userId,
            email,
            shortName,
        )
        createdUserIds += userId
        jdbcTemplate.update(
            """
            insert into memberships (id, club_id, user_id, role, status, joined_at, short_name, avatar_key)
            select ?, clubs.id, ?, 'MEMBER', ?, utc_timestamp(6), ?, 'mushroom-green-book'
            from clubs
            where clubs.slug = 'reading-sai'
            """.trimIndent(),
            membershipId,
            userId,
            status,
            shortName,
        )
        createdMembershipIds += membershipId

        return sessionCookieForUser(userId)
    }

    private fun loginAndReturnSessionCookie(
        email: String,
        password: String,
    ): Cookie {
        val userId =
            jdbcTemplate.queryForObject(
                "select id from users where email = ?",
                String::class.java,
                email,
            ) ?: error("Expected seeded user for $email")

        return sessionCookieForUser(userId)
    }

    private fun sessionCookieForUser(userId: String): Cookie {
        val issuedSession =
            authSessionService.issueSession(
                userId = UUID.fromString(userId).toString(),
                userAgent = "AuthMeControllerTest",
                ipAddress = "127.0.0.1",
            )
        createdSessionTokenHashes += issuedSession.storedTokenHash
        return Cookie(AuthSessionService.COOKIE_NAME, issuedSession.rawToken)
    }

    private fun uniqueViewerEmail(): String = "viewer.${UUID.randomUUID()}@example.com"

    private fun uniqueLifecycleEmail(prefix: String): String = "$prefix.${UUID.randomUUID()}@example.com"

    private fun deleteWhereIn(
        tableName: String,
        columnName: String,
        values: Set<String>,
    ) {
        if (values.isEmpty()) {
            return
        }

        val placeholders = values.joinToString(", ") { "?" }
        jdbcTemplate.update(
            "delete from $tableName where $columnName in ($placeholders)",
            *values.toTypedArray(),
        )
    }
}
