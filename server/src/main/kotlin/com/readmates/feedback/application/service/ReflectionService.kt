package com.readmates.feedback.application.service

import com.readmates.feedback.application.FeedbackDocumentException
import com.readmates.feedback.application.FeedbackDocumentParser
import com.readmates.feedback.application.model.InvalidInsight
import com.readmates.feedback.application.model.InvalidReflection
import com.readmates.feedback.application.model.ReflectionConflict
import com.readmates.feedback.application.model.ReflectionEntry
import com.readmates.feedback.application.model.ReflectionNote
import com.readmates.feedback.application.model.ReflectionSheet
import com.readmates.feedback.application.model.ReflectionSource
import com.readmates.feedback.application.model.RequestInsight
import com.readmates.feedback.application.model.WriteReflection
import com.readmates.feedback.application.port.`in`.ReflectionQuoteReader
import com.readmates.feedback.application.port.`in`.ReflectionUseCase
import com.readmates.feedback.application.port.out.FeedbackLinkPort
import com.readmates.feedback.application.port.out.ReflectionInsightPort
import com.readmates.feedback.application.port.out.ReflectionPort
import com.readmates.shared.security.AccessDeniedException
import com.readmates.shared.security.CurrentMember
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.util.UUID

private const val MAX_NOTE_LENGTH = 500

@Service
@Transactional
class ReflectionService(
    private val store: ReflectionPort,
    private val links: FeedbackLinkPort,
    private val analysis: ReflectionInsightPort,
) : ReflectionUseCase,
    ReflectionQuoteReader {
    private val parser = FeedbackDocumentParser()

    private fun requireAccess(member: CurrentMember) {
        if (!member.isActive || !links.permitted(member, false)) throw AccessDeniedException("Active membership required")
    }

    override fun quotes(
        member: CurrentMember,
        request: RequestInsight,
    ): Pair<String, String> {
        requireAccess(member)
        val entries = store.sources(member, request.firstId to request.secondId).mapNotNull(::excerpt)
        if (entries.size != 2 || entries.first().sessionId == entries.last().sessionId) throw ReflectionConflict()
        val (recent, past) = entries
        if (past.linkId != request.firstId || recent.linkId != request.secondId) throw InvalidInsight()
        return (past.quote ?: throw InvalidInsight()) to (recent.quote ?: throw InvalidInsight())
    }

    override fun read(member: CurrentMember): ReflectionSheet {
        requireAccess(member)
        val entries = store.sources(member).mapNotNull(::excerpt)
        val ids = entries.map { it.linkId }.toSet()
        val notes = store.notes(member).filter { it.firstId in ids && it.secondId in ids }
        return ReflectionSheet(entries, notes, analysis.enabled)
    }

    override fun write(
        member: CurrentMember,
        command: WriteReflection,
    ): ReflectionSheet {
        val text = command.body.trim()
        if (text.length !in 1..MAX_NOTE_LENGTH) throw InvalidReflection()
        val sheet = read(member)
        val (first, second) = sheet.pair(command.firstId, command.secondId)
        val updated = ReflectionNote(first, second, text, UUID.randomUUID())
        store.save(member, updated, command.version)
        return sheet.copy(notes = sheet.notes.filterNot { it.firstId == first && it.secondId == second } + updated)
    }

    override fun remove(
        member: CurrentMember,
        firstId: UUID,
        secondId: UUID,
        version: UUID,
    ): ReflectionSheet {
        val sheet = read(member)
        val (first, second) = sheet.pair(firstId, secondId)
        val note =
            sheet.notes.singleOrNull { it.firstId == first && it.secondId == second && it.version == version }
                ?: throw ReflectionConflict()
        store.remove(member, note)
        return sheet.copy(notes = sheet.notes - note)
    }

    private fun ReflectionSheet.pair(
        a: UUID,
        b: UUID,
    ): Pair<UUID, UUID> {
        if (a == b) throw InvalidReflection()
        val pair = entries.filter { it.linkId == a || it.linkId == b }
        if (pair.size != 2 || pair.first().sessionId == pair.last().sessionId) throw ReflectionConflict()
        return if (a.toString() < b.toString()) a to b else b to a
    }

    private fun excerpt(doc: ReflectionSource): ReflectionEntry? {
        val participants =
            try {
                parser.parse(doc.source).participants
            } catch (_: FeedbackDocumentException) {
                return null
            }
        val index = participants.indices.firstOrNull { feedbackBlockKey(doc.documentId, it) == doc.blockKey } ?: return null
        val speaker = participants[index]
        return ReflectionEntry(
            doc.linkId,
            doc.sessionId,
            doc.sessionNumber,
            doc.bookTitle,
            doc.date,
            speaker.revealingQuote.quote.ifBlank { null },
            speaker.revealingQuote.note.ifBlank { speaker.contributionBullets.firstOrNull() },
            speaker.actionItems.firstOrNull(),
        )
    }
}
