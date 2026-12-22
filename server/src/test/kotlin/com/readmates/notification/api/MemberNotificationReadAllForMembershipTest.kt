package com.readmates.notification.api

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.Logger
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.read.ListAppender
import com.readmates.auth.domain.MembershipRole
import com.readmates.auth.domain.MembershipStatus
import com.readmates.notification.adapter.`in`.web.MemberNotificationController
import com.readmates.notification.adapter.`in`.web.NotificationErrorHandler
import com.readmates.notification.application.model.MemberNotificationItem
import com.readmates.notification.application.port.out.MemberNotificationPort
import com.readmates.notification.application.service.MemberNotificationService
import com.readmates.shared.adapter.`in`.web.SharedApplicationErrorHandler
import com.readmates.shared.paging.CursorPage
import com.readmates.shared.paging.PageRequest
import com.readmates.shared.security.CurrentMember
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Test
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.ValueSource
import org.slf4j.LoggerFactory
import org.springframework.core.MethodParameter
import org.springframework.http.MediaType
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.post
import org.springframework.test.web.servlet.setup.MockMvcBuilders
import org.springframework.web.bind.support.WebDataBinderFactory
import org.springframework.web.context.request.NativeWebRequest
import org.springframework.web.method.support.HandlerMethodArgumentResolver
import org.springframework.web.method.support.ModelAndViewContainer
import java.util.UUID

private const val READ_ALL_FOR_MEMBERSHIP_PATH = "/api/me/notifications/read-all-for-membership"
private const val OTHER_MEMBERSHIP_ID = "00000000-0000-0000-0000-000000000202"
private const val INVALID_VALUE_MARKER = "privatemarker"

class MemberNotificationReadAllForMembershipTest {
    private val port = RecordingMemberNotificationPort()
    private val mockMvc: MockMvc =
        MockMvcBuilders
            .standaloneSetup(MemberNotificationController(MemberNotificationService(port)))
            .setCustomArgumentResolvers(FixedCurrentMemberResolver())
            .setControllerAdvice(NotificationErrorHandler(), SharedApplicationErrorHandler())
            .build()

    @Test
    fun `matching membership updates only the current member scope`() {
        mockMvc
            .post(READ_ALL_FOR_MEMBERSHIP_PATH) {
                contentType = MediaType.APPLICATION_JSON
                content = """{ "expectedMembershipId": "${requestMember.membershipId}" }"""
            }.andExpect {
                status { isOk() }
                jsonPath("$.updatedCount") { value(3) }
            }

        assertEquals(listOf(requestMember.clubId to requestMember.membershipId), port.markAllReadCalls)
    }

    @Test
    fun `different membership is forbidden without updates or disclosed ids`() {
        val logs = captureVisibleLogs()

        val body =
            logs.use {
                mockMvc
                    .post(READ_ALL_FOR_MEMBERSHIP_PATH) {
                        contentType = MediaType.APPLICATION_JSON
                        content = """{ "expectedMembershipId": "$OTHER_MEMBERSHIP_ID" }"""
                    }.andExpect {
                        status { isForbidden() }
                        jsonPath("$.code") { value("PERMISSION_DENIED") }
                    }.andReturn()
                    .response.contentAsString
            }

        assertEquals(emptyList<Pair<UUID, UUID>>(), port.markAllReadCalls)
        listOf(OTHER_MEMBERSHIP_ID, requestMember.membershipId.toString()).forEach { id ->
            assertFalse(body.contains(id))
            assertFalse(logs.contains(id))
        }
    }

