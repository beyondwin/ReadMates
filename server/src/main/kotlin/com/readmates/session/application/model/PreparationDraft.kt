package com.readmates.session.application.model

import java.time.OffsetDateTime
import java.util.UUID

data class DraftQuestion(
    val questionId: UUID? = null,
    val text: String,
)

data class UpdateQuestionDraft(
    val draftVersion: Long?,
    val submissionVersion: Long?,
    val questions: List<DraftQuestion>,
)

data class DraftOwner(
    val clubId: UUID,
    val sessionId: UUID,
    val membershipId: UUID,
)

data class DraftVersions(
    val draftVersion: Long,
    val submissionVersion: Long,
)

data class PreparationDraft(
    val draftVersion: Long,
    val submissionVersion: Long,
    val baseSubmissionVersion: Long? = null,
    val updatedAt: OffsetDateTime? = null,
    val questions: List<DraftQuestion> = emptyList(),
)
