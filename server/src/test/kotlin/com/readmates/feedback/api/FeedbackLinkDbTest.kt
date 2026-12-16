package com.readmates.feedback.api

import com.readmates.auth.application.port.out.MemberLifecycleStorePort
import com.readmates.feedback.application.port.`in`.FeedbackLinkUseCase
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
import org.springframework.test.web.servlet.delete
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import org.springframework.test.web.servlet.put
import org.springframework.transaction.annotation.Propagation
import org.springframework.transaction.annotation.Transactional
import tools.jackson.databind.JsonNode
import tools.jackson.databind.ObjectMapper
import java.util.UUID
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit

@ReadmatesDbIntegrationTest
@AutoConfigureMockMvc
@Transactional
class FeedbackLinkDbTest(
    @param:Autowired private val mvc: MockMvc,
    @param:Autowired private val db: JdbcTemplate,
    @param:Autowired private val mapper: ObjectMapper,
    @param:Autowired private val members: MemberLifecycleStorePort,
    @param:Autowired private val links: FeedbackLinkUseCase,
) : ReadmatesMySqlIntegrationTestSupport() {
    private val sessionId = "00000000-0000-0000-0000-000000000301"
    private val club = "00000000-0000-0000-0000-000000000001"
    private val reader = "00000000-0000-0000-0000-000000000202"
    private val hostId = "00000000-0000-0000-0000-000000000201"
    private val host = "host@example.com"
    private val member = "member1@example.com"
    private val absent = "member2@example.com"
    private val hostPath = "/api/host/sessions/$sessionId/feedback-links"
    private val minePath = "/api/me/feedback-links/$sessionId"
    private val docPath = "/api/sessions/$sessionId/feedback-document"
    private lateinit var version: String
    private lateinit var first: String
    private lateinit var second: String

    @BeforeEach
    fun setup() {
        val doc = getJson(docPath)
        version = doc.get("documentVersion").asString()
        first = doc.at("/participants/0/blockKey").asString()
        second = doc.at("/participants/1/blockKey").asString()
        assertThat(first).isNotEqualTo(second)
    }

    @Test
    fun `host can only propose a unique pair and cannot see the decision`() {
        val requestId = UUID.randomUUID()
        assertThat(getJson(minePath).get("link").isNull).isTrue()
        val board = propose(requestId)
        assertThat(board.get("occupiedBlockKeys").single().asString()).isEqualTo(second)
        assertThat(board.toString()).doesNotContain("PENDING", "ACCEPTED", "proposalId", "@")
        assertThat(propose(requestId)).isEqualTo(board)
        propose(target = hostId, expected = 409)
        propose(block = first, expected = 409)
        val mine = getJson(minePath)
        assertThat(mine.get("documentVersion").asString()).isEqualTo(version)
        assertThat(mine.at("/link/status").asString()).isEqualTo("PENDING")
        assertThat(mine.at("/link/blockKey").asString()).isEqualTo(second)
        assertThat(mine.at("/link/expiresAt").asString()).isNotBlank()
        assertThat(mine.toString()).doesNotContain(reader, hostId, "@")
        val id = mine.at("/link/proposalId").asString()
        val accepted = decide(id)
        assertThat(accepted.at("/link/status").asString()).isEqualTo("ACCEPTED")
        assertThat(accepted.at("/link/version").asInt()).isEqualTo(2)
        assertThat(decide(id)).isEqualTo(accepted)
        assertThat(getJson(hostPath, host)).isEqualTo(board)
        assertThat(getJson(minePath, host).get("link").isNull).isTrue()
        assertThat(getJson(docPath).toString()).doesNotContain("ACCEPTED", "proposalId", reader)
        withdraw(id, 1, 409)
        repeat(2) { withdraw(id, 2) }
        assertThat(getJson(minePath).get("link").isNull).isTrue()
        assertThat(getJson(docPath).at("/participants/1/blockKey").asString()).isEqualTo(second)
        propose(requestId, expected = 409)
        decide(id, expected = 409)
    }

    @Test
    fun `decline expiry and stale tabs never restore an old proposal`() {
        propose()
        val id = proposalId()
        repeat(2) { assertThat(decide(id, "DECLINE").get("link").isNull).isTrue() }
        propose(block = first)
        decide(id, expected = 409)
        val current = proposalId()
        db.update("update feedback_links set expires_at=utc_timestamp(6) where id=?", current)
        decide(current, expected = 409)
        assertThat(getJson(minePath).get("link").isNull).isTrue()
        propose(block = first)
        assertThat(proposalId()).isNotEqualTo(current)
    }

    @Test
    fun `document replacement never carries a link into the new version`() {
        propose()
        val id = proposalId()
        db.update(
            """
            insert into session_feedback_documents
              (id,club_id,session_id,version,source_text,file_name,content_type,file_size)
            select uuid(),club_id,session_id,version+1,source_text,file_name,content_type,file_size
            from session_feedback_documents where session_id=? order by version desc limit 1
            """.trimIndent(),
            sessionId,
        )
        val doc = getJson(docPath)
        assertThat(doc.get("documentVersion").asString()).isNotEqualTo(version)
        assertThat(doc.at("/participants/0/blockKey").asString()).isNotEqualTo(first)
        assertThat(getJson(minePath).get("link").isNull).isTrue()
        decide(id, expected = 409)
        propose(expected = 409)
        version = doc.get("documentVersion").asString()
        propose(block = first, expected = 409)
    }

    @Test
    fun `a host from a different club cannot see attendees or propose a link`() {
        val actor = "other.feedback@example.com"
        val account = UUID.randomUUID().toString()
        val outsider = UUID.randomUUID().toString()
        db.update(
            "insert into users (id,email,name,short_name,auth_provider) values (?,?,'다른 모임','다른','PASSWORD')",
            account,
            actor,
        )
        db.update(
            """
            insert into memberships (id,club_id,user_id,role,status,joined_at,short_name,avatar_key)
            values (?,'00000000-0000-0000-0000-000000000002',?,'HOST','ACTIVE',utc_timestamp(6),'다른','globe-notebook')
            """.trimIndent(),
            outsider,
            account,
        )
        mvc.get(hostPath) { with(user(actor)) }.andExpect { status { isNotFound() } }
        mvc
            .post(hostPath) {
                with(user(actor))
                contentType = MediaType.APPLICATION_JSON
                content = """{"requestId":"$account","documentVersion":"$version","blockKey":"$first","membershipId":"$reader"}"""
            }.andExpect { status { isNotFound() } }
        propose(target = outsider, expected = 409)
        assertThat(getJson(minePath).get("link").isNull).isTrue()
    }

    @Test
    fun `same names never determine the selected speaker`() {
        db.update(
            """
            update session_feedback_documents set source_text=regexp_replace(source_text,
            '### ([0-9]+)[.] [^\n]+','### $1. 같은이름') where session_id=?
            """.trimIndent(),
            sessionId,
        )
        val doc = getJson(docPath)
        version = doc.get("documentVersion").asString()
        first = doc.at("/participants/0/blockKey").asString()
        second = doc.at("/participants/1/blockKey").asString()
        assertThat(doc.at("/participants/0/name").asString()).isEqualTo(doc.at("/participants/1/name").asString())
        assertThat(getJson(minePath).get("link").isNull).isTrue()
        propose()
        assertThat(decide(proposalId()).at("/link/blockKey").asString()).isEqualTo(second).isNotEqualTo(first)
    }

    @Test
    fun `ineligible members can still read the original document but can never make decisions`() {
        mvc.get(minePath).andExpect { status { isUnauthorized() } }
        mvc.get(hostPath) { with(user(member)) }.andExpect { status { isForbidden() } }
        mvc.get(minePath) { with(user(absent)) }.andExpect { status { isForbidden() } }
        mvc.get(docPath) { with(user(absent)) }.andExpect { status { isOk() } }
        propose(target = "00000000-0000-0000-0000-000000000203", expected = 409)
        propose(target = UUID.randomUUID().toString(), expected = 409)
        propose()
        decide(proposalId(), actor = host, expected = 409)
        decide(proposalId())
        members.suspendActiveMember(UUID.fromString(club), UUID.fromString(reader))
        members.restoreSuspendedMember(UUID.fromString(club), UUID.fromString(reader))
        assertThat(getJson(minePath).get("link").isNull).isTrue()
        db.update("update sessions set state='OPEN' where id=?", sessionId)
        mvc.get(minePath) { with(user(member)) }.andExpect { status { isNotFound() } }
        propose(expected = 404)
    }

    @Test
    fun `expiry removes pending proposals without affecting accepted links or retaining speaker names`() {
        db.update("update users set name='redacted@example.com' where id=(select user_id from memberships where id=?)", reader)
        assertThat(getJson(hostPath, host).toString()).doesNotContain("@")
        propose()
        decide(proposalId())
        propose(target = hostId, block = first)
        db.update("update feedback_links set expires_at=utc_timestamp(6) where membership_id=? and session_id=?", hostId, sessionId)
        links.expireBatch()
        assertThat(db.queryForList("select membership_id from feedback_links where session_id=?", String::class.java, sessionId))
            .containsExactly(reader)
        assertThat(getJson(minePath).at("/link/status").asString()).isEqualTo("ACCEPTED")
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    fun `only one of two competing decisions succeeds`() {
        val copy = UUID.randomUUID().toString()
        db.update(
            """
            insert into session_feedback_documents
              (id,club_id,session_id,version,source_text,file_name,content_type,file_size)
            select ?,club_id,session_id,version+1,source_text,file_name,content_type,file_size
            from session_feedback_documents where session_id=? order by version desc limit 1
            """.trimIndent(),
            copy,
            sessionId,
        )
        try {
            setup()
            val requestId = UUID.randomUUID()
            val proposals = List(2) { CompletableFuture.supplyAsync { propose(requestId) } }
            assertThat(proposals.map { it.get(10, TimeUnit.SECONDS) }.distinct()).hasSize(1)
            val id = proposalId()
            val commands =
                listOf("ACCEPT", "DECLINE").map { action ->
                    CompletableFuture.supplyAsync {
                        val body = """{"documentVersion":"$version","proposalId":"$id","version":1,"decision":"$action"}"""
                        mvc
                            .put(minePath) {
                                with(user(member))
                                contentType = MediaType.APPLICATION_JSON
                                content = body
                            }.andReturn()
                            .response.status
                    }
                }
            assertThat(commands.map { it.get(10, TimeUnit.SECONDS) }).containsExactlyInAnyOrder(200, 409)
        } finally {
            db.update("delete from session_feedback_documents where id=?", copy)
        }
    }

    private fun proposalId() = getJson(minePath).at("/link/proposalId").asString()

    private fun getJson(
        path: String,
        actor: String = member,
    ): JsonNode {
        val result = mvc.get(path) { with(user(actor)) }.andExpect { status { isOk() } }
        if (path != docPath) result.andExpect { header { string("Cache-Control", "private, no-store") } }
        return mapper.readTree(result.andReturn().response.contentAsString)
    }

    private fun propose(
        requestId: UUID = UUID.randomUUID(),
        block: String = second,
        target: String = reader,
        expected: Int = 200,
    ): JsonNode {
        val payload = """{"requestId":"$requestId","documentVersion":"$version","blockKey":"$block","membershipId":"$target"}"""
        val result =
            mvc
                .post(hostPath) {
                    with(user(host))
                    contentType = MediaType.APPLICATION_JSON
                    content = payload
                }.andExpect { status { isEqualTo(expected) } }
        return mapper.readTree(result.andReturn().response.contentAsString)
    }

    private fun decide(
        id: String,
        action: String = "ACCEPT",
        actor: String = member,
        expected: Int = 200,
    ): JsonNode {
        val payload = """{"documentVersion":"$version","proposalId":"$id","version":1,"decision":"$action"}"""
        val result =
            mvc
                .put(minePath) {
                    with(user(actor))
                    contentType = MediaType.APPLICATION_JSON
                    content = payload
                }.andExpect { status { isEqualTo(expected) } }
        return mapper.readTree(result.andReturn().response.contentAsString)
    }

    private fun withdraw(
        id: String,
        revision: Int,
        expected: Int = 200,
    ) {
        mvc
            .delete(minePath) {
                with(user(member))
                param("documentVersion", version)
                param("proposalId", id)
                param("version", revision.toString())
            }.andExpect { status { isEqualTo(expected) } }
    }
}
