@file:Suppress("ktlint:standard:package-name")

package com.readmates.session.adapter.`in`.web

import com.readmates.session.application.model.DraftVersions
import com.readmates.session.application.model.PreparationDraft
import com.readmates.session.application.model.UpdateQuestionDraft
import com.readmates.session.application.port.`in`.PreparationDraftUseCase
import com.readmates.shared.security.CurrentMember
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import java.time.OffsetDateTime
import java.util.UUID

data class PreparationDraftMetadata(
    val draftVersion: Long,
    val submissionVersion: Long,
    val baseSubmissionVersion: Long?,
    val updatedAt: OffsetDateTime?,
)

@RestController
@RequestMapping("/api/sessions/{sessionId}/me/preparation-drafts")
class PreparationDraftController(
    private val drafts: PreparationDraftUseCase,
) {
    @GetMapping
    fun metadata(
        member: CurrentMember,
        @PathVariable sessionId: UUID,
    ) = privateResponse(drafts.read(member, sessionId, false).metadata())

    @GetMapping("/questions")
    fun questions(
        member: CurrentMember,
        @PathVariable sessionId: UUID,
    ) = privateResponse(drafts.read(member, sessionId, true))

    @PutMapping("/questions")
    fun save(
        member: CurrentMember,
        @PathVariable sessionId: UUID,
        @RequestBody input: UpdateQuestionDraft,
    ) = privateResponse(drafts.save(member, sessionId, input))

    @DeleteMapping("/questions")
    fun remove(
        member: CurrentMember,
        @PathVariable sessionId: UUID,
        @RequestParam draftVersion: Long,
        @RequestParam submissionVersion: Long,
    ) = privateResponse(drafts.remove(member, sessionId, DraftVersions(draftVersion, submissionVersion)).metadata())

    private fun PreparationDraft.metadata() = PreparationDraftMetadata(draftVersion, submissionVersion, baseSubmissionVersion, updatedAt)

    private fun <T : Any> privateResponse(value: T) = ResponseEntity.ok().header("Cache-Control", "private, no-store").body(value)
}
