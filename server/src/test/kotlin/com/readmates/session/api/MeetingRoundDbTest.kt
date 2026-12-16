package com.readmates.session.api

import com.readmates.auth.application.port.out.MemberLifecycleStorePort
import com.readmates.support.ReadmatesDbIntegrationTest
import com.readmates.support.ReadmatesMySqlIntegrationTestSupport
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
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
import org.springframework.test.web.servlet.put
import org.springframework.transaction.support.TransactionTemplate
import java.util.UUID
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit

@ReadmatesDbIntegrationTest
@AutoConfigureMockMvc
class MeetingRoundDbTest(
    @param:Autowired private val mvc: MockMvc,
    @param:Autowired private val db: JdbcTemplate,
    @param:Autowired private val members: MemberLifecycleStorePort,
    @param:Autowired private val transaction: TransactionTemplate,
) : ReadmatesMySqlIntegrationTestSupport() {
    private val sessionId = UUID.randomUUID()
    private val club = UUID.fromString("00000000-0000-0000-0000-000000000001")
    private val reader = UUID.fromString("00000000-0000-0000-0000-000000000202")
    private val hostId = UUID.fromString("00000000-0000-0000-0000-000000000201")
    private val first = UUID.randomUUID()
    private val second = UUID.randomUUID()
    private val hostPath = "/api/host/sessions/$sessionId/round"
    private val participantPath = "/api/sessions/$sessionId/round"
    private val email = "member1@example.com"
    private val host = "host@example.com"

    @BeforeEach
    fun prepare() {
        db.update(
            """
            insert into sessions (id,club_id,number,title,book_title,book_author,session_date,
              start_time,end_time,location_label,question_deadline_at,state)
            values (?,?,911,'질문을 나누는 자리','책','저자','2026-12-10','19:00','20:00','서재',utc_timestamp(6),'OPEN')
            """.trimIndent(),
            sessionId.toString(),
            club.toString(),
        )
        members.addToCurrentSession(club, sessionId, reader)
        members.addToCurrentSession(club, sessionId, hostId)
    }

    @AfterEach
    fun cleanUp() {
        listOf("questions", "session_participants").forEach {
            db.update("delete from $it where session_id = ?", sessionId.toString())
        }
        db.update("delete from sessions where id = ?", sessionId.toString())
    }

    @Test
    fun `only active participants may read live questions and only participating hosts may operate`() {
        hostGet().andExpect {
            status { isOk() }
            jsonPath("$.phase") { value("READY") }
            jsonPath("$.version") { value(0) }
            jsonPath("$.questions") { isEmpty() }
        }
        send("START", 0).andExpect { status { isConflict() } }
        insertQuestions()
        mvc.get(participantPath).andExpect { status { isUnauthorized() } }
        mvc.get(participantPath) { with(user("member5@example.com")) }.andExpect { status { isForbidden() } }
        mvc.get(hostPath) { with(user(email)) }.andExpect { status { isForbidden() } }
        send("START", 0, actor = email).andExpect { status { isForbidden() } }
        participant().andExpect { jsonPath("$.current") { doesNotExist() } }
        send("START", 0).andExpect {
            status { isOk() }
            jsonPath("$.phase") { value("LIVE") }
            jsonPath("$.current.questionId") { value(first.toString()) }
            jsonPath("$.questions[0].status") { value("PENDING") }
        }
        participant().andExpect {
            status { isOk() }
            header { string("Cache-Control", "private, no-store") }
            jsonPath("$.length()") { value(4) }
            jsonPath("$.questions") { doesNotHaveJsonPath() }
            jsonPath("$.current.length()") { value(6) }
            jsonPath("$.current.draftThought") { value("이미 함께 나눈 생각") }
            jsonPath("$.current.text") { value("같은 문장") }
        }
        transaction.executeWithoutResult { members.markRemovedFromCurrentSession(club, sessionId, hostId) }
        send("END", 1).andExpect { status { isForbidden() } }
        hostGet().andExpect { status { isForbidden() } }
    }

    @Test
    fun `commands advance once and ending never closes the meeting`() {
        insertQuestions()
        send("START", 0).andExpect { status { isOk() } }
        val request = UUID.randomUUID()
        repeat(2) {
            send("DEFER", 1, first, request).andExpect {
                status { isOk() }
                jsonPath("$.version") { value(2) }
                jsonPath("$.current.questionId") { value(second.toString()) }
                jsonPath("$.questions[0].status") { value("DEFERRED") }
            }
        }
        send("DISCUSS", 1, first, request).andExpect { status { isConflict() } }
        send("DISCUSS", 1, second).andExpect { status { isConflict() } }
        send("DISCUSS", 2, first).andExpect { status { isConflict() } }
        send("DISCUSS", 2, second).andExpect { jsonPath("$.version") { value(3) } }
        send("SELECT", 3, first).andExpect { jsonPath("$.current.questionId") { value(first.toString()) } }
        send("RESET", 4, first).andExpect { jsonPath("$.questions[0].status") { value("PENDING") } }
        send("END", 5).andExpect {
            status { isOk() }
            jsonPath("$.phase") { value("ENDED") }
            jsonPath("$.current") { doesNotExist() }
        }
        send("SELECT", 6, first).andExpect { status { isConflict() } }
        send("RESUME", 6).andExpect { jsonPath("$.phase") { value("LIVE") } }
        assertThat(db.queryForObject("select state from sessions where id=?", String::class.java, sessionId.toString())).isEqualTo("OPEN")
    }

    @Test
    fun `author edits reset matching items and removals clear the live text on both surfaces`() {
        insertQuestions()
        send("START", 0).andExpect { status { isOk() } }
        send("DISCUSS", 1, first).andExpect { status { isOk() } }
        mvc
            .put("/api/sessions/current/questions") {
                with(user(email))
                contentType = MediaType.APPLICATION_JSON
                content = """{"sessionId":"$sessionId","submissionVersion":0,"questions":[{"questionId":"$first","text":"새 문장"}]}"""
            }.andExpect { status { isOk() } }
        hostGet().andExpect {
            jsonPath("$.version") { value(3) }
            jsonPath("$.questions.length()") { value(1) }
            jsonPath("$.questions[0].status") { value("PENDING") }
            jsonPath("$.current.questionVersion") { value(2) }
            jsonPath("$.current.text") { value("새 문장") }
        }
        send("DISCUSS", 3, first).andExpect { status { isConflict() } }
        transaction.executeWithoutResult { members.markRemovedFromCurrentSession(club, sessionId, reader) }
        participant().andExpect { status { isForbidden() } }
        hostGet().andExpect {
            jsonPath("$.current") { doesNotExist() }
            jsonPath("$.questions") { isEmpty() }
        }
        assertThat(count("meeting_round_items")).isZero()
    }

    @Test
    fun `concurrent hosts cannot both advance one version and close clears all receipts`() {
        insertQuestions()
        send("START", 0).andExpect { status { isOk() } }
        val attempts =
            listOf("DISCUSS", "DEFER").map { action ->
                CompletableFuture.supplyAsync { send(action, 1, first).andReturn().response.status }
            }
        assertThat(attempts.map { it.get(20, TimeUnit.SECONDS) }).containsExactlyInAnyOrder(200, 409)
        assertThat(count("meeting_round_commands")).isEqualTo(2)
        mvc.post("/api/host/sessions/$sessionId/close") { with(user(host)) }.andExpect { status { isOk() } }
        send("END", 2).andExpect { status { isForbidden() } }
        assertThat(count("meeting_rounds")).isZero()
        assertThat(count("meeting_round_items")).isZero()
        assertThat(count("meeting_round_commands")).isZero()
    }

    private fun count(table: String) =
        db.queryForObject("select count(*) from $table where session_id = ?", Int::class.java, sessionId.toString())

    private fun send(
        action: String,
        version: Int,
        question: UUID? = null,
        request: UUID = UUID.randomUUID(),
        actor: String = host,
    ) = mvc.post("$hostPath/commands") {
        with(user(actor))
        contentType = MediaType.APPLICATION_JSON
        val item = if (question == null) "" else ""","questionId":"$question","questionVersion":1"""
        content = """{"requestId":"$request","action":"$action","expectedVersion":$version$item}"""
    }

    private fun hostGet() = mvc.get(hostPath) { with(user(host)) }

    private fun participant() = mvc.get(participantPath) { with(user(email)) }

    private fun insertQuestions() {
        listOf(first, second).forEachIndexed { index, question ->
            db.update(
                """
                insert into questions (id, club_id, session_id, membership_id, priority, text, draft_thought)
                values (?, ?, ?, ?, ?, '같은 문장', '이미 함께 나눈 생각')
                """.trimIndent(),
                question.toString(),
                club.toString(),
                sessionId.toString(),
                reader.toString(),
                index + 1,
            )
        }
    }
}
