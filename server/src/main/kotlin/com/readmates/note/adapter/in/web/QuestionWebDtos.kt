package com.readmates.note.adapter.`in`.web

import com.readmates.session.application.model.ReplaceQuestionCommandItem
import com.readmates.session.application.model.ReplaceQuestionsCommand
import com.readmates.session.application.model.SaveQuestionCommand
import com.readmates.shared.security.CurrentMember
import jakarta.validation.constraints.Max
import jakarta.validation.constraints.Min
import jakarta.validation.constraints.NotBlank
import java.util.UUID

data class CreateQuestionRequest(
    @field:Min(1) @field:Max(5) val priority: Int,
    @field:NotBlank val text: String,
    val draftThought: String?,
    val sessionId: UUID? = null,
) {
    fun toCommand(member: CurrentMember): SaveQuestionCommand = SaveQuestionCommand(member, priority, text, draftThought, sessionId)
}

data class ReplaceQuestionsRequest(
    val questions: List<ReplaceQuestionItem> = emptyList(),
    val sessionId: UUID? = null,
    val submissionVersion: Long? = null,
    val draftVersion: Long? = null,
) {
    fun toCommand(member: CurrentMember): ReplaceQuestionsCommand =
        ReplaceQuestionsCommand(
            member,
            questions.mapIndexed { index, question ->
                ReplaceQuestionCommandItem(
                    priority = question.priority ?: index + 1,
                    text = question.text,
                    questionId = question.questionId,
                )
            },
            sessionId,
            submissionVersion,
            draftVersion,
        )
}

data class ReplaceQuestionItem(
    val priority: Int? = null,
    val text: String,
    val questionId: UUID? = null,
)

data class QuestionResponse(
    val priority: Int,
    val text: String,
    val draftThought: String?,
    val questionId: String? = null,
    val questionVersion: Long? = null,
)

data class ReplaceQuestionsResponse(
    val questions: List<QuestionResponse>,
    val submissionVersion: Long? = null,
    val draftVersion: Long? = null,
)
