@file:Suppress("ktlint:standard:package-name")

package com.readmates.feedback.adapter.`in`.web

import com.readmates.feedback.application.model.InsightBusy
import com.readmates.feedback.application.model.InsightUnavailable
import com.readmates.feedback.application.model.InvalidInsight
import com.readmates.feedback.application.model.InvalidReflection
import com.readmates.feedback.application.model.ReflectionConflict
import com.readmates.feedback.application.model.ReflectionSheet
import com.readmates.feedback.application.model.RequestInsight
import com.readmates.feedback.application.model.WriteReflection
import com.readmates.feedback.application.port.`in`.ReflectionInsightUseCase
import com.readmates.feedback.application.port.`in`.ReflectionUseCase
import com.readmates.shared.adapter.`in`.web.apiErrorResponse
import com.readmates.shared.security.CurrentMember
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import java.util.UUID

@RestController
@RequestMapping("/api/me/reflections")
class ReflectionController(
    private val reflections: ReflectionUseCase,
    private val insights: ReflectionInsightUseCase,
) {
    @GetMapping
    fun read(member: CurrentMember) = respond(reflections.read(member))

    @PostMapping("/insight")
    fun insight(
        member: CurrentMember,
        @RequestBody request: RequestInsight,
    ): ResponseEntity<InsightResponse> {
        val result = insights.analyze(member, request)
        val body =
            InsightResponse(
                request.firstId,
                request.secondId,
                result.title,
                result.observation,
                result.firstEvidence,
                result.secondEvidence,
            )
        return ResponseEntity.ok().header("Cache-Control", "private, no-store").body(body)
    }

    @ExceptionHandler(InvalidInsight::class)
    fun invalidInsight() =
        apiErrorResponse(
            status = HttpStatus.BAD_REQUEST,
            code = "INVALID_REFLECTION_INSIGHT",
            message = "서로 다른 두 모임의 발언을 확인해 주세요.",
        )

    @ExceptionHandler(InsightBusy::class)
    fun busy() =
        apiErrorResponse(
            status = HttpStatus.TOO_MANY_REQUESTS,
            code = "REFLECTION_INSIGHT_BUSY",
            message = "다른 해석을 준비하고 있어요. 잠시 후 다시 시도해 주세요.",
        )

    @ExceptionHandler(InsightUnavailable::class)
    fun unavailable() =
        apiErrorResponse(
            status = HttpStatus.SERVICE_UNAVAILABLE,
            code = "REFLECTION_INSIGHT_UNAVAILABLE",
            message = "두 발언에 근거한 해석을 준비하지 못했어요.",
        )

    @PutMapping
    fun write(
        member: CurrentMember,
        @RequestBody command: WriteReflection,
    ) = respond(reflections.write(member, command))

    @DeleteMapping
    fun remove(
        member: CurrentMember,
        @RequestParam firstId: UUID,
        @RequestParam secondId: UUID,
        @RequestParam version: UUID,
    ) = respond(reflections.remove(member, firstId, secondId, version))

    @ExceptionHandler(ReflectionConflict::class)
    fun conflict() =
        apiErrorResponse(
            status = HttpStatus.CONFLICT,
            code = "REFLECTION_CHANGED",
            message = "발언 연결이나 회고가 바뀌었어요. 최신 내용을 다시 확인해 주세요.",
        )

    @ExceptionHandler(InvalidReflection::class)
    fun invalid() =
        apiErrorResponse(
            status = HttpStatus.BAD_REQUEST,
            code = "INVALID_REFLECTION",
            message = "다른 두 모임을 고르고 회고를 500자 이내로 적어 주세요.",
        )

    private fun respond(sheet: ReflectionSheet) = ResponseEntity.ok().header("Cache-Control", "private, no-store").body(sheet)
}

data class InsightResponse(
    val firstId: UUID,
    val secondId: UUID,
    val title: String,
    val observation: String,
    val firstEvidence: String,
    val secondEvidence: String,
)
