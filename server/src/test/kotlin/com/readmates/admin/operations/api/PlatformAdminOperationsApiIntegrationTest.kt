package com.readmates.admin.operations.api

import com.jayway.jsonpath.JsonPath
import com.readmates.auth.application.service.AuthSessionService
import com.readmates.support.ReadmatesMySqlIntegrationTestSupport
import jakarta.servlet.http.Cookie
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Tag
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.MediaType
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import java.time.OffsetDateTime
import java.time.ZoneOffset
import java.util.UUID

@SpringBootTest(
    properties = [
        "spring.flyway.locations=classpath:db/mysql/migration,classpath:db/mysql/dev",
        "readmates.auth.session-cookie-secure=false",
        "readmates.bff-secret=test-bff-secret",
        "readmates.allowed-origins=http://localhost:3000",
        "readmates.ai-generation.enabled=false",
    ],
)
@AutoConfigureMockMvc
@Tag("integration")
class PlatformAdminOperationsApiIntegrationTest(
    @param:Autowired private val mockMvc: MockMvc,
    @param:Autowired private val authSessionService: AuthSessionService,
    @param:Autowired private val jdbcTemplate: JdbcTemplate,
) : ReadmatesMySqlIntegrationTestSupport() {
    private val createdSessionTokenHashes = linkedSetOf<String>()

    @BeforeEach
    fun prepare() {
        cleanOperationRows()
        jdbcTemplate.update("delete from platform_admins where user_id = ?", DISABLED_ADMIN_ID)
        jdbcTemplate.update("delete from users where id = ?", DISABLED_ADMIN_ID)
    }

    @AfterEach
    fun cleanup() {
        cleanOperationRows()
        if (createdSessionTokenHashes.isNotEmpty()) {
            val placeholders = createdSessionTokenHashes.joinToString(",") { "?" }
            jdbcTemplate.update(
                "delete from auth_sessions where session_token_hash in ($placeholders)",
                *createdSessionTokenHashes.toTypedArray(),
            )
        }
        createdSessionTokenHashes.clear()
        jdbcTemplate.update("delete from platform_admins where user_id = ?", DISABLED_ADMIN_ID)
        jdbcTemplate.update("delete from users where id = ?", DISABLED_ADMIN_ID)
    }

    @Test
    fun `anonymous host and disabled platform admin are denied`() {
        mockMvc
            .get("/api/admin/operations/cases") {
                header(BFF_SECRET_HEADER, BFF_SECRET)
            }.andExpect {
                status { isUnauthorized() }
            }

        mockMvc
            .get("/api/admin/operations/cases") {
                header(BFF_SECRET_HEADER, BFF_SECRET)
                cookie(sessionCookieForUser(HOST_USER_ID))
            }.andExpect {
                status { isForbidden() }
            }

        seedDisabledAdmin()
        mockMvc
            .get("/api/admin/operations/cases") {
                header(BFF_SECRET_HEADER, BFF_SECRET)
                cookie(sessionCookieForUser(DISABLED_ADMIN_ID))
            }.andExpect {
                status { isForbidden() }
            }
    }

    @Test
    fun `owner and operator acknowledge through trusted BFF without spring csrf token`() {
        val cases = listOf(OWNER_USER_ID to OWNER_CASE_ID, OPERATOR_USER_ID to OPERATOR_CASE_ID)
        cases.forEach { (actorId, caseId) ->
            seedCase(caseId = caseId, sourceKey = "AI_JOB:$caseId", version = 0)

            mockMvc
                .post("/api/admin/operations/cases/$caseId/acknowledge") {
                    contentType = MediaType.APPLICATION_JSON
                    content = """{"expectedVersion":0}"""
                    header(BFF_SECRET_HEADER, BFF_SECRET)
                    header("Origin", ALLOWED_ORIGIN)
                    cookie(sessionCookieForUser(actorId))
                }.andExpect {
                    status { isOk() }
                    jsonPath("$.schema") { value("admin.operation_cases.v1") }
                    jsonPath("$.state") { value("ACKNOWLEDGED") }
                    jsonPath("$.assignedToMe") { value(true) }
                    jsonPath("$.version") { value(1) }
                    jsonPath("$.sourceKey") { doesNotExist() }
                    jsonPath("$.assigneeAdminId") { doesNotExist() }
                }

            assertThat(
                jdbcTemplate.queryForObject(
                    "select assignee_admin_id from admin_operation_cases where id = ?",
                    String::class.java,
                    caseId,
                ),
            ).isEqualTo(actorId)
            assertThat(
                jdbcTemplate.queryForObject(
                    "select count(*) from admin_operation_case_events where case_id = ? and actor_admin_id = ?",
                    Int::class.java,
                    caseId,
                    actorId,
                ),
            ).isEqualTo(1)
        }
    }

    @Test
    fun `mutation preserves shared authentication and authorization status semantics`() {
        seedCase(caseId = AUTH_CASE_ID, sourceKey = "AI_JOB:$AUTH_CASE_ID", version = 0)

        mockMvc
            .post("/api/admin/operations/cases/$AUTH_CASE_ID/acknowledge") {
                contentType = MediaType.APPLICATION_JSON
                content = """{"expectedVersion":0}"""
                header(BFF_SECRET_HEADER, BFF_SECRET)
                header("Origin", ALLOWED_ORIGIN)
            }.andExpect {
                status { isUnauthorized() }
            }

        mockMvc
            .post("/api/admin/operations/cases/$AUTH_CASE_ID/acknowledge") {
                contentType = MediaType.APPLICATION_JSON
                content = """{"expectedVersion":0}"""
                header(BFF_SECRET_HEADER, BFF_SECRET)
                header("Origin", ALLOWED_ORIGIN)
                cookie(sessionCookieForUser(HOST_USER_ID))
            }.andExpect {
                status { isForbidden() }
            }

        seedDisabledAdmin()
        mockMvc
            .post("/api/admin/operations/cases/$AUTH_CASE_ID/acknowledge") {
                contentType = MediaType.APPLICATION_JSON
                content = """{"expectedVersion":0}"""
                header(BFF_SECRET_HEADER, BFF_SECRET)
                header("Origin", ALLOWED_ORIGIN)
                cookie(sessionCookieForUser(DISABLED_ADMIN_ID))
            }.andExpect {
                status { isForbidden() }
            }

        assertThat(caseVersion(AUTH_CASE_ID)).isZero()
        assertThat(eventCount(AUTH_CASE_ID)).isZero()
    }

    @Test
    fun `mutation still requires trusted BFF secret and allowed origin`() {
        seedCase(caseId = BFF_CASE_ID, sourceKey = "AI_JOB:$BFF_CASE_ID", version = 0)
        val ownerCookie = sessionCookieForUser(OWNER_USER_ID)

        mockMvc
            .post("/api/admin/operations/cases/$BFF_CASE_ID/acknowledge") {
                contentType = MediaType.APPLICATION_JSON
                content = """{"expectedVersion":0}"""
                header("Origin", ALLOWED_ORIGIN)
                cookie(ownerCookie)
            }.andExpect {
                status { isUnauthorized() }
            }

        mockMvc
            .post("/api/admin/operations/cases/$BFF_CASE_ID/acknowledge") {
                contentType = MediaType.APPLICATION_JSON
                content = """{"expectedVersion":0}"""
                header(BFF_SECRET_HEADER, BFF_SECRET)
                cookie(ownerCookie)
            }.andExpect {
                status { isForbidden() }
            }

        assertThat(caseVersion(BFF_CASE_ID)).isZero()
        assertThat(eventCount(BFF_CASE_ID)).isZero()
    }

    @Test
    fun `near miss operation POST paths remain protected by csrf`() {
        seedCase(caseId = CSRF_CASE_ID, sourceKey = "AI_JOB:$CSRF_CASE_ID", version = 0)
        val ownerCookie = sessionCookieForUser(OWNER_USER_ID)

        listOf(
            "/api/admin/operations/cases/$CSRF_CASE_ID/execute",
            "/api/admin/operations/cases/$CSRF_CASE_ID/acknowledge/trailing",
        ).forEach { path ->
            mockMvc
                .post(path) {
                    contentType = MediaType.APPLICATION_JSON
                    content = """{"expectedVersion":0}"""
                    header(BFF_SECRET_HEADER, BFF_SECRET)
                    header("Origin", ALLOWED_ORIGIN)
                    cookie(ownerCookie)
                }.andExpect {
                    status { isForbidden() }
                }
        }

        assertThat(caseVersion(CSRF_CASE_ID)).isZero()
        assertThat(eventCount(CSRF_CASE_ID)).isZero()
    }

    @Test
    fun `support reads safe projections but mutation is forbidden`() {
        seedCase(caseId = SUPPORT_CASE_ID, sourceKey = INTERNAL_SOURCE_SENTINEL, version = 0)
        seedSourceFreshness()

        val body =
            mockMvc
                .get("/api/admin/operations/cases/$SUPPORT_CASE_ID") {
                    header(BFF_SECRET_HEADER, BFF_SECRET)
                    cookie(sessionCookieForUser(SUPPORT_USER_ID))
                }.andExpect {
                    status { isOk() }
                    jsonPath("$.schema") { value("admin.operation_cases.v1") }
                    jsonPath("$.item.id") { value(SUPPORT_CASE_ID) }
                    jsonPath("$.item.allowedActions") { isEmpty() }
                    jsonPath("$.item.sourceType") { value("AI_JOB") }
                    jsonPath("$.item.sourceKey") { doesNotExist() }
                    jsonPath("$.item.assigneeAdminId") { doesNotExist() }
                }.andReturn()
                .response
                .contentAsString

        assertThat(body).doesNotContain(INTERNAL_SOURCE_SENTINEL)

        mockMvc
            .post("/api/admin/operations/cases/$SUPPORT_CASE_ID/acknowledge") {
                contentType = MediaType.APPLICATION_JSON
                content = """{"expectedVersion":0}"""
                header(BFF_SECRET_HEADER, BFF_SECRET)
                header("Origin", ALLOWED_ORIGIN)
                cookie(sessionCookieForUser(SUPPORT_USER_ID))
            }.andExpect {
                status { isForbidden() }
                jsonPath("$.code") { value("PERMISSION_DENIED") }
                jsonPath("$.message") { value("이 작업을 수행할 권한이 없습니다.") }
                jsonPath("$.status") { value(403) }
            }

        assertThat(caseVersion(SUPPORT_CASE_ID)).isZero()
        assertThat(eventCount(SUPPORT_CASE_ID)).isZero()
    }

    @Test
    fun `list reports every non-resolved case as open work`() {
        seedCase(caseId = COUNT_OPEN_CASE_ID, sourceKey = "AI_JOB:$COUNT_OPEN_CASE_ID", version = 0)
        seedCase(
            caseId = COUNT_ACKNOWLEDGED_CASE_ID,
            sourceKey = "AI_JOB:$COUNT_ACKNOWLEDGED_CASE_ID",
            version = 0,
            state = "ACKNOWLEDGED",
        )
        seedCase(
            caseId = COUNT_SNOOZED_CASE_ID,
            sourceKey = "AI_JOB:$COUNT_SNOOZED_CASE_ID",
            version = 0,
            state = "SNOOZED",
        )
        seedCase(
            caseId = COUNT_RESOLVED_CASE_ID,
            sourceKey = "AI_JOB:$COUNT_RESOLVED_CASE_ID",
            version = 0,
            state = "RESOLVED",
        )
        seedSourceFreshness()

        val response =
            mockMvc
                .get("/api/admin/operations/cases") {
                    header(BFF_SECRET_HEADER, BFF_SECRET)
                    cookie(sessionCookieForUser(OWNER_USER_ID))
                }.andExpect {
                    status { isOk() }
                }.andReturn()
                .response
                .contentAsString
        val activeCount =
            jdbcTemplate.queryForObject(
                "select count(*) from admin_operation_cases where state <> 'RESOLVED'",
                Int::class.java,
            ) ?: -1

        assertThat(JsonPath.read<Int>(response, "$.counts.open")).isEqualTo(activeCount)
        assertThat(caseState(COUNT_ACKNOWLEDGED_CASE_ID)).isEqualTo("ACKNOWLEDGED")
        assertThat(caseState(COUNT_SNOOZED_CASE_ID)).isEqualTo("SNOOZED")
        assertThat(caseState(COUNT_RESOLVED_CASE_ID)).isEqualTo("RESOLVED")
    }

    @Test
    fun `stale mutation returns version conflict without writing an event`() {
        seedCase(caseId = VERSION_CASE_ID, sourceKey = "AI_JOB:$VERSION_CASE_ID", version = 2)

        mockMvc
            .post("/api/admin/operations/cases/$VERSION_CASE_ID/acknowledge") {
                contentType = MediaType.APPLICATION_JSON
                content = """{"expectedVersion":1}"""
                header(BFF_SECRET_HEADER, BFF_SECRET)
                header("Origin", ALLOWED_ORIGIN)
                cookie(sessionCookieForUser(OWNER_USER_ID))
            }.andExpect {
                status { isConflict() }
                jsonPath("$.code") { value("CASE_VERSION_CONFLICT") }
                jsonPath("$.message") { value("다른 운영자가 먼저 상태를 변경했습니다.") }
                jsonPath("$.status") { value(409) }
            }

        assertThat(caseVersion(VERSION_CASE_ID)).isEqualTo(2)
        assertThat(eventCount(VERSION_CASE_ID)).isZero()
    }

    @Test
    fun `resolve fails closed when source verification is unavailable`() {
        seedCase(caseId = UNAVAILABLE_CASE_ID, sourceKey = "AI_JOB:$UNAVAILABLE_CASE_ID", version = 0)

        mockMvc
            .post("/api/admin/operations/cases/$UNAVAILABLE_CASE_ID/resolve") {
                contentType = MediaType.APPLICATION_JSON
                content = """{"expectedVersion":0}"""
                header(BFF_SECRET_HEADER, BFF_SECRET)
                header("Origin", ALLOWED_ORIGIN)
                cookie(sessionCookieForUser(OPERATOR_USER_ID))
            }.andExpect {
                status { isServiceUnavailable() }
                jsonPath("$.code") { value("CASE_SOURCE_UNAVAILABLE") }
                jsonPath("$.message") { value("운영 신호를 확인할 수 없습니다. 잠시 후 다시 시도해 주세요.") }
                jsonPath("$.status") { value(503) }
            }

        assertThat(caseState(UNAVAILABLE_CASE_ID)).isEqualTo("OPEN")
        assertThat(caseVersion(UNAVAILABLE_CASE_ID)).isZero()
        assertThat(eventCount(UNAVAILABLE_CASE_ID)).isZero()
    }

    @Test
    fun `list and detail classify assignment for the viewing admin without exposing identities`() {
        seedCase(caseId = UNASSIGNED_CASE_ID, sourceKey = "AI_JOB:$UNASSIGNED_CASE_ID", version = 0)
        seedCase(
            caseId = OWNER_CASE_ID,
            sourceKey = "AI_JOB:$OWNER_CASE_ID",
            version = 0,
            state = "ACKNOWLEDGED",
            assigneeAdminId = OWNER_USER_ID,
        )
        seedCase(
            caseId = OPERATOR_CASE_ID,
            sourceKey = "AI_JOB:$OPERATOR_CASE_ID",
            version = 0,
            state = "ACKNOWLEDGED",
            assigneeAdminId = OPERATOR_USER_ID,
        )
        val expectedByViewer =
            mapOf(
                OWNER_USER_ID to
                    mapOf(UNASSIGNED_CASE_ID to "UNASSIGNED", OWNER_CASE_ID to "ME", OPERATOR_CASE_ID to "OTHER"),
                OPERATOR_USER_ID to
                    mapOf(UNASSIGNED_CASE_ID to "UNASSIGNED", OWNER_CASE_ID to "OTHER", OPERATOR_CASE_ID to "ME"),
                SUPPORT_USER_ID to
                    mapOf(UNASSIGNED_CASE_ID to "UNASSIGNED", OWNER_CASE_ID to "OTHER", OPERATOR_CASE_ID to "OTHER"),
            )

        expectedByViewer.forEach { (viewerId, expected) ->
            val cookie = sessionCookieForUser(viewerId)
            val list = getOperations(cookie, "source" to "AI_JOB")
            val items = JsonPath.read<List<Map<String, Any?>>>(list, "$.items")

            assertThat(items.associate { it["id"] to it["assignment"] }).isEqualTo(expected)
            items.forEach { item ->
                assertThat(item["assignedToMe"]).isEqualTo(item["assignment"] == "ME")
            }
            assertNoAdminIdentity(list)

            expected.forEach { (caseId, assignment) ->
                val detail = getOperations(cookie, path = "/$caseId")
                assertThat(JsonPath.read<String>(detail, "$.item.assignment")).isEqualTo(assignment)
                assertThat(JsonPath.read<Boolean>(detail, "$.item.assignedToMe")).isEqualTo(assignment == "ME")
                assertNoAdminIdentity(detail)
            }
        }
    }

    @Test
    fun `unassigned filter pages every match once while counts stay global`() {
        val unassigned = (1..5).map { "00000000-0000-0000-0000-00000000c7%02d".format(it * 10) }
        unassigned.forEach { seedCase(caseId = it, sourceKey = "AI_JOB:$it", version = 0) }
        // Assigned rows sort between the unassigned ones, so filtering after paging would leave gaps.
        unassigned.forEachIndexed { index, id ->
            val assignedId = id.dropLast(1) + "5"
            seedCase(
                caseId = assignedId,
                sourceKey = "AI_JOB:$assignedId",
                version = 0,
                state = "ACKNOWLEDGED",
                assigneeAdminId = if (index % 2 == 0) OWNER_USER_ID else OPERATOR_USER_ID,
            )
        }
        seedCase(
            caseId = OUTSIDE_FILTER_CASE_ID,
            sourceKey = "AI_JOB:$OUTSIDE_FILTER_CASE_ID",
            version = 0,
            severity = "WARNING",
        )
        seedCase(
            caseId = COUNT_RESOLVED_CASE_ID,
            sourceKey = "AI_JOB:$COUNT_RESOLVED_CASE_ID",
            version = 0,
            state = "RESOLVED",
        )
        val ownerCookie = sessionCookieForUser(OWNER_USER_ID)
        val filters =
            arrayOf(
                "source" to "AI_JOB",
                "severity" to "CRITICAL",
                "state" to "OPEN,ACKNOWLEDGED,SNOOZED",
                "assignee" to "UNASSIGNED",
                "limit" to "2",
            )

        val pages = mutableListOf<List<String>>()
        var cursor: String? = null
        do {
            val continuation = listOfNotNull(cursor?.let { "cursor" to it }).toTypedArray()
            val body = getOperations(ownerCookie, *filters, *continuation)
            pages += JsonPath.read<List<String>>(body, "$.items[*].id")
            assertGlobalCounts(body)
            cursor = JsonPath.read<String?>(body, "$.nextCursor")
        } while (cursor != null && pages.size < MAX_TEST_PAGES)

        assertThat(cursor).isNull()
        assertThat(pages.map { it.size }).containsExactly(2, 2, 1)
        assertThat(pages.flatten()).containsExactlyElementsOf(unassigned)

        val mine = getOperations(ownerCookie, "source" to "AI_JOB", "assignee" to "ME")
        assertThat(JsonPath.read<List<String>>(mine, "$.items[*].assignment")).containsExactly("ME", "ME", "ME")
        assertGlobalCounts(mine)
    }

    @Test
    fun `acknowledge preserves an existing assignee and reports it as another admin`() {
        seedCase(
            caseId = OPERATOR_CASE_ID,
            sourceKey = "AI_JOB:$OPERATOR_CASE_ID",
            version = 3,
            state = "SNOOZED",
            assigneeAdminId = OPERATOR_USER_ID,
        )
        val ownerCookie = sessionCookieForUser(OWNER_USER_ID)

        val body = postOperation(ownerCookie, "/$OPERATOR_CASE_ID/acknowledge", """{"expectedVersion":3}""")

        assertThat(JsonPath.read<String>(body, "$.state")).isEqualTo("ACKNOWLEDGED")
        assertThat(JsonPath.read<String>(body, "$.assignment")).isEqualTo("OTHER")
        assertThat(JsonPath.read<Boolean>(body, "$.assignedToMe")).isFalse()
        assertNoAdminIdentity(body)
        assertThat(caseAssignee(OPERATOR_CASE_ID)).isEqualTo(OPERATOR_USER_ID)
        assertThat(caseVersion(OPERATOR_CASE_ID)).isEqualTo(4)
        assertThat(eventCount(OPERATOR_CASE_ID)).isEqualTo(1)

        val detail = getOperations(ownerCookie, path = "/$OPERATOR_CASE_ID")
        assertThat(JsonPath.read<List<String>>(detail, "$.history[*].reasonCode"))
            .containsExactly("OPERATOR_ACKNOWLEDGED")
        assertNoAdminIdentity(detail)
    }

    @Test
    fun `snooze leaves an unassigned case unassigned until it is acknowledged`() {
        seedCase(caseId = UNASSIGNED_CASE_ID, sourceKey = "AI_JOB:$UNASSIGNED_CASE_ID", version = 0)
        val ownerCookie = sessionCookieForUser(OWNER_USER_ID)
        val snoozedUntil = OffsetDateTime.now(ZoneOffset.UTC).plusDays(1)

        val snoozed =
            postOperation(
                ownerCookie,
                "/$UNASSIGNED_CASE_ID/snooze",
                """{"expectedVersion":0,"snoozedUntil":"$snoozedUntil"}""",
            )

        assertThat(JsonPath.read<String>(snoozed, "$.assignment")).isEqualTo("UNASSIGNED")
        assertThat(JsonPath.read<Boolean>(snoozed, "$.assignedToMe")).isFalse()
        assertThat(caseAssignee(UNASSIGNED_CASE_ID)).isNull()

        val acknowledged =
            postOperation(ownerCookie, "/$UNASSIGNED_CASE_ID/acknowledge", """{"expectedVersion":1}""")

        assertThat(JsonPath.read<String>(acknowledged, "$.assignment")).isEqualTo("ME")
        assertThat(JsonPath.read<Boolean>(acknowledged, "$.assignedToMe")).isTrue()
        assertThat(caseAssignee(UNASSIGNED_CASE_ID)).isEqualTo(OWNER_USER_ID)
        assertNoAdminIdentity(acknowledged)
    }

    private fun getOperations(
        adminCookie: Cookie,
        vararg query: Pair<String, String>,
        path: String = "",
    ): String =
        mockMvc
            .get("/api/admin/operations/cases$path") {
                header(BFF_SECRET_HEADER, BFF_SECRET)
                cookie(adminCookie)
                query.forEach { (name, value) -> param(name, value) }
            }.andExpect {
                status { isOk() }
            }.andReturn()
            .response
            .contentAsString

    private fun postOperation(
        adminCookie: Cookie,
        path: String,
        body: String,
    ): String =
        mockMvc
            .post("/api/admin/operations/cases$path") {
                contentType = MediaType.APPLICATION_JSON
                content = body
                header(BFF_SECRET_HEADER, BFF_SECRET)
                header("Origin", ALLOWED_ORIGIN)
                cookie(adminCookie)
            }.andExpect {
                status { isOk() }
            }.andReturn()
            .response
            .contentAsString

    // Listing also reconciles seeded club signals, so compare with every stored row instead of a fixed total.
    private fun assertGlobalCounts(body: String) {
        assertThat(JsonPath.read<Int>(body, "$.counts.open"))
            .isEqualTo(countCases("state <> 'RESOLVED'"))
        assertThat(JsonPath.read<Int>(body, "$.counts.unassigned"))
            .isEqualTo(countCases("state <> 'RESOLVED' and assignee_admin_id is null"))
            .isGreaterThanOrEqualTo(6)
    }

    private fun assertNoAdminIdentity(body: String) {
        assertThat(body).doesNotContain(
            "assigneeAdminId",
            "actorAdminId",
            OWNER_USER_ID,
            OPERATOR_USER_ID,
            "admin-owner@example.com",
            "admin-operator@example.com",
            "오너관리자",
            "운영관리자",
        )
    }

    private fun countCases(predicate: String): Int =
        jdbcTemplate.queryForObject(
            "select count(*) from admin_operation_cases where $predicate",
            Int::class.java,
        ) ?: -1

    private fun caseAssignee(caseId: String): String? =
        jdbcTemplate
            .queryForList("select assignee_admin_id from admin_operation_cases where id = ?", caseId)
            .single()["assignee_admin_id"] as String?

    private fun seedDisabledAdmin() {
        jdbcTemplate.update(
            """
            insert into users (id, email, name, short_name, auth_provider)
            values (?, 'disabled-admin@example.test', 'Disabled Admin', 'Disabled', 'GOOGLE')
            """.trimIndent(),
            DISABLED_ADMIN_ID,
        )
        jdbcTemplate.update(
            "insert into platform_admins (user_id, role, status) values (?, 'OPERATOR', 'DISABLED')",
            DISABLED_ADMIN_ID,
        )
    }

    private fun seedCase(
        caseId: String,
        sourceKey: String,
        version: Long,
        state: String = "OPEN",
        severity: String = "CRITICAL",
        assigneeAdminId: String? = null,
    ) {
        jdbcTemplate.update(
            """
            insert into admin_operation_cases (
              id, source_type, source_key, club_id, state, severity, safe_summary_code,
              first_observed_at, last_observed_at, assignee_admin_id, reopen_count, version,
              impact_count, detail_href, snoozed_until, resolved_at
            )
            values (?, 'AI_JOB', ?, null, ?, ?, 'AI_JOB_STALE',
                    '2026-08-04 00:00:00.000000', '2026-08-04 00:05:00.000000', ?, 0, ?, 1,
                    '/admin/ai-ops', ?, ?)
            """.trimIndent(),
            caseId,
            sourceKey,
            state,
            severity,
            assigneeAdminId,
            version,
            if (state == "SNOOZED") "2026-08-04 01:05:00.000000" else null,
            if (state == "RESOLVED") "2026-08-04 01:05:00.000000" else null,
        )
    }

    private fun seedSourceFreshness() {
        jdbcTemplate.update(
            """
            insert into admin_operation_source_status (
              source_type, status, attempted_at, last_successful_at, authoritative
            )
            values ('AI_JOB', 'DISABLED', '2026-08-04 00:05:00.000000', null, false)
            """.trimIndent(),
        )
    }

    private fun cleanOperationRows() {
        jdbcTemplate.update("delete from admin_operation_case_events")
        jdbcTemplate.update("delete from admin_operation_cases")
        jdbcTemplate.update("delete from admin_operation_source_status")
    }

    private fun caseVersion(caseId: String): Long =
        jdbcTemplate.queryForObject(
            "select version from admin_operation_cases where id = ?",
            Long::class.java,
            caseId,
        ) ?: -1

    private fun caseState(caseId: String): String =
        jdbcTemplate
            .queryForObject(
                "select state from admin_operation_cases where id = ?",
                String::class.java,
                caseId,
            ).orEmpty()

    private fun eventCount(caseId: String): Int =
        jdbcTemplate.queryForObject(
            "select count(*) from admin_operation_case_events where case_id = ?",
            Int::class.java,
            caseId,
        ) ?: -1

    private fun sessionCookieForUser(userId: String): Cookie {
        val issuedSession =
            authSessionService.issueSession(
                userId = UUID.fromString(userId).toString(),
                userAgent = "PlatformAdminOperationsApiIntegrationTest",
                ipAddress = "127.0.0.1",
            )
        createdSessionTokenHashes += issuedSession.storedTokenHash
        return Cookie(AuthSessionService.COOKIE_NAME, issuedSession.rawToken)
    }

    private companion object {
        const val BFF_SECRET_HEADER = "X-Readmates-Bff-Secret"
        const val BFF_SECRET = "test-bff-secret"
        const val ALLOWED_ORIGIN = "http://localhost:3000"
        const val OWNER_USER_ID = "00000000-0000-0000-0000-000000000901"
        const val OPERATOR_USER_ID = "00000000-0000-0000-0000-000000000902"
        const val SUPPORT_USER_ID = "00000000-0000-0000-0000-000000000903"
        const val HOST_USER_ID = "00000000-0000-0000-0000-000000000101"
        const val DISABLED_ADMIN_ID = "00000000-0000-0000-0000-00000000a699"
        const val OWNER_CASE_ID = "00000000-0000-0000-0000-00000000c611"
        const val OPERATOR_CASE_ID = "00000000-0000-0000-0000-00000000c612"
        const val SUPPORT_CASE_ID = "00000000-0000-0000-0000-00000000c613"
        const val VERSION_CASE_ID = "00000000-0000-0000-0000-00000000c614"
        const val UNAVAILABLE_CASE_ID = "00000000-0000-0000-0000-00000000c615"
        const val BFF_CASE_ID = "00000000-0000-0000-0000-00000000c616"
        const val AUTH_CASE_ID = "00000000-0000-0000-0000-00000000c617"
        const val CSRF_CASE_ID = "00000000-0000-0000-0000-00000000c618"
        const val COUNT_OPEN_CASE_ID = "00000000-0000-0000-0000-00000000c621"
        const val COUNT_ACKNOWLEDGED_CASE_ID = "00000000-0000-0000-0000-00000000c622"
        const val COUNT_SNOOZED_CASE_ID = "00000000-0000-0000-0000-00000000c623"
        const val COUNT_RESOLVED_CASE_ID = "00000000-0000-0000-0000-00000000c624"
        const val UNASSIGNED_CASE_ID = "00000000-0000-0000-0000-00000000c625"
        const val OUTSIDE_FILTER_CASE_ID = "00000000-0000-0000-0000-00000000c626"
        const val MAX_TEST_PAGES = 10
        const val INTERNAL_SOURCE_SENTINEL = "AI_JOB:INTERNAL_SOURCE_SENTINEL"
    }
}
