package com.readmates.session.application.model

import com.readmates.shared.security.CurrentMember
import java.util.UUID

data class UpdateRsvpCommand(
    val member: CurrentMember,
    val status: String,
    val sessionId: UUID? = null,
)

data class SaveCheckinCommand(
    val member: CurrentMember,
    val readingProgress: Int,
    val sessionId: UUID? = null,
)

data class SaveQuestionCommand(
    val member: CurrentMember,
    val priority: Int,
    val text: String,
    val draftThought: String?,
    val sessionId: UUID? = null,
)

data class ReplaceQuestionsCommand(
    val member: CurrentMember,
    val questions: List<ReplaceQuestionCommandItem>,
    val sessionId: UUID? = null,
    val submissionVersion: Long? = null,
    val draftVersion: Long? = null,
)

data class ReplaceQuestionCommandItem(
    val priority: Int,
    val text: String,
    val questionId: UUID? = null,
)

data class SaveOneLineReviewCommand(
    val member: CurrentMember,
    val text: String,
    val sessionId: UUID? = null,
)

data class SaveLongReviewCommand(
    val member: CurrentMember,
    val body: String,
    val sessionId: UUID? = null,
)
