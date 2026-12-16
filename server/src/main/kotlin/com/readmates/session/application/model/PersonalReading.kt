package com.readmates.session.application.model

import com.fasterxml.jackson.annotation.JsonInclude
import java.time.LocalDate
import java.util.UUID

data class Passage(
    val id: UUID,
    val page: Int,
    val text: String,
    val revision: Int,
)

data class PassageInput(
    val sessionId: UUID,
    val page: Int,
    val text: String,
    val revision: Int? = null,
)

data class ReadingQuestion(
    val questionId: UUID,
    val body: String,
)

data class ReadingBook(
    val sessionId: UUID,
    val number: Int,
    val date: LocalDate,
    val title: String,
    val author: String,
    val image: String?,
    val open: Boolean,
    val participating: Boolean,
    val attended: Boolean,
    val progress: Int?,
    val line: String?,
    val review: String?,
    val questions: List<String>,
    val passages: List<Passage>,
    @get:JsonInclude(JsonInclude.Include.NON_NULL)
    val questionEntries: List<ReadingQuestion>? = null,
)

class PassageConflict : RuntimeException("Review passage again")

class InvalidPassage : RuntimeException("Invalid passage")
