@file:Suppress("ktlint:standard:package-name")

package com.readmates.session.adapter.`in`.web

import com.readmates.session.application.model.RoundAction
import com.readmates.session.application.model.RoundBoard
import com.readmates.session.application.model.RoundCommand
import com.readmates.session.application.model.RoundConflict
import com.readmates.session.application.model.RoundPhase
import com.readmates.session.application.model.RoundQuestion
import com.readmates.session.application.model.RoundStatus
import com.readmates.session.application.port.`in`.MeetingRoundUseCase
import com.readmates.shared.adapter.`in`.web.apiErrorResponse
import com.readmates.shared.security.CurrentMember
import jakarta.validation.Valid
import jakarta.validation.constraints.NotNull
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RestController
import java.util.UUID

data class RoundRequest(
    val requestId: UUID,
    @field:NotNull val expectedVersion: Long?,
    val action: RoundAction,
    val questionId: UUID? = null,
    val questionVersion: Long? = null,
)

data class HostRoundItem(
    val questionId: UUID,
    val questionVersion: Long,
    val text: String,
    val draftThought: String?,
    val authorName: String,
    val avatarKey: String,
    val status: RoundStatus,
)

data class HostRoundResponse(
    val sessionId: UUID,
    val phase: RoundPhase,
    val version: Long,
    val current: RoundQuestion?,
    val questions: List<HostRoundItem>,
)

@RestController
class MeetingRoundController(
    private val rounds: MeetingRoundUseCase,
) {
    @GetMapping("/api/sessions/{sessionId}/round")
    fun current(
        member: CurrentMember,
        @PathVariable sessionId: UUID,
    ) = privateResponse(rounds.current(member, sessionId))

    @GetMapping("/api/host/sessions/{sessionId}/round")
    fun board(
        member: CurrentMember,
        @PathVariable sessionId: UUID,
    ) = privateResponse(rounds.board(member, sessionId).response())

    @PostMapping("/api/host/sessions/{sessionId}/round/commands")
    fun command(
        member: CurrentMember,
        @PathVariable sessionId: UUID,
        @Valid @RequestBody body: RoundRequest,
    ): ResponseEntity<HostRoundResponse> {
        val action = RoundCommand(body.requestId, requireNotNull(body.expectedVersion), body.action, body.questionId, body.questionVersion)
        return privateResponse(rounds.command(member, sessionId, action).response())
    }

    @ExceptionHandler(RoundConflict::class)
    fun conflict() =
        apiErrorResponse(
            status = HttpStatus.CONFLICT,
            code = "ROUND_CONFLICT",
            message = "진행 순서가 바뀌었어요. 최신 순서를 확인해 주세요.",
        )

    private fun <T : Any> privateResponse(value: T) = ResponseEntity.ok().header("Cache-Control", "private, no-store").body(value)

    private fun RoundBoard.response() =
        HostRoundResponse(
            view.sessionId,
            view.phase,
            view.version,
            view.current,
            items.map { (q, status) ->
                HostRoundItem(q.questionId, q.questionVersion, q.text, q.draftThought, q.authorName, q.avatarKey, status)
            },
        )
}
