package com.readmates.note.adapter.`in`.web

import com.readmates.session.application.model.SaveLongReviewCommand
import com.readmates.session.application.model.SaveOneLineReviewCommand
import com.readmates.shared.security.CurrentMember
import jakarta.validation.constraints.NotBlank
import java.util.UUID

data class OneLineReviewRequest(
    @field:NotBlank val text: String,
    val sessionId: UUID? = null,
) {
    fun toCommand(member: CurrentMember): SaveOneLineReviewCommand = SaveOneLineReviewCommand(member, text, sessionId)
}

data class LongReviewRequest(
    val body: String = "",
    val sessionId: UUID? = null,
) {
    fun toCommand(member: CurrentMember): SaveLongReviewCommand = SaveLongReviewCommand(member, body, sessionId)
}

data class OneLineReviewResponse(
    val text: String,
)

data class LongReviewResponse(
    val body: String,
)
