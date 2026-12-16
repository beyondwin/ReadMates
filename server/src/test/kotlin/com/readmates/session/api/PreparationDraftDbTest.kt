package com.readmates.session.api

import com.readmates.auth.application.port.out.MemberLifecycleStorePort
import com.readmates.session.application.port.`in`.PreparationDraftUseCase
import com.readmates.support.ReadmatesDbIntegrationTest
import com.readmates.support.ReadmatesMySqlIntegrationTestSupport
import org.assertj.core.api.Assertions.assertThat
import org.hamcrest.Matchers.containsString
import org.hamcrest.Matchers.not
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
import org.springframework.transaction.annotation.Transactional
import java.util.UUID

@ReadmatesDbIntegrationTest
@AutoConfigureMockMvc
@Transactional
class PreparationDraftDbTest(
    @param:Autowired private val mvc: MockMvc,
    @param:Autowired private val db: JdbcTemplate,
    @param:Autowired private val drafts: PreparationDraftUseCase,
    @param:Autowired private val memberships: MemberLifecycleStorePort,
) : ReadmatesMySqlIntegrationTestSupport() {
    private val session = UUID.randomUUID()
    private val club = UUID.fromString("00000000-0000-0000-0000-000000000001")
    private val reader = UUID.fromString("00000000-0000-0000-0000-000000000202")
    private val root = "/api/sessions/$session/me/preparation-drafts"
    private val path = "$root/questions"
    private val email = "member1@example.com"
    private val host = "host@example.com"

    @BeforeEach
    fun prepare() {
        db.update(
            """
            insert into sessions (id,club_id,number,title,book_title,book_author,session_date,
              start_time,end_time,location_label,question_deadline_at,state)
            values (?,?,901,'모임','책','저자','2026-12-10','19:00','20:00','서재',utc_timestamp(6),'OPEN')
            """.trimIndent(),
            session.toString(),
            club.toString(),
        )
        memberships.addToCurrentSession(club, session, reader)
        memberships.addToCurrentSession(club, session, UUID.fromString("00000000-0000-0000-0000-000000000201"))
    }

    @Test
    fun `only the writer can restore ordered text including blanks and metadata omits content`() {
        val before = participantTimestamp()
        save().andExpect {
            status { isOk() }
            header { string("Cache-Control", "private, no-store") }
            jsonPath("$.draftVersion") { value(1) }
            jsonPath("$.submissionVersion") { value(0) }
        }
        assertThat(participantTimestamp()).isEqualTo(before)
        mvc.get(root) { with(user(email)) }.andExpect {
            status { isOk() }
            header { string("Cache-Control", "private, no-store") }
            jsonPath("$.updatedAt") { isString() }
            jsonPath("$.questions") { doesNotExist() }
            content { string(not(containsString("아직"))) }
        }
        mvc.get(path) { with(user(email)) }.andExpect {
            status { isOk() }
            jsonPath("$.questions[0].text") { value(" 아직 쓰는 중 ") }
            jsonPath("$.questions[1].text") { value("") }
        }
        mvc.get(path) { with(user(host)) }.andExpect {
            status { isOk() }
            jsonPath("$.questions") { isEmpty() }
            jsonPath("$.draftVersion") { value(0) }
        }
        mvc.get(path) { with(user("member5@example.com")) }.andExpect { status { isForbidden() } }
        mvc.get(path).andExpect { status { isUnauthorized() } }
        mvc.get("/api/sessions/current") { with(user(host)) }.andExpect {
            status { isOk() }
            content { string(not(containsString("아직"))) }
        }
    }

    @Test
    fun `delete consumes version and late or duplicate requests cannot restore a draft`() {
        save().andExpect { status { isOk() } }
        save().andExpect { status { isConflict() } }
        deleteDraft(0).andExpect { status { isConflict() } }
        deleteDraft(1).andExpect {
            status { isOk() }
            jsonPath("$.draftVersion") { value(2) }
        }
        save(1).andExpect { status { isConflict() } }
        save(2, 1).andExpect { status { isConflict() } }
        assertNoDraft()
        save(2).andExpect { status { isOk() } }
    }

    @Test
    fun `invalid input and references from other readers are rejected`() {
        val foreign = UUID.randomUUID()
        db.update(
            """
            insert into questions (id,club_id,session_id,membership_id,priority,text)
            values (?,?,?,'00000000-0000-0000-0000-000000000201',1,'다른 사람의 질문')
            """.trimIndent(),
            foreign.toString(),
            club.toString(),
            session.toString(),
        )
        save(rows = """{"questionId":"$foreign","text":"수정"}""").andExpect { status { isBadRequest() } }
        save(rows = List(6) { """{"text":""}""" }.joinToString(",")).andExpect { status { isBadRequest() } }
        save(rows = """{"text":"${"가".repeat(4001)}"}""").andExpect { status { isBadRequest() } }
        assertNoDraft()
    }

    @Test
    fun `removal and leaving discard drafts and rejoining invalidates old writes`() {
        save().andExpect { status { isOk() } }
        memberships.markRemovedFromCurrentSession(club, session, reader)
        assertNoDraft()
        mvc.get(path) { with(user(email)) }.andExpect { status { isForbidden() } }
        memberships.addToCurrentSession(club, session, reader)
        save(1).andExpect { status { isConflict() } }
        save(2).andExpect { status { isOk() } }
        assertThat(memberships.markMembershipLeft(club, reader)).isTrue()
        assertNoDraft()
    }

    @Test
    fun `closing a meeting erases drafts and rejects delayed writes`() {
        save().andExpect { status { isOk() } }
        mvc.post("/api/host/sessions/$session/close") { with(user(host)) }.andExpect { status { isOk() } }
        assertNoDraft()
        save(1).andExpect { status { isForbidden() } }
    }

    @Test
    fun `30 day limit is enforced even before scheduled cleanup`() {
        save().andExpect { status { isOk() } }
        ageDraft()
        mvc.get(path) { with(user(email)) }.andExpect {
            status { isOk() }
            jsonPath("$.questions") { isEmpty() }
            jsonPath("$.draftVersion") { value(2) }
        }
        assertNoDraft()
        save(1).andExpect { status { isConflict() } }
    }

    @Test
    fun `scheduled cleanup skips fresh drafts and consumes expired versions only once`() {
        save().andExpect { status { isOk() } }
        drafts.expireBatch()
        mvc.get(root) { with(user(email)) }.andExpect { jsonPath("$.updatedAt") { isString() } }
        ageDraft()
        drafts.expireBatch()
        drafts.expireBatch()
        assertNoDraft()
        save(2).andExpect { status { isOk() } }
    }

    @Test
    fun `submission consumes matching draft and rejects delayed autosave`() {
        save().andExpect { status { isOk() } }
        submit().andExpect {
            status { isOk() }
            jsonPath("$.submissionVersion") { value(1) }
            jsonPath("$.draftVersion") { value(2) }
        }
        assertNoDraft()
        save(1).andExpect { status { isConflict() } }
    }

    @Test
    fun `an expired draft cannot be submitted before the next scheduled sweep`() {
        save().andExpect { status { isOk() } }
        ageDraft()
        submit().andExpect { status { isConflict() } }
        assertThat(db.queryForList("select id from questions where session_id=?", session.toString())).isEmpty()
    }

    private fun submit() =
        mvc.put("/api/sessions/current/questions") {
            with(user(email))
            contentType = MediaType.APPLICATION_JSON
            val target = this@PreparationDraftDbTest.session
            content = """{"sessionId":"$target","submissionVersion":0,"draftVersion":1,"questions":[{"text":"등록한 질문"}]}"""
        }

    private fun ageDraft() {
        db.update("update preparation_drafts set updated_at=utc_timestamp(6)-interval 30 day where session_id=?", session.toString())
    }

    private fun save(
        version: Long = 0,
        submitted: Long = 0,
        rows: String = """{"text":" 아직 쓰는 중 "},{"text":""}""",
    ) = mvc.put(path) {
        with(user(email))
        contentType = MediaType.APPLICATION_JSON
        content = """{"draftVersion":$version,"submissionVersion":$submitted,"questions":[$rows]}"""
    }

    private fun deleteDraft(version: Long) = mvc.delete("$path?draftVersion=$version&submissionVersion=0") { with(user(email)) }

    private fun participantTimestamp() =
        db.queryForObject(
            "select updated_at from session_participants where session_id=? and membership_id=?",
            java.sql.Timestamp::class.java,
            session.toString(),
            reader.toString(),
        )

    private fun assertNoDraft() {
        assertThat(db.queryForList("select session_id from preparation_drafts where session_id=?", session.toString())).isEmpty()
    }
}
