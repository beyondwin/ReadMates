package com.readmates.feedback.adapter.out.ai

import com.readmates.feedback.application.model.ReflectionInterpretation
import com.sun.net.httpserver.HttpServer
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import tools.jackson.databind.ObjectMapper
import java.net.InetSocketAddress
import java.util.concurrent.ConcurrentLinkedQueue

class LocalReflectionInsightAdapterTest {
    private val mapper = ObjectMapper()
    private val first = "아침에 어떤 책을 읽고 싶어요?"
    private val second = "아침에 떠오르는 장면은 ‘창가’예요.\n함께 읽어 볼까요?"
    private val answer =
        mapOf(
            "title" to "아침을 떠올리는 두 방식",
            "observation" to "아침 창가에서 함께 읽고 싶은 책은 어떤 책인가요?",
            "firstEvidence" to "어떤 책을 읽고",
            "secondEvidence" to "장면은 ‘창가’예요",
        )
    private val calls = ConcurrentLinkedQueue<String>()
    private val server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
    private val adapter = LocalReflectionInsightAdapter(true, server.address.port)

    @AfterEach
    fun stop() {
        server.stop(0)
    }

    @Test
    fun rejectsDisabledInvalidAndEmptyInputsBeforeCallingModel() {
        serve(response())
        val off = LocalReflectionInsightAdapter(false, server.address.port)
        assertFalse(off.enabled)
        assertFalse(LocalReflectionInsightAdapter(true, 65536).enabled)
        assertFalse(LocalReflectionInsightAdapter(true, 0).enabled)
        assertNull(off.generate(first, second))
        assertNull(adapter.generate(" ", second))
        assertNull(adapter.generate(first, "\n"))
        assertTrue(calls.isEmpty())
    }

    @Test
    fun sendsOnlyTheTwoQuotesAsDataAndReturnsLiteralEvidence() {
        serve(response())
        assertEquals(
            ReflectionInterpretation(
                answer.getValue("title"),
                answer.getValue("observation"),
                answer.getValue("firstEvidence"),
                answer.getValue("secondEvidence"),
            ),
            adapter.generate(first, second),
        )
        val body = mapper.readTree(calls.single())
        assertEquals("qwen2.5:latest", body.path("model").asString())
        assertEquals(mapper.readTree("false"), body.path("stream"))
        assertEquals("object", body.at("/format/type").asString())
        val required = body.at("/format/required").values()
        assertEquals(answer.keys, required.map { it.asString() }.toSet())
        assertEquals(2, body.path("messages").size())
        assertEquals("system", body.at("/messages/0/role").asString())
        assertEquals("user", body.at("/messages/1/role").asString())
        val data = mapper.readTree(body.at("/messages/1/content").asString())
        assertEquals(2, data.size())
        assertEquals(first, data.path("firstQuote").asString())
        assertEquals(second, data.path("secondQuote").asString())
    }

    @Test
    fun discardsPartialMalformedOrUngroundedOutputWithoutRetry() {
        val bad =
            listOf(
                "malformed",
                response(done = false),
                response(content = "not JSON"),
                response(content = "{}"),
                response(content = mapper.writeValueAsString(answer) + "{}"),
                response(content = mapper.writeValueAsString(answer + ("extra" to "다른 필드"))),
                response().replace("assistant", "user"),
                response().replace("qwen2.5:latest", "other"),
                response(content = mapper.writeValueAsString(answer + ("observation" to " "))),
                response(content = mapper.writeValueAsString(answer + ("firstEvidence" to "없는 문장"))),
                response(content = mapper.writeValueAsString(answer + ("secondEvidence" to "어떤 책을 읽고"))),
                response(content = mapper.writeValueAsString(answer + ("title" to 7))),
                response(content = mapper.writeValueAsString(answer + ("title" to "아침\n창가"))),
                response(content = mapper.writeValueAsString(answer + ("title" to "책".repeat(21)))),
                "x".repeat(40_000),
            )
        serve(*bad.toTypedArray())
        repeat(bad.size) { assertNull(adapter.generate(first, second)) }
        assertEquals(bad.size, calls.size)
    }

    @Test
    fun discardsStatementsCommentaryAndMultipleQuestionsWithoutRetry() {
        val invalid =
            listOf(
                "창가에 앉아 책을 읽으며 성격이 달라졌어요.",
                "창가가 좋아졌어요. 어떤 책을 읽고 싶나요?",
                "어떤 책이 좋나요? 누구와 읽을까요?",
                "창가에 앉아서\n어떤 책을 읽고 싶나요?",
                "What would you like to read?",
                "책과 창가, which would you choose?",
                "책".repeat(80) + "?",
            )
        val responses = invalid.map { response(content = mapper.writeValueAsString(answer + ("observation" to it))) }
        serve(*responses.toTypedArray())
        repeat(invalid.size) { assertNull(adapter.generate(first, second)) }
        assertEquals(invalid.size, calls.size)
    }

    @Test
    fun acceptsDifferentQuestionEndingsAndNormalizesOuterSpaces() {
        val question = "창가에서 함께 책을 읽을 때 어떤 느낌이 들까요？"
        serve(response(content = mapper.writeValueAsString(answer + ("observation" to "  $question  "))))
        assertEquals(question, adapter.generate(first, second)?.observation)
    }

    @Test
    fun discardsEvenAWellFormedResponseWhenTheBackendFails() {
        serve(response(), status = 503)
        assertNull(adapter.generate(first, second))
        assertEquals(1, calls.size)
    }

    @Test
    fun rejectsRedirectWithoutFollowingOrRetrying() {
        serve(response(), status = 307)
        assertNull(adapter.generate(first, second))
        assertEquals(1, calls.size)
    }

    private fun response(
        content: String = mapper.writeValueAsString(answer),
        done: Boolean = true,
    ) = mapper.writeValueAsString(
        mapOf(
            "model" to "qwen2.5:latest",
            "done" to done,
            "message" to mapOf("role" to "assistant", "content" to content),
        ),
    )

    private fun serve(
        vararg responses: String,
        status: Int = 200,
    ) {
        server.createContext("/") { exchange ->
            exchange.use {
                val index = calls.size
                val body = exchange.requestBody.bufferedReader().readText()
                calls.add(if (exchange.requestMethod == "POST" && exchange.requestURI.path == "/api/chat") body else "")
                val bytes = responses.getOrNull(index).orEmpty().toByteArray()
                if (status == 307) exchange.responseHeaders.add("Location", "/redirected")
                exchange.sendResponseHeaders(status, bytes.size.toLong())
                exchange.responseBody.write(bytes)
            }
        }
        server.start()
    }
}
