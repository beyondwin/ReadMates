package com.readmates.feedback.api

import com.readmates.feedback.application.model.ReflectionInterpretation
import com.readmates.feedback.application.port.out.ReflectionInsightPort
import com.readmates.support.ReadmatesDbIntegrationTest
import com.readmates.support.ReadmatesMySqlIntegrationTestSupport
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.mockito.Mockito
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.MediaType
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user
import org.springframework.test.context.bean.override.mockito.MockitoBean
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.delete
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import org.springframework.test.web.servlet.put
import org.springframework.transaction.annotation.Transactional
import tools.jackson.databind.JsonNode
import tools.jackson.databind.ObjectMapper
import java.util.UUID

@ReadmatesDbIntegrationTest
@AutoConfigureMockMvc
@Transactional
class PrivateReflectionDbTest(
    @param:Autowired private val mvc: MockMvc,
    @param:Autowired private val db: JdbcTemplate,
    @param:Autowired private val mapper: ObjectMapper,
) : ReadmatesMySqlIntegrationTestSupport() {
    private val path = "/api/me/reflections"
    private val member = "member1@example.com"
    private val host = "host@example.com"

    @MockitoBean
    private lateinit var model: ReflectionInsightPort

    @Test
    fun `only the two selected quotes go to the model after explicit consent`() {
        val a = link(1)
        val b = link(3)
        write(a, b, "회고는 분석하지 않아요")
        assertThat(read().path("analysisAvailable").asBoolean()).isFalse()
        insight(a, b, 503)
        Mockito.`when`(model.enabled).thenReturn(true)
        insight(a, b, 400, consent = false)
        insight(a, a, 400)
        insight(b, a, 400)
        insight(a, b, 409, actor = host)
        insight(a, link(5, false), 409)
        val sheet = read()
        assertThat(sheet.path("analysisAvailable").asBoolean()).isTrue()
        val first = sheet.at("/entries/1/quote").asString()
        val second = sheet.at("/entries/0/quote").asString()
        val answer = ReflectionInterpretation("두 발언", "두 모임의 발언을 함께 읽었어요.", first.take(10), second.take(10))
        Mockito.`when`(model.generate(first, second)).thenReturn(answer)
        val response = insight(a, b, 200)
        assertThat(response.get("title").asString()).isEqualTo(answer.title)
        assertThat(response.get("firstId").asString()).isEqualTo(a)
        assertThat(response.get("secondId").asString()).isEqualTo(b)
        assertThat(response.toString()).doesNotContain("회고는 분석하지", "membershipId", "bookTitle")
        assertThat(read().toString()).doesNotContain(answer.observation)
        Mockito.verify(model).generate(first, second)
    }

    @Test
    fun `withdrawal while the model is working suppresses its answer`() {
        val a = link(1)
        val b = link(3)
        Mockito.`when`(model.enabled).thenReturn(true)
        Mockito.`when`(model.generate(Mockito.anyString(), Mockito.anyString())).thenAnswer {
            db.update("delete from feedback_links where id=?", a)
            ReflectionInterpretation("폐기할 제목", "폐기할 비교 결과입니다.", "첫째", "둘째")
        }
        assertThat(insight(a, b, 409).toString()).doesNotContain("폐기할")
    }

    private fun insight(
        a: String,
        b: String,
        expected: Int,
        consent: Boolean = true,
        actor: String = member,
    ): JsonNode {
        val result =
            mvc
                .post("$path/insight") {
                    with(user(actor))
                    contentType = MediaType.APPLICATION_JSON
                    content = mapper.writeValueAsString(mapOf("firstId" to a, "secondId" to b, "consent" to consent))
                }.andExpect {
                    status { isEqualTo(expected) }
                    if (expected == 200) header { string("Cache-Control", "private, no-store") }
                }
        return mapper.readTree(result.andReturn().response.contentAsString)
    }

    @Test
    fun `only accepted links provide the personal excerpt`() {
        val id = link(1)
        link(3, false)
        val sheet = read()
        assertThat(sheet.get("entries").size()).isEqualTo(1)
        assertThat(sheet.at("/entries/0/linkId").asString()).isEqualTo(id)
        assertThat(sheet.at("/entries/0/quote").asString()).isNotBlank()
        assertThat(sheet.toString()).doesNotContain("membershipId", "blockKey", "sourceText", "speaker")
        assertThat(read(host).get("entries").size()).isZero()
    }

    @Test
    fun `a note belongs to an unordered pair and old tabs cannot replace or delete it`() {
        val a = link(1)
        val b = link(3)
        val sheet = write(a, b, "  어제와 다른 질문  ")
        assertThat(sheet.at("/entries/0/linkId").asString()).isEqualTo(b)
        assertThat(sheet.at("/notes/0/body").asString()).isEqualTo("어제와 다른 질문")
        val original = sheet.at("/notes/0/version").asString()
        write(b, a, "다른 창", expected = 409)
        val updated = write(b, a, "다시 읽기", original)
        val revision = updated.at("/notes/0/version").asString()
        assertThat(revision).isNotEqualTo(original)
        write(a, b, "덮어쓰기", original, 409)
        delete(a, b, original, 409)
        assertThat(read().at("/notes/0/body").asString()).isEqualTo("다시 읽기")
        delete(b, a, revision, 200)
        assertThat(read().get("notes").size()).isZero()
        write(a, b, "새로 쓰기")
        delete(a, b, revision, 409)
    }

    @Test
    fun `other readers and pending proposals cannot take part in a pair`() {
        val a = link(1)
        val b = link(3)
        val c = link(5, false)
        write(a, b, "나만 읽는 기록")
        assertThat(read(host).get("notes").size()).isZero()
        write(a, b, "호스트", expected = 409, actor = host)
        write(a, c, "아직 수락 전", expected = 409)
        write(a, a, "같은 회차", expected = 400)
        write(a, b, "  ", expected = 400)
        write(a, b, "글".repeat(501), expected = 400)
        assertThat(read().get("notes").size()).isEqualTo(1)
    }

    @Test
    fun `withdrawal clears precisely the notes containing that link`() {
        val a = link(1)
        val b = link(3)
        val c = link(5)
        write(a, b, "첫째")
        write(c, a, "둘째")
        write(c, b, "셋째")
        db.update("delete from feedback_links where id=?", a)
        val notes = read().get("notes")
        assertThat(notes.size()).isEqualTo(1)
        assertThat(notes.at("/0/body").asString()).isEqualTo("셋째")
        val count = db.queryForObject("select count(*) from private_reflections where first_id=? or second_id=?", Int::class.java, a, a)
        assertThat(count).isZero()
        write(a, b, "취소한 연결", expected = 409)
    }

    @Test
    fun `a newer document or changed attendance hides the old excerpt and note`() {
        val a = link(1)
        val b = link(3)
        write(a, b, "보이지 않아야 하는 기록")
        db.update(
            """
            insert into session_feedback_documents (id,club_id,session_id,version,source_text,file_name,content_type,file_size)
            select uuid(),d.club_id,d.session_id,d.version+1,d.source_text,d.file_name,d.content_type,d.file_size
            from session_feedback_documents d join feedback_links l on d.id=l.document_id where l.id=?
            """.trimIndent(),
            a,
        )
        val sheet = read()
        assertThat(sheet.get("entries").size()).isEqualTo(1)
        assertThat(sheet.get("notes").size()).isZero()
        db.update(
            """
            update session_participants p join feedback_links l on p.session_id=l.session_id and p.membership_id=l.membership_id
            set p.attendance_status='ABSENT' where l.id=?
            """.trimIndent(),
            b,
        )
        assertThat(read().get("entries").size()).isZero()
        write(a, b, "오래된 원문", expected = 409)
    }

    private fun write(
        a: String,
        b: String,
        text: String,
        revision: String? = null,
        expected: Int = 200,
        actor: String = member,
    ): JsonNode {
        val body = mapOf("firstId" to a, "secondId" to b, "body" to text, "version" to revision)
        val result =
            mvc
                .put(path) {
                    with(user(actor))
                    contentType = MediaType.APPLICATION_JSON
                    content = mapper.writeValueAsString(body)
                }.andExpect { status { isEqualTo(expected) } }
        return mapper.readTree(result.andReturn().response.contentAsString)
    }

    private fun delete(
        a: String,
        b: String,
        revision: String,
        expected: Int,
    ) {
        mvc
            .delete(path) {
                with(user(member))
                param("firstId", a)
                param("secondId", b)
                param("version", revision)
            }.andExpect { status { isEqualTo(expected) } }
    }

    private fun read(actor: String = member): JsonNode {
        val reply =
            mvc
                .get(path) { with(user(actor)) }
                .andExpect {
                    status { isOk() }
                    header { string("Cache-Control", "private, no-store") }
                }
        return mapper.readTree(reply.andReturn().response.contentAsString)
    }

    private fun link(
        number: Int,
        accepted: Boolean = true,
    ): String {
        val session = "00000000-0000-0000-0000-00000000030$number"
        val query = "select id from session_feedback_documents where session_id=? order by version desc limit 1"
        val doc = db.queryForObject(query, String::class.java, session)!!
        val block = UUID.nameUUIDFromBytes("feedback/$doc/participant/0".toByteArray())
        val request = UUID.randomUUID().toString()
        val link = UUID.randomUUID().toString()
        db.update("insert into feedback_link_requests (document_id,request_id) values (?,?)", doc, request)
        db.update(
            """
            insert into feedback_links
              (id,club_id,session_id,membership_id,document_id,request_id,block_key,status,version,expires_at)
            values (?,'00000000-0000-0000-0000-000000000001',?,'00000000-0000-0000-0000-000000000202',?,?,?,
              if(?,'ACCEPTED','PENDING'),if(?,2,1),if(?,null,utc_timestamp(6)+interval 7 day))
            """.trimIndent(),
            link,
            session,
            doc,
            request,
            block.toString(),
            accepted,
            accepted,
            accepted,
        )
        return link
    }
}
