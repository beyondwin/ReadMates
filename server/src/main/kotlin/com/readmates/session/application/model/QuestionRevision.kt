package com.readmates.session.application.model

import com.readmates.session.application.InvalidQuestionSetException
import com.readmates.session.application.PreparationConflictException
import java.util.UUID

private const val MAX_QUESTIONS = 5

internal data class QuestionRevision(
    val id: UUID,
    val priority: Int,
    val text: String,
    val thought: String?,
    val version: Long,
) {
    fun edit(
        priority: Int,
        text: String,
        thought: String? = this.thought,
    ): QuestionRevision =
        copy(
            priority = priority,
            text = text,
            thought = thought,
            version = if (text == this.text && thought == this.thought) version else version + 1,
        )

    fun result() = QuestionResult(priority, text, thought, id.toString(), version)
}

private fun ReplaceQuestionsCommand.validatedItems(): List<ReplaceQuestionCommandItem> {
    val items = questions.map { it.copy(text = it.text.trim()) }.sortedBy { it.priority }
    val ids = items.mapNotNull { it.questionId }
    if (
        items.size > MAX_QUESTIONS ||
        items.any { it.priority !in 1..MAX_QUESTIONS || it.text.isEmpty() } ||
        items.distinctBy { it.priority }.size != items.size ||
        ids.distinct().size != ids.size
    ) {
        throw InvalidQuestionSetException()
    }

    val legacy = submissionVersion == null
    if ((legacy && (ids.isNotEmpty() || draftVersion != null)) || (!legacy && sessionId == null)) {
        throw InvalidQuestionSetException()
    }
    return items
}

internal fun ReplaceQuestionsCommand.revise(existing: List<QuestionRevision>): List<QuestionRevision> {
    val items = validatedItems()
    val byId = existing.associateBy { it.id }
    val legacy = submissionVersion == null
    return items.map { item ->
        val previous =
            when {
                item.questionId != null -> byId[item.questionId] ?: throw PreparationConflictException()
                legacy -> legacyMatch(item, items, existing)
                else -> null
            }
        previous?.edit(item.priority, item.text) ?: QuestionRevision(UUID.randomUUID(), item.priority, item.text, null, 1)
    }
}

// A legacy replacement has no stable identifier. Retain unchanged entries only
// when the correspondence is unambiguous. Never infer an author from the text.
private fun legacyMatch(
    item: ReplaceQuestionCommandItem,
    items: List<ReplaceQuestionCommandItem>,
    existing: List<QuestionRevision>,
): QuestionRevision? {
    val matches = existing.filter { it.text == item.text }
    if (matches.isEmpty()) return null
    if (matches.size != 1 || items.count { it.text == item.text } != 1) throw PreparationConflictException()
    return matches.single()
}