    @ParameterizedTest
    @ValueSource(
        strings = [
            "",
            "null",
            "{}",
            """{ "expectedMembershipId": null }""",
            """{ "expectedMembershipId": "" }""",
            """{ "expectedMembershipId": "1-1-1-1-1" }""",
            """{ "expectedMembershipId": "privatemarker" }""",
            """{ "expectedMembershipId": ["privatemarker"] }""",
            """{ "expectedMembershipId": privatemarker }""",
        ],
    )
    fun `missing or invalid membership is a bad request without updates or disclosed input`(requestBody: String) {
        val logs = captureVisibleLogs()

        val body =
            logs.use {
                mockMvc
                    .post(READ_ALL_FOR_MEMBERSHIP_PATH) {
                        contentType = MediaType.APPLICATION_JSON
                        content = requestBody
                    }.andExpect {
                        status { isBadRequest() }
                        jsonPath("$.code") { value("INVALID_REQUEST") }
                    }.andReturn()
                    .response.contentAsString
            }

        assertEquals(emptyList<Pair<UUID, UUID>>(), port.markAllReadCalls)
        assertFalse(body.contains(INVALID_VALUE_MARKER))
        assertFalse(logs.contains(INVALID_VALUE_MARKER))
    }

    @Test
    fun `existing read all keeps working without a body`() {
        mockMvc
            .post("/api/me/notifications/read-all")
            .andExpect {
                status { isOk() }
                jsonPath("$.updatedCount") { value(3) }
            }

        assertEquals(listOf(requestMember.clubId to requestMember.membershipId), port.markAllReadCalls)
    }
}

private class RecordingMemberNotificationPort : MemberNotificationPort {
    val markAllReadCalls = mutableListOf<Pair<UUID, UUID>>()

    override fun listForMembership(
        clubId: UUID,
        membershipId: UUID,
        pageRequest: PageRequest,
    ): CursorPage<MemberNotificationItem> = error("list is not expected")

    override fun unreadCount(
        clubId: UUID,
        membershipId: UUID,
    ): Int = error("unread count is not expected")

    override fun markRead(
        clubId: UUID,
        membershipId: UUID,
        notificationId: UUID,
    ): Boolean = error("single read is not expected")

    override fun markAllRead(
        clubId: UUID,
        membershipId: UUID,
    ): Int {
        markAllReadCalls += clubId to membershipId
        return 3
    }
}

private class FixedCurrentMemberResolver : HandlerMethodArgumentResolver {
    override fun supportsParameter(parameter: MethodParameter): Boolean = parameter.parameterType == CurrentMember::class.java

    override fun resolveArgument(
        parameter: MethodParameter,
        mavContainer: ModelAndViewContainer?,
        webRequest: NativeWebRequest,
        binderFactory: WebDataBinderFactory?,
    ): CurrentMember = requestMember
}

private class VisibleLogCapture(
    private val logger: Logger,
    private val appender: ListAppender<ILoggingEvent>,
) : AutoCloseable {
    // Unit tests can run with DEBUG enabled, while the application logs at INFO and above.
    fun contains(value: String): Boolean =
        appender.list
            .filter { it.level.isGreaterOrEqual(Level.INFO) }
            .any { it.formattedMessage.contains(value) || it.throwableProxy?.message?.contains(value) == true }

    override fun close() {
        logger.detachAppender(appender)
        appender.stop()
    }
}

private fun captureVisibleLogs(): VisibleLogCapture {
    val logger = LoggerFactory.getLogger(org.slf4j.Logger.ROOT_LOGGER_NAME) as Logger
    val appender = ListAppender<ILoggingEvent>().apply { start() }
    logger.addAppender(appender)
    return VisibleLogCapture(logger, appender)
}

private val requestMember =
    CurrentMember(
        userId = UUID.fromString("00000000-0000-0000-0000-000000000101"),
        membershipId = UUID.fromString("00000000-0000-0000-0000-000000000201"),
        clubId = UUID.fromString("00000000-0000-0000-0000-000000000001"),
        clubSlug = "reading-sai",
        email = "member@example.com",
        displayName = "멤버",
        accountName = "김멤버",
        role = MembershipRole.MEMBER,
        membershipStatus = MembershipStatus.ACTIVE,
    )
