package com.readmates.notification.api

import com.readmates.notification.application.port.out.NotificationDeliveryClaimPort
import com.readmates.notification.application.port.out.NotificationDeliveryPlanningPort
import com.readmates.notification.application.port.out.NotificationEventOutboxPort
import com.readmates.notification.domain.NotificationChannel
import com.readmates.notification.domain.NotificationDeliveryStatus
import com.readmates.support.ReadmatesDbIntegrationTest
import com.readmates.support.ReadmatesMySqlIntegrationTestSupport
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.MediaType
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import org.springframework.transaction.annotation.Transactional
import tools.jackson.databind.ObjectMapper
import java.time.Clock
import java.time.LocalDate
import java.time.ZoneId
import java.util.UUID

@ReadmatesDbIntegrationTest
@AutoConfigureMockMvc
@Transactional
class RsvpPendingNotificationDbTest(
    @param:Autowired private val mvc: MockMvc,
    @param:Autowired private val db: JdbcTemplate,
    @param:Autowired private val mapper: ObjectMapper,
    @param:Autowired private val clock: Clock,
    @param:Autowired private val planner: NotificationDeliveryPlanningPort,
    @param:Autowired private val claims: NotificationDeliveryClaimPort,
    @param:Autowired private val outbox: NotificationEventOutboxPort,
) : ReadmatesMySqlIntegrationTestSupport() {
    private val club = "00000000-0000-0000-0000-000000000001"
    private val host = "00000000-0000-0000-0000-000000000201"
    private val reader = "00000000-0000-0000-0000-000000000202"
    private val sessionId = "00000000-0000-0000-0000-000000000301"
    private val path = "/api/host/notifications/manual"
    private val tomorrow = LocalDate.now(clock.withZone(ZoneId.of("Asia/Seoul"))).plusDays(1)
    private lateinit var revision: String

    @BeforeEach
    fun setup() {
        db.update("update sessions set state='OPEN', visibility='MEMBER', session_date=? where id=?", tomorrow, sessionId)
        db.update(
            """
            insert into club_notification_policies (club_id, session_reminder_enabled, updated_by_membership_id)
            values (?,false,?) on duplicate key update session_reminder_enabled=false
            """.trimIndent(),
            club,
            host,
        )
        db.update(
            """
            insert into notification_preferences (membership_id,club_id,email_enabled,session_reminder_due_enabled)
            values (?,?,true,true) on duplicate key update email_enabled=true, session_reminder_due_enabled=true
            """.trimIndent(),
            reader,
            club,
        )
        pending(reader)
        revision = reminder().get("contentRevision").asString()
    }

    @Test
    fun `only open session reminders allow pending audience and ids cannot be edited`() {
        assertThat(reminder().get("allowedAudiences").toString()).contains("RSVP_PENDING")
        listOf("includedMembershipIds", "selectedMembershipIds", "excludedMembershipIds").forEach {
            request(extra = ""","$it":["$host"]""", statusCode = 422, code = "SELECTION_INVALID")
        }
        val id = preview()
        db.update("update sessions set state='DRAFT' where id=?", sessionId)
        assertThat(reminder().get("allowedAudiences").toString()).doesNotContain("RSVP_PENDING")
        request(id, 409, "STATE_INVALID")
        request(statusCode = 409, code = "STATE_INVALID")
    }

    @Test
    fun `snapshot is restricted to pending participants and can only be consumed once`() {
        val response = request()
        assertThat(response.at("/audience/finalTargetCount").asInt()).isEqualTo(1)
        assertThat(response.at("/channels/emailEligibleCount").asInt()).isEqualTo(1)
        val id = response.get("previewId").asString()
        val event = request(id).get("eventId").asString()
        assertThat(request(id).get("eventId").asString()).isEqualTo(event)
        val payload = db.queryForObject("select payload_json from notification_event_outbox where id=?", String::class.java, event)
        val dispatch = mapper.readTree(payload).at("/manualDispatch")
        listOf("targetMembershipIds", "emailMembershipIds", "inAppMembershipIds").forEach {
            assertThat(dispatch.get(it).toList().map { id -> id.asString() }).containsExactly(reader)
        }
    }

    @Test
    fun `preview inbox and outbound email ask for RSVP without implying the meeting is tomorrow`() {
        val preview = request()
        val template = preview.get("template")
        assertThat(template.get("label").asString()).isEqualTo("참석 의사 미응답자 공지")
        val subject = template.get("subject").asString()
        val summary = template.get("bodyPreview").asString()
        assertThat(subject).contains("함께하시나요?").doesNotContain("내일")
        assertThat(summary).contains("참석할 수 있는지").doesNotContain("내일")
        val event = request(preview.get("previewId").asString()).get("eventId").asString()
        val message = requireNotNull(outbox.loadMessage(UUID.fromString(event)))
        val email = planner.persistPlannedDeliveries(message).single { it.channel == NotificationChannel.EMAIL }
        val outbound = requireNotNull(claims.claimEmailDelivery(email.id))
        assertThat(outbound.subject).isEqualTo(subject)
        assertThat(outbound.bodyText).contains(summary).doesNotContain("내일")
        assertThat(outbound.bodyHtml).contains(summary).doesNotContain("내일")
        val inbox = db.queryForMap("select title, body, deep_link_path from member_notifications where event_id=?", event)
        assertThat(inbox["title"]).isEqualTo(subject)
        assertThat(inbox["body"]).isEqualTo(summary)
        assertThat(inbox["deep_link_path"].toString()).endsWith("/session/current")
    }

    @Test
    fun `delivery never adds new pending recipients and skips email after opt out`() {
        val event = request(preview()).get("eventId").asString()
        val message = requireNotNull(outbox.loadMessage(UUID.fromString(event)))
        db.update("update notification_preferences set email_enabled=false where membership_id=?", reader)
        db.update("update session_participants set rsvp_status='NO_RESPONSE' where session_id=?", sessionId)
        val deliveries = planner.persistPlannedDeliveries(message)
        assertThat(deliveries.map { it.recipientMembershipId.toString() }.toSet()).isEqualTo(setOf(reader))
        assertThat(deliveries.single { it.channel == NotificationChannel.EMAIL }.status)
            .isEqualTo(NotificationDeliveryStatus.SKIPPED)
        assertThat(deliveries.single { it.channel == NotificationChannel.IN_APP }.status)
            .isEqualTo(NotificationDeliveryStatus.SENT)
    }

    @Test
    fun `delivery stops when the original recipient responds`() {
        val event = request(preview()).get("eventId").asString()
        val message = requireNotNull(outbox.loadMessage(UUID.fromString(event)))
        pending(host)
        assertThat(planner.persistPlannedDeliveries(message)).isEmpty()
    }

    @Test
    fun `queued email is skipped if RSVP changes before a worker claims it`() {
        val event = request(preview()).get("eventId").asString()
        val message = requireNotNull(outbox.loadMessage(UUID.fromString(event)))
        val email = planner.persistPlannedDeliveries(message).single { it.channel == NotificationChannel.EMAIL }
        assertThat(email.status).isEqualTo(NotificationDeliveryStatus.PENDING)
        pending(host)
        assertThat(claims.claimEmailDelivery(email.id)).isNull()
        val status = db.queryForObject("select status from notification_deliveries where id=?", String::class.java, email.id.toString())
        assertThat(status).isEqualTo("SKIPPED")
    }

    @Test
    fun `replacement of a recipient or channel preference requires fresh preview`() {
        val id = preview()
        pending(host)
        request(id, 409, "RECIPIENTS_CHANGED")
        pending(reader)
        db.update("update notification_preferences set session_reminder_due_enabled=false where membership_id=?", reader)
        request(id, 409, "RECIPIENTS_CHANGED")
        val response = request()
        assertThat(response.at("/channels/emailEligibleCount").asInt()).isZero()
        assertThat(response.at("/channels/inAppEligibleCount").asInt()).isEqualTo(1)
        db.update("update session_participants set rsvp_status='GOING' where session_id=?", sessionId)
        request(statusCode = 422, code = "AUDIENCE_EMPTY")
    }

    @Test
    fun `automatic reminders scheduled or requested today and missing policy veto dispatch`() {
        val id = preview()
        db.update("update club_notification_policies set session_reminder_enabled=true where club_id=?", club)
        request(id, 409, "REMINDER_DUPLICATE")
        request(statusCode = 409, code = "REMINDER_DUPLICATE")
        db.update("update club_notification_policies set session_reminder_enabled=false where club_id=?", club)
        db.update(
            """
            insert into notification_event_outbox
             (id, club_id, event_type, aggregate_type, aggregate_id, payload_json, kafka_key, dedupe_key)
            values (uuid(), ?, 'SESSION_REMINDER_DUE', 'SESSION', ?, '{}', ?, ?)
            """.trimIndent(),
            club,
            sessionId,
            club,
            "session-reminder:$tomorrow:$sessionId",
        )
        request(id, 409, "REMINDER_DUPLICATE")
        db.update("delete from club_notification_policies where club_id=?", club)
        request(statusCode = 409, code = "POLICY_UNAVAILABLE")
        request(id, 409, "POLICY_UNAVAILABLE")
    }

    private fun pending(membership: String) {
        db.update(
            """
            update session_participants
            set rsvp_status=if(membership_id=?, 'NO_RESPONSE', 'GOING')
            where session_id=?
            """.trimIndent(),
            membership,
            sessionId,
        )
    }

    private fun reminder() =
        mapper
            .readTree(
                mvc
                    .get("$path/options") {
                        with(user("host@example.com"))
                        param("sessionId", sessionId)
                    }.andExpect { status { isOk() } }
                    .andReturn()
                    .response.contentAsString,
            ).get("templates")
            .first { it.get("eventType").asString() == "SESSION_REMINDER_DUE" }

    private fun preview() = request().get("previewId").asString()

    private fun request(
        previewId: String? = null,
        statusCode: Int = 200,
        code: String? = null,
        extra: String = "",
    ): tools.jackson.databind.JsonNode {
        val previewField = previewId?.let { """"previewId":"$it",""" }.orEmpty()
        val payload =
            """
            {$previewField "sessionId":"$sessionId","eventType":"SESSION_REMINDER_DUE",
            "contentRevision":"$revision","audience":"RSVP_PENDING","requestedChannels":"BOTH"$extra}
            """.trimIndent()
        val response =
            mvc
                .post(if (previewId == null) "$path/preview" else path) {
                    with(user("host@example.com"))
                    contentType = MediaType.APPLICATION_JSON
                    content = payload
                }.andExpect { status { isEqualTo(statusCode) } }
                .andReturn()
                .response.contentAsString
        if (code != null) assertThat(response).contains("MANUAL_NOTIFICATION_$code")
        return mapper.readTree(response)
    }
}
