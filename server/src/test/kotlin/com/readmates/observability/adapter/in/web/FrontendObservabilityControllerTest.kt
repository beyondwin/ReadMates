@file:Suppress("ktlint:standard:package-name")

package com.readmates.observability.adapter.`in`.web

import com.readmates.observability.application.model.FrontendObservabilityResult
import com.readmates.observability.application.port.`in`.RecordFrontendObservabilityUseCase
import org.junit.jupiter.api.Test
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.ValueSource
import org.mockito.ArgumentMatchers.anyList
import org.mockito.Mockito.mock
import org.mockito.Mockito.times
import org.mockito.Mockito.verify
import org.mockito.Mockito.`when`
import org.springframework.http.MediaType
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.post
import org.springframework.test.web.servlet.setup.MockMvcBuilders

class FrontendObservabilityControllerTest {
    private val useCase = mock(RecordFrontendObservabilityUseCase::class.java)
    private val mockMvc: MockMvc =
        MockMvcBuilders
            .standaloneSetup(FrontendObservabilityController(useCase))
            .build()

    @Test
    fun `accepts frontend telemetry batch and maps route load event`() {
        `when`(useCase.record(anyList())).thenReturn(FrontendObservabilityResult(accepted = 1, dropped = 0))

        mockMvc
            .post("/api/observability/frontend-events") {
                contentType = MediaType.APPLICATION_JSON
                content =
                    """
                    {
                      "events": [
                        {
                          "type": "ROUTE_LOAD",
                          "routePattern": "/clubs/:slug/app",
                          "durationMs": 120,
                          "navigationType": "LOAD",
                          "result": "success"
                        }
                      ]
                    }
                    """.trimIndent()
            }.andExpect {
                status { isAccepted() }
                jsonPath("$.accepted") { value(1) }
                jsonPath("$.dropped") { value(0) }
            }

        verify(useCase).record(anyList())
    }

    @Test
    fun `rejects unsafe raw route pattern`() {
        mockMvc
            .post("/api/observability/frontend-events") {
                contentType = MediaType.APPLICATION_JSON
                content =
                    """
                    {
                      "events": [
                        {
                          "type": "API_FAILURE",
                          "routePattern": "/clubs/reading-sai/app",
                          "apiGroup": "host-session",
                          "statusClass": "5xx",
                          "errorCode": "INTERNAL_ERROR"
                        }
                      ]
                    }
                    """.trimIndent()
            }.andExpect {
                status { isAccepted() }
                jsonPath("$.accepted") { value(0) }
                jsonPath("$.dropped") { value(1) }
            }

        verify(useCase).recordDropped("invalid_route_pattern")
    }

    @ParameterizedTest
    @ValueSource(strings = ["/admin/clubs/:clubId", "/clubs/:slug/app/host/sessions/:sessionId/round"])
    fun `accepts parameter name patterns`(routePattern: String) {
        `when`(useCase.record(anyList())).thenReturn(FrontendObservabilityResult(accepted = 1, dropped = 0))

        postRouteLoad(routePattern).andExpect { jsonPath("$.accepted") { value(1) } }

        verify(useCase).record(anyList())
    }

    @ParameterizedTest
    @ValueSource(
        strings = [
            "/admin/clubs/reading-sai",
            "/admin/clubs/123e4567-e89b-12d3-a456-426614174000",
            "/admin/clubs/:clubId/reading-sai",
            "/admin/clubs/:clubIdreading-sai",
            "/clubs/reading-sai/admin/clubs/:clubId",
            "/clubs/:clubId",
            "/invite/raw-token-value",
            "/invite/member@example.com",
            "/not-a-registered-page",
        ],
    )
    fun `rejects concrete values and unregistered pages`(routePattern: String) {
        postRouteLoad(routePattern).andExpect {
            jsonPath("$.accepted") { value(0) }
            jsonPath("$.dropped") { value(1) }
        }

        verify(useCase).recordDropped("invalid_route_pattern")
        verify(useCase, times(0)).record(anyList())
    }

    private fun postRouteLoad(routePattern: String) =
        mockMvc.post("/api/observability/frontend-events") {
            contentType = MediaType.APPLICATION_JSON
            content =
                """
                {
                  "events": [
                    {
                      "type": "ROUTE_LOAD",
                      "routePattern": "$routePattern",
                      "durationMs": 120,
                      "navigationType": "PUSH",
                      "result": "success"
                    }
                  ]
                }
                """.trimIndent()
        }

    @Test
    fun `records dropped reasons reported by trusted BFF sanitizer`() {
        mockMvc
            .post("/api/observability/frontend-events") {
                contentType = MediaType.APPLICATION_JSON
                content =
                    """
                    {
                      "events": [],
                      "droppedReasons": [
                        "invalid_route_pattern",
                        "invalid_event",
                        "private_member_value"
                      ]
                    }
                    """.trimIndent()
            }.andExpect {
                status { isAccepted() }
                jsonPath("$.accepted") { value(0) }
                jsonPath("$.dropped") { value(2) }
            }

        verify(useCase).recordDropped("invalid_route_pattern")
        verify(useCase).recordDropped("invalid_event")
        verify(useCase, times(0)).recordDropped("private_member_value")
    }
}
