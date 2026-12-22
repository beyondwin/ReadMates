package com.readmates.session.api

import com.readmates.support.ReadmatesDbIntegrationTest
import com.readmates.support.ReadmatesMySqlIntegrationTestSupport
import org.assertj.core.api.Assertions.assertThat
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
import org.springframework.transaction.annotation.Propagation
import org.springframework.transaction.annotation.Transactional
import tools.jackson.databind.ObjectMapper
import java.time.LocalDate
import java.time.OffsetDateTime
import java.util.UUID
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit

@ReadmatesDbIntegrationTest
@AutoConfigureMockMvc
@Transactional
class BookPollDbTest(
    @param:Autowired private val mvc: MockMvc,
    @param:Autowired private val db: JdbcTemplate,
    @param:Autowired private val json: ObjectMapper,
) : ReadmatesMySqlIntegrationTestSupport() {
    private val host = "host@example.com"
    private val reader = "member1@example.com"
    private val route = "/api/host/book-polls"

    private fun create(email: String = host) =
        mvc.post(route) {
            with(user(email))
            contentType = MediaType.APPLICATION_JSON
            content =
                """
                {"readingDate":"${LocalDate.now().plusDays(5)}","deadline":"${OffsetDateTime.now().plusHours(3)}",
                 "books":[{"title":"바다","author":"가"},{"title":"산","author":"나"}]}
                """.trimIndent()
        }

    private fun draft(
        poll: String,
        actor: String = host,
        book: String = "바다",
    ) = mvc.post("/api/host/sessions") {
        with(user(actor))
        contentType = MediaType.APPLICATION_JSON
        content =
            """
            {"title":"투표에서 만든 회차","bookTitle":"$book","bookAuthor":"가",
             "date":"${LocalDate.now().plusDays(5)}","sourcePollId":"$poll"}
            """.trimIndent()
    }

    private fun selectBook(id: String) {
        mvc.post("$route/$id/close") { with(user(host)) }.andExpect { status { isOk() } }
        mvc
            .post("$route/$id/select") {
                with(user(host))
                contentType = MediaType.APPLICATION_JSON
                content = """{"position":1}"""
            }.andExpect { status { isOk() } }
    }

    @Test
    fun `selected book creates one host draft and a reader never learns its id`() {
        val id = newPoll()
        selectBook(id)
        val result = draft(id).andExpect { status { isCreated() } }.andReturn()
        val session = json.readTree(result.response.contentAsString).at("/sessionId").asString()
        draft(id).andExpect { status { isConflict() } }
        mvc.get("/api/book-polls/current") { with(user(host)) }.andExpect {
            jsonPath("$.poll.hostSessionId") { value(session) }
        }
        mvc.get("/api/book-polls/current") { with(user(reader)) }.andExpect {
            status { isOk() }
            jsonPath("$.poll.hostSessionId") { doesNotExist() }
            jsonPath("$.poll.currentMeeting") { value(false) }
            jsonPath("$.poll.meetingDate") { doesNotExist() }
        }
        db.update("delete from sessions where id=?", session)
        draft(id).andExpect { status { isCreated() } }
    }

    @Test
    fun `only the latest selected book is eligible for a linked draft`() {
        val id = newPoll()
        draft(id).andExpect { status { isConflict() } }
        selectBook(id)
        draft(id, reader).andExpect { status { isForbidden() } }
        draft(id, book = "산").andExpect { status { isConflict() } }
        val foreign = UUID.randomUUID().toString()
        db.update(
            """
            insert into book_polls (id, club_id, reading_date, deadline, closed_at, selected_position)
            values (?, '00000000-0000-0000-0000-000000000002', current_date, utc_timestamp(6), utc_timestamp(6), 1)
            """.trimIndent(),
            foreign,
        )
        draft(foreign).andExpect { status { isConflict() } }
        draft(UUID.randomUUID().toString()).andExpect { status { isConflict() } }
        newPoll()
        draft(id).andExpect { status { isConflict() } }
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    fun `two independent saves from one result commit exactly one linked session`() {
        val id = newPoll()
        try {
            selectBook(id)
            val statuses =
                List(2) { CompletableFuture.supplyAsync { draft(id).andReturn().response.status } }
                    .map { it.get(15, TimeUnit.SECONDS) }
            assertThat(statuses).containsExactlyInAnyOrder(201, 409)
            assertThat(db.queryForObject("select count(*) from book_poll_sessions where poll_id=?", Int::class.java, id)).isOne()
        } finally {
            db.update("delete from sessions where id in (select session_id from book_poll_sessions where poll_id=?)", id)
            db.update("delete from book_polls where id=?", id)
        }
    }

    private fun cast(
        id: String,
        choice: Int,
    ) = mvc.put("/api/book-polls/$id/my-vote") {
        with(user(reader))
        contentType = MediaType.APPLICATION_JSON
        content = """{"position":$choice}"""
    }

    @Test
    fun `a member can change one vote but cannot see someone else's choice or vote after close`() {
        create().andExpect { status { isOk() } }
        val id = db.queryForObject("select id from book_polls where closed_at is null", String::class.java)!!
        cast(id, 1).andExpect { jsonPath("$.poll.myVote") { value(1) } }
        cast(id, 2).andExpect { jsonPath("$.poll.books[0].votes") { value(0) } }
        cast(id, 2).andExpect { jsonPath("$.poll.books[1].votes") { value(1) } }
        mvc.get("/api/book-polls/current") { with(user(host)) }.andExpect {
            status { isOk() }
            jsonPath("$.poll.myVote") { doesNotExist() }
            header { string("Cache-Control", "private, no-store") }
        }
        mvc.post("$route/$id/close") { with(user(host)) }.andExpect {
            status { isOk() }
            jsonPath("$.poll.books[1].votes") { value(1) }
        }
        assertThat(db.queryForObject("select count(*) from book_votes where poll_id=?", Int::class.java, id)).isZero()
        cast(id, 1).andExpect { status { isConflict() } }
    }

    @Test
    fun `creation requires a host and only one unresolved poll is allowed`() {
        create(reader).andExpect { status { isForbidden() } }
        create().andExpect { status { isOk() } }
        create().andExpect { status { isConflict() } }
    }

    @Test
    fun `expiry excludes suspended voters and erases personal ballots`() {
        create().andExpect { status { isOk() } }
        val id = db.queryForObject("select id from book_polls where closed_at is null", String::class.java)!!
        cast(id, 1).andExpect { status { isOk() } }
        db.update("update memberships set status='SUSPENDED' where id='00000000-0000-0000-0000-000000000202'")
        db.update("update book_polls set deadline=utc_timestamp(6) - interval 1 minute where id=?", id)
        mvc.get("/api/book-polls/current") { with(user(host)) }.andExpect {
            jsonPath("$.poll.closed") { value(true) }
            jsonPath("$.poll.books[0].votes") { value(0) }
        }
        assertThat(db.queryForObject("select count(*) from book_votes where poll_id=?", Int::class.java, id)).isZero()
    }

    private fun suggest(
        id: String,
        title: String,
        author: String = "지은이",
        actor: String = reader,
    ) = mvc.post("/api/book-polls/$id/candidates") {
        with(user(actor))
        contentType = MediaType.APPLICATION_JSON
        content = json.writeValueAsString(mapOf("title" to title, "author" to author))
    }

    private fun newPoll(): String {
        val result = create().andExpect { status { isOk() } }.andReturn()
        return json.readTree(result.response.contentAsString).at("/poll/id").asString()
    }

    @Test
    fun `suggestions append once without voting or changing the order and existing ballots`() {
        val id = newPoll()
        cast(id, 2).andExpect { status { isOk() } }
        suggest(id, "  The   Book  ", "  김  작가 ").andExpect {
            status { isOk() }
            header { string("Cache-Control", "private, no-store") }
            jsonPath("$.poll.books[0].title") { value("바다") }
            jsonPath("$.poll.books[1].votes") { value(1) }
            jsonPath("$.poll.books[2].length()") { value(4) }
            jsonPath("$.poll.books[2].position") { value(3) }
            jsonPath("$.poll.books[2].title") { value("The Book") }
            jsonPath("$.poll.books[2].author") { value("김 작가") }
            jsonPath("$.poll.books[2].votes") { value(0) }
            jsonPath("$.poll.myVote") { value(2) }
        }
        suggest(id, "ＴＨＥbook", "김 작가", host).andExpect {
            status { isOk() }
            jsonPath("$.poll.books.length()") { value(3) }
            jsonPath("$.poll.myVote") { doesNotExist() }
        }
        suggest(id, "바다", "가").andExpect { jsonPath("$.poll.books.length()") { value(3) } }
        suggest(id, "바다", "다른 작가", host).andExpect { jsonPath("$.poll.books.length()") { value(4) } }
        cast(id, 4).andExpect { jsonPath("$.poll.myVote") { value(4) } }
        suggest(id, "Straße").andExpect { jsonPath("$.poll.books.length()") { value(5) } }
        suggest(id, "STRASSE").andExpect { jsonPath("$.poll.books.length()") { value(5) } }
    }

    @Test
    fun `member suggestions require an open poll and valid fields`() {
        val id = newPoll()
        listOf("  ", "ㄱ".repeat(256), "글\u0000자", "\u200b").forEach {
            suggest(id, it).andExpect { status { isBadRequest() } }
            suggest(id, "책", it).andExpect { status { isBadRequest() } }
        }
        suggest(UUID.randomUUID().toString(), "책").andExpect { status { isConflict() } }
        mvc.post("/api/book-polls/$id/candidates").andExpect { status { isUnauthorized() } }
        db.update("update memberships set status='VIEWER' where id='00000000-0000-0000-0000-000000000202'")
        suggest(id, "책").andExpect { status { isForbidden() } }
        db.update("update book_polls set deadline=utc_timestamp(6) - interval 1 second where id=?", id)
        suggest(id, "책", actor = host).andExpect { status { isConflict() } }
        mvc.post("$route/$id/close") { with(user(host)) }.andExpect { status { isOk() } }
        suggest(id, "책", actor = host).andExpect { status { isConflict() } }
        assertThat(db.queryForObject("select count(*) from book_candidates where poll_id=?", Int::class.java, id)).isEqualTo(2)
    }

    @Test
    fun `another club's active poll and suspended memberships cannot receive suggestions`() {
        val id = newPoll()
        val foreign = UUID.randomUUID().toString()
        db.update(
            """
            insert into book_polls (id,club_id,reading_date,deadline)
            values (?,'00000000-0000-0000-0000-000000000002',current_date+interval 1 day,utc_timestamp(6)+interval 1 hour)
            """.trimIndent(),
            foreign,
        )
        suggest(foreign, "책").andExpect { status { isConflict() } }
        db.update("update memberships set status='SUSPENDED' where id='00000000-0000-0000-0000-000000000202'")
        suggest(id, "책").andExpect { status { isForbidden() } }
        assertThat(db.queryForObject("select count(*) from book_candidates where poll_id=?", Int::class.java, foreign)).isZero()
    }

    @Test
    fun `initial candidates also reject normalized duplicates`() {
        mvc
            .post(route) {
                with(user(host))
                contentType = MediaType.APPLICATION_JSON
                content =
                    """
                    {"readingDate":"${LocalDate.now().plusDays(5)}","deadline":"${OffsetDateTime.now().plusHours(3)}",
                     "books":[{"title":"TS","author":"가"},{"title":"Ｔ s","author":"가"}]}
                    """.trimIndent()
            }.andExpect { status { isBadRequest() } }
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    fun `concurrent suggestions reserve a single slot per book and never exceed eight candidates`() {
        val id = newPoll()
        try {
            fun race(books: List<String>) =
                books
                    .mapIndexed { index, title ->
                        CompletableFuture.supplyAsync {
                            suggest(id, title, actor = if (index == 0) host else reader).andReturn().response.status
                        }
                    }.map { it.get(15, TimeUnit.SECONDS) }
            assertThat(race(listOf("한 권", "한권"))).containsExactly(200, 200)
            (4..7).forEach { suggest(id, "책 $it").andExpect { status { isOk() } } }
            assertThat(race(listOf("마지막", "다른 후보"))).containsExactlyInAnyOrder(200, 409)
            suggest(id, "한 권").andExpect {
                status { isOk() }
                jsonPath("$.poll.books.length()") { value(8) }
                jsonPath("$.poll.books[7].position") { value(8) }
            }
        } finally {
            db.update("delete from book_polls where id=?", id)
        }
    }
}
