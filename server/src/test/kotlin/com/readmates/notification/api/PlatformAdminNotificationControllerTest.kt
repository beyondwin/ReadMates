package com.readmates.notification.api

import com.readmates.auth.application.service.AuthSessionService
import com.readmates.club.domain.PlatformAdminRole
import com.readmates.notification.application.NotificationApplicationException
import com.readmates.notification.application.model.MailReconciliation
import com.readmates.notification.application.model.ProviderDecision
import com.readmates.notification.application.port.`in`.ReconcileMailUseCase
import com.readmates.shared.security.CurrentPlatformAdmin
import com.readmates.support.ReadmatesMySqlIntegrationTestSupport
import jakarta.servlet.http.Cookie
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Tag
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.http.MediaType
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.mock.web.MockHttpServletResponse
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import org.springframework.test.web.servlet.result.MockMvcResultHandlers.print
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import java.util.UUID
import java.util.concurrent.CyclicBarrier
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

@SpringBootTest(properties = ["spring.flyway.locations=classpath:db/mysql/migration,classpath:db/mysql/dev"])
@AutoConfigureMockMvc
@Tag("integration")
class PlatformAdminNotificationControllerTest(
    @param:Autowired private val mockMvc: MockMvc,
    @param:Autowired private val reconciliation: ReconcileMailUseCase,
    @param:Autowired private val authSessionService: AuthSessionService,
    @param:Autowired private val jdbcTemplate: JdbcTemplate,
) : ReadmatesMySqlIntegrationTestSupport() {
    private val createdSessionTokenHashes = linkedSetOf<String>()
    private val createdReplayPreviewIds = linkedSetOf<String>()

    @AfterEach
    fun cleanup() {
        if (createdReplayPreviewIds.isNotEmpty()) {
            val placeholders = createdReplayPreviewIds.joinToString(",") { "?" }
            jdbcTemplate.update(
                """
                update admin_notification_replay_previews
                set consumed_at = null, consumed_confirmation_id = null
                where id in ($placeholders)
                """.trimIndent(),
                *createdReplayPreviewIds.toTypedArray(),
            )
            jdbcTemplate.update(
                "delete from admin_notification_replay_confirmations where preview_id in ($placeholders)",
                *createdReplayPreviewIds.toTypedArray(),
            )
            jdbcTemplate.update(
                """
                delete from platform_audit_events
                where actor_user_id = ?
                  and event_type = 'ADMIN_NOTIFICATION_REPLAY_CONFIRMED'
                  and json_unquote(json_extract(metadata_json, '$.previewId')) in ($placeholders)
                """.trimIndent(),
                OWNER_USER_ID,
                *createdReplayPreviewIds.toTypedArray(),
            )
            jdbcTemplate.update(
                "delete from admin_notification_replay_previews where id in ($placeholders)",
                *createdReplayPreviewIds.toTypedArray(),
            )
        }
        createdReplayPreviewIds.clear()
        jdbcTemplate.update(
            "delete from platform_audit_events where event_type = 'ADMIN_MAIL_RECONCILED' and metadata_json->>'$.deliveryId' = ?",
            DELIVERY_ID,
        )
        jdbcTemplate.update("delete from notification_deliveries where event_id in (?, ?)", EVENT_ID, OTHER_EVENT)
        jdbcTemplate.update("delete from notification_event_outbox where id in (?, ?)", EVENT_ID, OTHER_EVENT)
        if (createdSessionTokenHashes.isNotEmpty()) {
            val placeholders = createdSessionTokenHashes.joinToString(",") { "?" }
            jdbcTemplate.update(
                "delete from auth_sessions where session_token_hash in ($placeholders)",
                *createdSessionTokenHashes.toTypedArray(),
            )
        }
        createdSessionTokenHashes.clear()
    }

    @Test
    fun `owner can inspect snapshot and replay failed delivery without raw recipient exposure`() {
        seedFailedDelivery()

        assertSnapshotVisible()
        assertDeliverySafe()
        val replay = previewReplay()
        confirmReplay(replay)
        assertReplayWasAudited(replay.previewId)
        mockMvc
            .get("/api/admin/notifications/replay-outcome?previewId=${replay.previewId}") {
                cookie(sessionCookieForUser(OWNER_USER_ID))
            }.andExpect {
                status { isOk() }
                jsonPath("$.pending") { value(1) }
                jsonPath("$.sent") { value(0) }
                jsonPath("$.unknown") { value(0) }
                jsonPath("$.selectionHash") { doesNotExist() }
                jsonPath("$.reason") { doesNotExist() }
            }
    }

    @Test
    fun `one request can be inspected and retried without another failure from the same meeting`() {
        seedFailedDelivery()
        seedFailedDelivery(OTHER_EVENT, OTHER_DELIVERY)
        val owner = sessionCookieForUser(OWNER_USER_ID)
        val filter = "?clubId=$CLUB_ID&eventId=$EVENT_ID"
        for (ledger in listOf("events", "deliveries")) {
            mockMvc
                .get("/api/admin/notifications/$ledger$filter") { cookie(owner) }
                .andExpect {
                    status { isOk() }
                    jsonPath("$.items.length()") { value(1) }
                    jsonPath("$.items[0].eventId") { value(EVENT_ID) }
                    jsonPath("$.items[0].sessionNumber") { isNumber() }
                }
        }
        val scoped = previewEvent()
        confirmReplay(scoped)
        assertThat(deliveryStatus()).isEqualTo("PENDING")
        assertThat(deliveryStatus(OTHER_DELIVERY)).isEqualTo("DEAD")
    }

    @Test
    fun `a wider preview cannot retry the same failed email twice`() {
        seedFailedDelivery()
        val broad = previewReplay()
        val scoped = previewEvent()
        assertThat(scoped.selectionHash).isNotEqualTo(broad.selectionHash)
        confirmReplay(scoped)
        confirmReplay(broad, replayed = 0, skipped = 1)
    }

    @Test
    fun `event scope excludes warnings for other requests and skips a moved delivery`() {
        seedFailedDelivery()
        seedFailedDelivery(OTHER_EVENT, OTHER_DELIVERY)
        jdbcTemplate.update("update notification_deliveries set last_error = 'MAIL_AMBIGUOUS' where id = ?", OTHER_DELIVERY)
        val scoped = previewEvent()
        jdbcTemplate.update(
            "update notification_deliveries set event_id = ?, updated_at = updated_at where id = ?",
            OTHER_EVENT,
            DELIVERY_ID,
        )
        confirmReplay(scoped, replayed = 0, skipped = 1)
        assertThat(deliveryStatus()).isEqualTo("DEAD")
    }

    @Test
    fun `closing recovery selects only stopped emails in one request`() {
        seedFailedDelivery()
        seedFailedDelivery(OTHER_EVENT, OTHER_DELIVERY)
        jdbcTemplate.update(
            """
            update notification_deliveries
            set event_id = ?, status = 'FAILED', last_error = 'MAIL_RETRYABLE',
                recipient_membership_id = (select id from memberships where club_id = ? and id <> ? limit 1)
            where id = ?
            """.trimIndent(),
            EVENT_ID,
            CLUB_ID,
            MEMBER_ID,
            OTHER_DELIVERY,
        )
        val url = "/api/admin/notifications/stopped-event-replay-preview"
        mockMvc
            .post(url) {
                cookie(sessionCookieForUser(SUPPORT_USER_ID))
                contentType = MediaType.APPLICATION_JSON
                content = """{"clubId":"$CLUB_ID","eventId":"$EVENT_ID"}"""
            }.andExpect { status { isForbidden() } }
        confirmReplay(previewEvent(url))
        assertThat(deliveryStatus()).isEqualTo("PENDING")
        assertThat(deliveryStatus(OTHER_DELIVERY)).isEqualTo("FAILED")
    }

    private fun previewEvent(url: String = "/api/admin/notifications/event-replay-preview"): ReplayPreviewIds {
        val owner = sessionCookieForUser(OWNER_USER_ID)
        val result =
            mockMvc
                .post(url) {
                    cookie(owner)
                    contentType = MediaType.APPLICATION_JSON
                    content = """{"clubId":"$CLUB_ID","eventId":"$EVENT_ID"}"""
                }.andExpect {
                    status { isOk() }
                    jsonPath("$.matchedCount") { value(1) }
                    jsonPath("$.excludedCount") { value(0) }
                }.andReturn()
                .response
        val previewId = result.jsonPathValue<String>("$.previewId")
        createdReplayPreviewIds += previewId
        return ReplayPreviewIds(previewId, result.jsonPathValue("$.selectionHash"))
    }

    @Test
    fun `event replay never defaults to a broad scope`() {
        seedFailedDelivery()
        val url = "/api/admin/notifications/event-replay-preview"
        mockMvc
            .post(url) {
                contentType = MediaType.APPLICATION_JSON
                content = """{"clubId":"$CLUB_ID","eventId":"$EVENT_ID"}"""
                cookie(sessionCookieForUser(SUPPORT_USER_ID))
            }.andExpect { status { isForbidden() } }
        mockMvc
            .post(url) {
                contentType = MediaType.APPLICATION_JSON
                content = """{"clubId":"${UUID.randomUUID()}","eventId":"$EVENT_ID"}"""
                cookie(sessionCookieForUser(OWNER_USER_ID))
            }.andExpect { status { isNotFound() } }
        for (body in listOf("""{"clubId":"$CLUB_ID"}""", """{"eventId":"$EVENT_ID"}""")) {
            mockMvc
                .post(url) {
                    contentType = MediaType.APPLICATION_JSON
                    content = body
                    cookie(sessionCookieForUser(OWNER_USER_ID))
                }.andExpect { status { isBadRequest() } }
        }
        assertThat(deliveryStatus()).isEqualTo("DEAD")
    }

    private fun assertSnapshotVisible() {
        mockMvc
            .get("/api/admin/notifications/snapshot") {
                cookie(sessionCookieForUser(OWNER_USER_ID))
            }.andExpect {
                status { isOk() }
                jsonPath("$.generatedAt") { exists() }
                jsonPath("$.clubHealth[0].slug") { exists() }
            }
    }

    private fun assertDeliverySafe() {
        mockMvc
            .get("/api/admin/notifications/deliveries?status=DEAD") {
                cookie(sessionCookieForUser(OWNER_USER_ID))
            }.andExpect {
                status { isOk() }
                jsonPath("$.items[0].maskedRecipient") { value("m***@example.com") }
                jsonPath("$.items[0].safeErrorCode") { value("mail_permanent") }
            }.andReturn()
            .response
            .contentAsString
            .also { body ->
                assertThat(body).doesNotContain("member1@example.com")
                assertThat(body.lowercase()).doesNotContain("smtp")
            }
    }

    private fun previewReplay(): ReplayPreviewIds {
        val previewResult =
            mockMvc
                .post("/api/admin/notifications/replay-preview") {
                    contentType = MediaType.APPLICATION_JSON
                    content = "{}"
                    cookie(sessionCookieForUser(OWNER_USER_ID))
                }.andDo {
                    print()
                }.andReturn()
        val previewId = previewResult.response.jsonPathValue<String>("$.previewId")
        createdReplayPreviewIds += previewId
        status()
            .isOk
            .match(previewResult)
        jsonPath("$.previewId")
            .exists()
            .match(previewResult)
        jsonPath("$.selectionHash")
            .exists()
            .match(previewResult)
        jsonPath("$.matchedCount")
            .value(1)
            .match(previewResult)
        val selectionHash = previewResult.response.jsonPathValue<String>("$.selectionHash")
        return ReplayPreviewIds(previewId, selectionHash)
    }

    private fun confirmReplay(
        replay: ReplayPreviewIds,
        replayed: Int = 1,
        skipped: Int = 0,
    ) {
        mockMvc
            .post("/api/admin/notifications/replay-confirm") {
                contentType = MediaType.APPLICATION_JSON
                content =
                    """
                    {
                      "previewId": "${replay.previewId}",
                      "selectionHash": "${replay.selectionHash}",
                      "reason": "Retry failed delivery after provider recovery"
                    }
                    """.trimIndent()
                cookie(sessionCookieForUser(OWNER_USER_ID))
            }.andExpect {
                status { isOk() }
                jsonPath("$.replayedCount") { value(replayed) }
                jsonPath("$.skippedCount") { value(skipped) }
            }
    }

    private fun assertReplayWasAudited(previewId: String) {
        assertThat(deliveryStatus()).isEqualTo("PENDING")
        assertThat(
            jdbcTemplate.queryForObject(
                """
                select count(*)
                from platform_audit_events
                where actor_user_id = ?
                  and event_type = 'ADMIN_NOTIFICATION_REPLAY_CONFIRMED'
                  and json_unquote(json_extract(metadata_json, '$.previewId')) = ?
                """.trimIndent(),
                Long::class.java,
                OWNER_USER_ID,
                previewId,
            ),
        ).isEqualTo(1)
    }

    @Test
    fun `support can read snapshot but cannot replay`() {
        seedFailedDelivery()

        mockMvc
            .get("/api/admin/notifications/snapshot") {
                cookie(sessionCookieForUser(SUPPORT_USER_ID))
            }.andExpect {
                status { isOk() }
            }

        mockMvc
            .post("/api/admin/notifications/replay-preview") {
                contentType = MediaType.APPLICATION_JSON
                content = "{}"
                cookie(sessionCookieForUser(SUPPORT_USER_ID))
            }.andExpect {
                status { isForbidden() }
            }
    }

    @Test
    fun `two operators taking one free hold produce one assignment and one conflict`() {
        seedFailedDelivery()
        hold(UUID.randomUUID().toString())
        val key = handoffField("key")
        val barrier = CyclicBarrier(2)
        val admins = listOf(OWNER_USER_ID, "00000000-0000-0000-0000-000000000902")
        val sessions = admins.map { sessionCookieForUser(it) }
        Executors.newFixedThreadPool(2).use { pool ->
            val results =
                sessions.map { session ->
                    pool.submit<Int> {
                        barrier.await(10, TimeUnit.SECONDS)
                        mockMvc
                            .post("/api/admin/notifications/handoff") {
                                contentType = MediaType.APPLICATION_JSON
                                content =
                                    """
                                    {"clubId":"$CLUB_ID","eventId":"$EVENT_ID","deliveryId":"$DELIVERY_ID",
                                     "key":"$key","version":0,"action":"TAKE"}
                                    """.trimIndent()
                                cookie(session)
                            }.andReturn()
                            .response
                            .status
                    }
                }
            assertThat(results.map { it.get(15, TimeUnit.SECONDS) }).containsExactlyInAnyOrder(200, 409)
        }
    }

    @Test
    fun `owner can distinguish inactivity a change of access and an explicit request`() {
        seedFailedDelivery()
        hold(UUID.randomUUID().toString())
        val operator = "00000000-0000-0000-0000-000000000902"
        val key = handoffField("key")
        val path = "/api/admin/notifications/deliveries?ownerReviewOnly=true&eventId=$EVENT_ID"

        fun reason(value: String) {
            mockMvc.get(path) { cookie(sessionCookieForUser(OWNER_USER_ID)) }.andExpect {
                status { isOk() }
                jsonPath("$.items[0].handoff.ownerReason") { value(value) }
            }
        }
        assertThat(handoff(key, 0, "TAKE", operator)).isEqualTo(200)
        mockMvc.get(path) { cookie(sessionCookieForUser(operator)) }.andExpect { status { isForbidden() } }
        mockMvc.get(path) { cookie(sessionCookieForUser(OWNER_USER_ID)) }.andExpect { jsonPath("$.items.length()") { value(0) } }
        jdbcTemplate.update(
            "update notification_mail_hold_activity set occurred_at = utc_timestamp(6) - interval 24 hour where delivery_id = ?",
            DELIVERY_ID,
        )
        reason("INACTIVE")
        try {
            jdbcTemplate.update("update platform_admins set role = 'SUPPORT' where user_id = ?", operator)
            reason("ACCESS_LOST")
            assertThat(handoff(key, 1, "WAITING_LOG", operator)).isEqualTo(403)
            mockMvc
                .get("/api/admin/notifications/deliveries?eventId=$EVENT_ID") {
                    cookie(sessionCookieForUser(SUPPORT_USER_ID))
                }.andExpect { jsonPath("$.items[0].handoff.ownerReason") { doesNotExist() } }
        } finally {
            jdbcTemplate.update("update platform_admins set role = 'OPERATOR' where user_id = ?", operator)
        }
        assertThat(handoff(key, 1, "OWNER_REVIEW", operator)).isEqualTo(200)
        reason("REQUESTED")
        assertThat(handoff(key, 2, "RELEASE", operator)).isEqualTo(200)
        reason("REQUESTED")
        assertThat(deliveryStatus()).isEqualTo("DEAD")
    }

    @Test
    fun `owner can recover an abandoned assignment but not change a different hold`() {
        seedFailedDelivery()
        hold(UUID.randomUUID().toString())
        val key = handoffField("key")
        assertThat(handoff(key, 0, "TAKE", "00000000-0000-0000-0000-000000000902")).isEqualTo(200)
        assertThat(handoffField("assignment")).isEqualTo("OTHER")
        assertThat(handoff(key, 1, "RELEASE")).isEqualTo(200)
        assertThat(handoff(key, 1, "RELEASE")).isEqualTo(409)
        assertThat(handoffField("assignment")).isEqualTo("FREE")
    }

    @Test
    fun `handoff keeps check evidence without changing the held mail or accepting a stale operator`() {
        seedFailedDelivery()
        val attempt = UUID.randomUUID().toString()
        hold(attempt)
        val key = handoffField("key")
        val operator = "00000000-0000-0000-0000-000000000902"
        assertUnassigned(1)
        assertThat(handoff(key, 0, "TAKE", SUPPORT_USER_ID)).isEqualTo(403)
        assertThat(handoff(key, 0, "TAKE", operator)).isEqualTo(200)
        assertThat(handoff(key, 0, "TAKE")).isEqualTo(409)
        assertUnassigned(0)
        assertThat(handoff(key, 1, "WAITING_LOG")).isEqualTo(409)
        assertThat(handoff(key, 1, "WAITING_LOG", operator)).isEqualTo(200)
        assertThat(handoff(key, 2, "RELEASE", operator)).isEqualTo(200)
        assertThat(handoffField("assignment")).isEqualTo("FREE")
        assertUnassigned(1)
        assertThat(handoff(key, 3, "TAKE")).isEqualTo(200)
        assertThat(handoffField("assignment")).isEqualTo("MINE")
        assertThat(handoffField("lastCheck")).isEqualTo("WAITING_LOG")
        assertThat(deliveryStatus()).isEqualTo("DEAD")
        assertThat(reconcile(attempt)).isEqualTo(200)
        assertThat(handoff(key, 4, "RELEASE")).isEqualTo(409)
    }

    private fun assertUnassigned(count: Int) {
        mockMvc
            .get("/api/admin/notifications/deliveries?unassignedOnly=true&eventId=$EVENT_ID&limit=1") {
                cookie(sessionCookieForUser(OWNER_USER_ID))
            }.andExpect {
                status { isOk() }
                jsonPath("$.items.length()") { value(count) }
            }
    }

    private fun handoffField(field: String): String =
        mockMvc
            .get("/api/admin/notifications/deliveries?heldOnly=true&eventId=$EVENT_ID") {
                cookie(sessionCookieForUser(OWNER_USER_ID))
            }.andExpect { status { isOk() } }
            .andReturn()
            .response
            .jsonPathValue("$.items[0].handoff.$field")

    @Test
    fun `only an owner can request record recovery and a missing dispatch conflicts`() {
        val path = "/api/admin/notifications/recover-record"
        val body =
            """
            {"clubId":"$CLUB_ID","eventId":"$EVENT_ID","manualDispatchId":"${UUID.randomUUID()}",
             "appCount":1,"emailCount":0}
            """.trimIndent()
        mockMvc
            .post(path) {
                contentType = MediaType.APPLICATION_JSON
                content = body
                cookie(sessionCookieForUser("00000000-0000-0000-0000-000000000902"))
            }.andExpect { status { isForbidden() } }
        mockMvc
            .post(path) {
                contentType = MediaType.APPLICATION_JSON
                content = body
                cookie(sessionCookieForUser(OWNER_USER_ID))
            }.andExpect { status { isConflict() } }
    }

    private fun handoff(
        key: String,
        version: Int,
        action: String,
        user: String = OWNER_USER_ID,
    ) = mockMvc
        .post("/api/admin/notifications/handoff") {
            contentType = MediaType.APPLICATION_JSON
            content =
                """
                {"clubId":"$CLUB_ID","eventId":"$EVENT_ID","deliveryId":"$DELIVERY_ID",
                 "key":"$key","version":$version,"action":"$action"}
                """.trimIndent()
            cookie(sessionCookieForUser(user))
        }.andReturn()
        .response
        .status

    @Test
    fun `oldest hold leads the cursor even when it has no attempt number`() {
        seedFailedDelivery()
        hold(UUID.randomUUID().toString())
        seedFailedDelivery(OTHER_EVENT, OTHER_DELIVERY)
        jdbcTemplate.update(
            """
            update notification_deliveries set last_error = 'MAIL_AMBIGUOUS', updated_at = utc_timestamp(6) - interval 25 hour
            where id = ?
            """.trimIndent(),
            OTHER_DELIVERY,
        )
        mockMvc
            .get("/api/admin/notifications/snapshot") { cookie(sessionCookieForUser(OWNER_USER_ID)) }
            .andExpect {
                status { isOk() }
                jsonPath("$.deliverySummary.held") { value(2) }
                jsonPath("$.deliverySummary.heldOverDay") { value(1) }
            }
        val path = "/api/admin/notifications/deliveries?heldOnly=true&limit=1"
        val cursor =
            mockMvc
                .get(path) { cookie(sessionCookieForUser(OWNER_USER_ID)) }
                .andExpect {
                    status { isOk() }
                    jsonPath("$.items[0].deliveryId") { value(OTHER_DELIVERY) }
                    jsonPath("$.items[0].heldMinutes") { value(1500) }
                    jsonPath("$.items[0].attemptSuffix") { doesNotExist() }
                }.andReturn()
                .response
                .jsonPathValue<String>("$.nextCursor")
        mockMvc
            .get("$path&cursor=$cursor") { cookie(sessionCookieForUser(OWNER_USER_ID)) }
            .andExpect {
                status { isOk() }
                jsonPath("$.items[0].deliveryId") { value(DELIVERY_ID) }
                jsonPath("$.nextCursor") { doesNotExist() }
            }
    }

    @Test
    fun `held mail filter runs before paging and clears a resolved attempt`() {
        seedFailedDelivery()
        val attempt = UUID.randomUUID().toString()
        hold(attempt)
        seedFailedDelivery(OTHER_EVENT, OTHER_DELIVERY)
        val path = "/api/admin/notifications/deliveries?heldOnly=true&limit=1"
        mockMvc
            .get(path) { cookie(sessionCookieForUser(OWNER_USER_ID)) }
            .andExpect {
                status { isOk() }
                jsonPath("$.items[0].deliveryId") { value(DELIVERY_ID) }
                jsonPath("$.nextCursor") { doesNotExist() }
            }
        assertThat(reconcile(attempt)).isEqualTo(200)
        mockMvc
            .get(path) { cookie(sessionCookieForUser(OWNER_USER_ID)) }
            .andExpect {
                status { isOk() }
                jsonPath("$.items") { isEmpty() }
            }
    }

    @Test
    fun `only the owner can settle a single held attempt with matching provider evidence`() {
        seedFailedDelivery()
        val attempt = UUID.randomUUID().toString()
        assertThat(reconcile(attempt)).isEqualTo(409)
        hold(attempt)
        assertThat(reconcile(attempt, "UNKNOWN")).isEqualTo(400)
        assertThat(reconcile(attempt, user = SUPPORT_USER_ID)).isEqualTo(403)
        assertThat(reconcile(attempt, user = "00000000-0000-0000-0000-000000000902")).isEqualTo(403)
        assertThat(reconcile(attempt, club = OTHER_EVENT)).isEqualTo(409)
        assertThat(reconcile(attempt, event = OTHER_EVENT)).isEqualTo(409)
        assertThat(reconcile(attempt, delivery = OTHER_DELIVERY)).isEqualTo(409)
        assertThat(reconcile(UUID.randomUUID().toString())).isEqualTo(409)
        assertThat(deliveryStatus()).isEqualTo("DEAD")
        assertThat(reconcile(attempt)).isEqualTo(200)
        assertThat(reconcile(attempt, "REJECTED")).isEqualTo(409)
        assertThat(deliveryStatus()).isEqualTo("SENT")
        assertThat(
            jdbcTemplate.queryForObject(
                "select count(*) from platform_audit_events where event_type = 'ADMIN_MAIL_RECONCILED' and metadata_json->>'$.attemptId' = ?",
                Int::class.java,
                attempt,
            ),
        ).isOne()
    }

    @Test
    fun `final refusal needs separate recovery and never sends automatically`() {
        seedFailedDelivery()
        val attempt = UUID.randomUUID().toString()
        hold(attempt)
        assertThat(reconcile(attempt, "REJECTED")).isEqualTo(200)
        assertThat(reconcile(attempt)).isEqualTo(409)
        assertThat(deliveryStatus()).isEqualTo("DEAD")
        assertThat(
            jdbcTemplate.queryForObject("select last_error from notification_deliveries where id = ?", String::class.java, DELIVERY_ID),
        ).isEqualTo("MAIL_PERMANENT")
    }

    @Test
    fun `audit failure rolls back and simultaneous opposing decisions cannot both commit`() {
        seedFailedDelivery()
        val attempt = UUID.randomUUID()
        hold(attempt.toString())
        val command =
            MailReconciliation(
                UUID.fromString(CLUB_ID),
                UUID.fromString(EVENT_ID),
                UUID.fromString(DELIVERY_ID),
                attempt,
                ProviderDecision.ACCEPTED,
            )
        val owner = CurrentPlatformAdmin(UUID.fromString(OWNER_USER_ID), "owner@example.test", PlatformAdminRole.OWNER)
        assertThatThrownBy { reconciliation.reconcile(owner.copy(userId = UUID.randomUUID()), command) }
            .isInstanceOf(DataIntegrityViolationException::class.java)
        assertThat(deliveryStatus()).isEqualTo("DEAD")
        val barrier = CyclicBarrier(2)
        Executors.newFixedThreadPool(2).use { pool ->
            val results =
                listOf(ProviderDecision.ACCEPTED, ProviderDecision.REJECTED).map { decision ->
                    pool.submit<Boolean> {
                        barrier.await(10, TimeUnit.SECONDS)
                        try {
                            reconciliation.reconcile(owner, command.copy(decision = decision))
                            true
                        } catch (_: NotificationApplicationException) {
                            false
                        }
                    }
                }
            assertThat(results.map { it.get(15, TimeUnit.SECONDS) }).containsExactlyInAnyOrder(true, false)
        }
        val result =
            jdbcTemplate.queryForObject(
                "select concat(status, ':', smtp_decision) from notification_deliveries where id = ?",
                String::class.java,
                DELIVERY_ID,
            )
        assertThat(result).isIn("SENT:ACCEPTED", "DEAD:REJECTED")
    }

    @Test
    fun `reopen preserves the audit and invalidates earlier attempts to decide`() {
        seedFailedDelivery()
        val attempt = UUID.randomUUID().toString()
        hold(attempt)
        val initialKey = handoffField("key")
        assertThat(handoff(initialKey, 0, "TAKE")).isEqualTo(200)
        assertThat(reconcile(attempt)).isEqualTo(200)
        val first = reviewId()
        assertThat(correct(attempt, first, "REJECTED")).isEqualTo(409)
        assertThat(correct(attempt, first, "ACCEPTED", SUPPORT_USER_ID)).isEqualTo(403)
        assertThat(correct(attempt, first, "ACCEPTED")).isEqualTo(200)
        assertThat(deliveryStatus()).isEqualTo("DEAD")
        assertThat(reconcile(attempt)).isEqualTo(409)
        assertThat(correct(attempt, first, "ACCEPTED")).isEqualTo(409)
        val held = reviewId()
        assertThat(handoffField("key")).isNotEqualTo(initialKey)
        assertThat(handoffField("assignment")).isEqualTo("FREE")
        assertThat(handoff(initialKey, 0, "TAKE")).isEqualTo(409)
        assertThat(held).isNotEqualTo(first)
        assertThat(decideAgain(attempt, held)).isEqualTo(200)
        assertThat(decideAgain(attempt, held)).isEqualTo(409)
        assertThat(correct(attempt, reviewId(), "REJECTED")).isEqualTo(200)
        assertThat(decideAgain(attempt, reviewId())).isEqualTo(200)
        val rejected = reviewId()
        val preview = previewEvent()
        confirmReplay(preview)
        assertThat(correct(attempt, rejected, "REJECTED")).isEqualTo(409)
        assertThat(deliveryStatus()).isEqualTo("PENDING")
        assertThat(
            jdbcTemplate.queryForObject(
                "select count(*) from platform_audit_events where event_type = 'ADMIN_MAIL_RECONCILED' and metadata_json->>'$.attemptId' = ?",
                Int::class.java,
                attempt,
            ),
        ).isEqualTo(5)
    }

    private fun reviewId() =
        requireNotNull(
            jdbcTemplate.queryForObject("select smtp_review_id from notification_deliveries where id = ?", String::class.java, DELIVERY_ID),
        )

    private fun correct(
        attempt: String,
        review: String,
        previous: String,
        user: String = OWNER_USER_ID,
    ) = postDecision(attempt, user, """"decision":"REOPEN","reviewId":"$review","previousDecision":"$previous","reason":"MISREAD"""")

    private fun decideAgain(
        attempt: String,
        review: String,
    ) = postDecision(attempt, OWNER_USER_ID, """"decision":"REJECTED","reviewId":"$review"""")

    private fun postDecision(
        attempt: String,
        user: String,
        fields: String,
    ) = mockMvc
        .post("/api/admin/notifications/reconcile") {
            contentType = MediaType.APPLICATION_JSON
            content =
                """
                {"clubId":"$CLUB_ID","eventId":"$EVENT_ID","deliveryId":"$DELIVERY_ID","attemptId":"$attempt",$fields}
                """.trimIndent()
            cookie(sessionCookieForUser(user))
        }.andReturn()
        .response.status

    private fun hold(attempt: String) {
        jdbcTemplate.update(
            "update notification_deliveries set last_error = 'MAIL_AMBIGUOUS', smtp_attempt_id = ? where id = ?",
            attempt,
            DELIVERY_ID,
        )
    }

    private fun reconcile(
        attempt: String,
        decision: String = "ACCEPTED",
        user: String = OWNER_USER_ID,
        club: String = CLUB_ID,
        event: String = EVENT_ID,
        delivery: String = DELIVERY_ID,
    ): Int =
        mockMvc
            .post("/api/admin/notifications/reconcile") {
                contentType = MediaType.APPLICATION_JSON
                content =
                    """
                    {"clubId":"$club","eventId":"$event","deliveryId":"$delivery","attemptId":"$attempt","decision":"$decision"}
                    """.trimIndent()
                cookie(sessionCookieForUser(user))
            }.andReturn()
            .response.status

    private fun seedFailedDelivery(
        eventId: String = EVENT_ID,
        deliveryId: String = DELIVERY_ID,
    ) {
        jdbcTemplate.update(
            """
            insert into notification_event_outbox (
              id, club_id, event_type, aggregate_type, aggregate_id, payload_json, status,
              kafka_key, attempt_count, last_error, dedupe_key, created_at, updated_at
            )
            values (?, ?, 'SESSION_REMINDER_DUE', 'SESSION', ?, json_object('sessionId', ?), 'FAILED', ?, 1,
                    'SMTP 550 token=abc member1@example.com SQLSTATE 42S02', ?, utc_timestamp(6), utc_timestamp(6))
            """.trimIndent(),
            eventId,
            CLUB_ID,
            SESSION_ID,
            SESSION_ID,
            CLUB_ID,
            "admin-notification-controller-$eventId",
        )
        jdbcTemplate.update(
            """
            insert into notification_deliveries (
              id, event_id, club_id, recipient_membership_id, channel, status, dedupe_key,
              attempt_count, last_error, created_at, updated_at
            )
            values (?, ?, ?, ?, 'EMAIL', 'DEAD', ?, 2, 'MAIL_PERMANENT', utc_timestamp(6), utc_timestamp(6))
            """.trimIndent(),
            deliveryId,
            eventId,
            CLUB_ID,
            MEMBER_ID,
            "admin-notification-controller-delivery-$deliveryId",
        )
    }

    private fun deliveryStatus(deliveryId: String = DELIVERY_ID): String =
        jdbcTemplate.queryForObject(
            "select status from notification_deliveries where id = ?",
            String::class.java,
            deliveryId,
        ) ?: ""

    private fun sessionCookieForUser(userId: String): Cookie {
        val issuedSession =
            authSessionService.issueSession(
                userId = UUID.fromString(userId).toString(),
                userAgent = "PlatformAdminNotificationControllerTest",
                ipAddress = "127.0.0.1",
            )
        createdSessionTokenHashes += issuedSession.storedTokenHash
        return Cookie(AuthSessionService.COOKIE_NAME, issuedSession.rawToken)
    }

    companion object {
        private const val OWNER_USER_ID = "00000000-0000-0000-0000-000000000901"
        private const val SUPPORT_USER_ID = "00000000-0000-0000-0000-000000000903"
        private const val CLUB_ID = "00000000-0000-0000-0000-000000000001"
        private const val MEMBER_ID = "00000000-0000-0000-0000-000000000202"
        private const val SESSION_ID = "00000000-0000-0000-0000-000000000301"
        private const val OTHER_EVENT = "00000000-0000-0000-0000-000000007802"
        private const val OTHER_DELIVERY = "00000000-0000-0000-0000-000000007902"
        private const val EVENT_ID = "00000000-0000-0000-0000-000000007801"
        private const val DELIVERY_ID = "00000000-0000-0000-0000-000000007901"
    }
}

private data class ReplayPreviewIds(
    val previewId: String,
    val selectionHash: String,
)

private inline fun <reified T> MockHttpServletResponse.jsonPathValue(expression: String): T =
    com.jayway.jsonpath.JsonPath
        .read(contentAsString, expression)
