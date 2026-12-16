package com.readmates.session.application.model

data class RsvpResult(
    val status: String,
)

data class CheckinResult(
    val readingProgress: Int,
)

data class QuestionResult(
    val priority: Int,
    val text: String,
    val draftThought: String?,
    val questionId: String? = null,
    val questionVersion: Long? = null,
)

data class ReplaceQuestionsResult(
    val questions: List<QuestionResult>,
    val submissionVersion: Long? = null,
    val draftVersion: Long? = null,
)

data class OneLineReviewResult(
    val text: String,
)

data class LongReviewResult(
    val body: String,
)
