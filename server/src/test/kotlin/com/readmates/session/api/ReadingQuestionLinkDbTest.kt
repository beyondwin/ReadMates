package com.readmates.session.api

import com.readmates.support.ReadmatesDbIntegrationTest
import com.readmates.support.ReadmatesMySqlIntegrationTestSupport
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import org.springframework.transaction.annotation.Transactional
import tools.jackson.databind.JsonNode
import tools.jackson.databind.ObjectMapper

@ReadmatesDbIntegrationTest
@AutoConfigureMockMvc
@Transactional
class ReadingQuestionLinkDbTest(
    @param:Autowired private val mvc: MockMvc,
    @param:Autowired private val db: JdbcTemplate,
    @param:Autowired private val mapper: ObjectMapper,
) : ReadmatesMySqlIntegrationTestSupport() {
    private val session = "00000000-0000-0000-0000-000000000301"
    private val reader = "00000000-0000-0000-0000-000000000202"
    private val member = "member1@example.com"
    private val detailPath = "/api/archive/sessions/$session"

    @Test
    fun `identical texts keep distinct owner-only links across reading history and archive detail`() {
        db.update("update questions set text='같은 질문' where session_id=?", session)
        val ids =
            db
                .queryForList(
                    "select id from questions where session_id=? and membership_id=? order by priority,id",
                    String::class.java,
                    session,
                    reader,
                ).filterNotNull()
        assertThat(ids.size).isGreaterThan(1)
        val book = book()
        val entries = book.get("questionEntries").toList()
        assertThat(entries.map { it.get("questionId").asString() }).isEqualTo(ids)
        assertThat(entries.map { it.get("body").asString() }).isEqualTo(book.get("questions").toList().map { it.asString() })
        val detail = get(detailPath)
        for (field in listOf("myQuestions", "clubQuestions")) {
            val actual = detail.get(field).toList().mapNotNull { it.get("questionId")?.asString() }
            assertThat(actual.sorted()).isEqualTo(ids.sorted())
        }
        val other = get(detailPath, "host@example.com")
        ids.forEach { assertThat(other.toString()).doesNotContain(it) }
        val guest = mvc.get("/api/public/clubs/reading-sai/browse/archive/$session").andExpect { status { isOk() } }
        assertThat(guest.andReturn().response.contentAsString).doesNotContain("questionId", "questionEntries")
    }

    @Test
    fun `personal texts survive removal without navigable question keys`() {
        db.update("update session_participants set participation_status='REMOVED' where session_id=? and membership_id=?", session, reader)
        assertThat(book().get("questions").size()).isPositive()
        assertThat(book().has("questionEntries")).isFalse()
        assertThat(get(detailPath).toString()).doesNotContain("questionId")
    }

    @Test
    fun `viewers never receive question navigation metadata from their former membership`() {
        db.update("update memberships set status='VIEWER' where id=?", reader)
        assertThat(get(detailPath).toString()).doesNotContain("questionId")
        mvc.get("/api/me/reading") { with(user(member)) }.andExpect { status { isForbidden() } }
    }

    private fun book() = get("/api/me/reading").first { it.get("sessionId").asString() == session }

    private fun get(
        path: String,
        email: String = member,
    ): JsonNode {
        val result = mvc.get(path) { with(user(email)) }.andExpect { status { isOk() } }
        return mapper.readTree(result.andReturn().response.contentAsString)
    }
}
