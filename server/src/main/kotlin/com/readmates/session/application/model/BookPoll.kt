package com.readmates.session.application.model

import java.text.Normalizer
import java.time.LocalDate
import java.time.OffsetDateTime
import java.util.UUID

private const val MAX_BOOK_FIELD = 255
private val spacing = Regex("\\p{Z}+")
private val hiddenCharacters = Regex("[\\p{Cc}\\p{Cf}\\p{Cs}]")

data class BookChoice(
    val title: String,
    val author: String,
) {
    fun validated() = BookChoice(clean(title), clean(author))

    // Compare title and author separately, retaining the original casing and typography for display.
    fun comparisonKey() = key(title) to key(author)

    private fun clean(value: String): String {
        val text = Normalizer.normalize(value, Normalizer.Form.NFC).replace(spacing, " ").trim()
        if (text.length !in 1..MAX_BOOK_FIELD || hiddenCharacters.containsMatchIn(value)) throw InvalidBookPoll()
        return text
    }

    private fun key(value: String): String {
        val compact = value.filterNot { it.isWhitespace() }
        return Normalizer.normalize(compact, Normalizer.Form.NFKC).uppercase().lowercase()
    }
}

data class CreateBookPoll(
    val readingDate: LocalDate,
    val deadline: OffsetDateTime,
    val books: List<BookChoice>,
)

data class BookCandidate(
    val position: Int,
    val title: String,
    val author: String,
    val votes: Int,
)

data class BookPoll(
    val id: UUID,
    val readingDate: LocalDate,
    val deadline: OffsetDateTime,
    val closed: Boolean,
    val selected: Int?,
    val reason: String?,
    val books: List<BookCandidate>,
    val myVote: Int?,
    val hostSessionId: UUID? = null,
    val currentMeeting: Boolean = false,
    val meetingDate: LocalDate? = null,
)

class BookPollConflict : RuntimeException()

class InvalidBookPoll : RuntimeException()
