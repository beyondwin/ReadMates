@file:Suppress("ktlint:standard:package-name")

package com.readmates.feedback.adapter.`in`.web

import com.readmates.feedback.application.FeedbackDocumentException
import com.readmates.feedback.application.model.FeedbackDecision
import com.readmates.feedback.application.model.FeedbackLinkConflict
import com.readmates.feedback.application.model.FeedbackLinkRef
import com.readmates.feedback.application.model.FeedbackProposal
import com.readmates.feedback.application.port.`in`.FeedbackLinkUseCase
import com.readmates.shared.adapter.`in`.web.apiErrorResponse
import com.readmates.shared.security.CurrentMember
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import java.util.UUID

private const val HOST_LINKS = "/api/host/sessions/{sessionId}/feedback-links"
private const val MY_LINK = "/api/me/feedback-links/{sessionId}"

data class DecideFeedbackLinkRequest(
    val documentVersion: UUID,
    val proposalId: UUID,
    val version: Long,
    val decision: FeedbackDecision,
)

@RestController
class FeedbackLinkController(
    private val links: FeedbackLinkUseCase,
) {
    @GetMapping(HOST_LINKS)
    fun options(
        member: CurrentMember,
        @PathVariable sessionId: UUID,
    ) = respond(links.options(member, sessionId))

    @PostMapping(HOST_LINKS)
    fun propose(
        member: CurrentMember,
        @PathVariable sessionId: UUID,
        @RequestBody body: FeedbackProposal,
    ) = respond(links.propose(member, sessionId, body))

    @GetMapping(MY_LINK)
    fun mine(
        member: CurrentMember,
        @PathVariable sessionId: UUID,
    ) = respond(links.mine(member, sessionId))

    @PutMapping(MY_LINK)
    fun decide(
        member: CurrentMember,
        @PathVariable sessionId: UUID,
        @RequestBody body: DecideFeedbackLinkRequest,
    ) = respond(links.decide(member, sessionId, FeedbackLinkRef(body.documentVersion, body.proposalId, body.version), body.decision))

    @DeleteMapping(MY_LINK)
    fun withdraw(
        member: CurrentMember,
        @PathVariable sessionId: UUID,
        @RequestParam documentVersion: UUID,
        @RequestParam proposalId: UUID,
        @RequestParam version: Long,
    ) = respond(links.withdraw(member, sessionId, FeedbackLinkRef(documentVersion, proposalId, version)))

    @ExceptionHandler(FeedbackLinkConflict::class)
    fun conflict() =
        apiErrorResponse(
            status = HttpStatus.CONFLICT,
            code = "FEEDBACK_LINK_CONFLICT",
            message = "문서나 연결 상태가 바뀌었어요. 최신 내용을 다시 확인해 주세요.",
        )

    @ExceptionHandler(FeedbackDocumentException::class)
    fun unavailable() =
        apiErrorResponse(
            status = HttpStatus.NOT_FOUND,
            code = "FEEDBACK_DOCUMENT_UNAVAILABLE",
            message = "연결할 수 있는 피드백 문서를 찾을 수 없어요.",
        )

    private fun <T> respond(body: T) = ResponseEntity.ok().header("Cache-Control", "private, no-store").body(body)
}
