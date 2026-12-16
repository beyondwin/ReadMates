package com.readmates.session.application.service

import com.readmates.session.application.InvalidQuestionSetException
import com.readmates.session.application.PreparationConflictException
import com.readmates.session.application.model.DraftOwner
import com.readmates.session.application.model.DraftQuestion
import com.readmates.session.application.model.DraftVersions
import com.readmates.session.application.model.PreparationDraft
import com.readmates.session.application.model.UpdateQuestionDraft
import com.readmates.session.application.port.`in`.PreparationDraftUseCase
import com.readmates.session.application.port.out.PreparationDraftPort
import com.readmates.shared.security.AccessDeniedException
import com.readmates.shared.security.CurrentMember
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.util.UUID

private const val MAX_DRAFT_QUESTIONS = 5
private const val MAX_DRAFT_TEXT_LENGTH = 4000

@Service
@Transactional
class PreparationDraftService(
    private val drafts: PreparationDraftPort,
) : PreparationDraftUseCase {
    override fun read(
        member: CurrentMember,
        sessionId: UUID,
        includeText: Boolean,
    ): PreparationDraft {
        val owner = DraftOwner(member.clubId, sessionId, member.membershipId)
        val versions = lock(member, owner)
        return drafts.load(owner, versions, includeText)
    }

    override fun save(
        member: CurrentMember,
        sessionId: UUID,
        input: UpdateQuestionDraft,
    ): PreparationDraft {
        val owner = DraftOwner(member.clubId, sessionId, member.membershipId)
        val current = lock(member, owner)
        if (input.draftVersion == null || input.submissionVersion == null) throw InvalidQuestionSetException()
        if (current != DraftVersions(input.draftVersion, input.submissionVersion)) throw PreparationConflictException()
        validate(owner, input.questions)
        drafts.write(owner, current.submissionVersion, input.questions)
        return drafts.load(owner, current.next(), true)
    }

    override fun remove(
        member: CurrentMember,
        sessionId: UUID,
        expected: DraftVersions,
    ): PreparationDraft {
        val owner = DraftOwner(member.clubId, sessionId, member.membershipId)
        if (lock(member, owner) != expected) throw PreparationConflictException()
        drafts.delete(owner)
        return PreparationDraft(expected.draftVersion + 1, expected.submissionVersion)
    }

    override fun expireBatch() {
        drafts.lockExpiredBatch().forEach { drafts.discardExpired(it) }
    }

    private fun lock(
        member: CurrentMember,
        owner: DraftOwner,
    ): DraftVersions {
        if (!member.isActive) throw AccessDeniedException("Active member required")
        val current = drafts.lockParticipant(owner, member.userId) ?: throw AccessDeniedException("Active participant required")
        return if (drafts.discardExpired(owner)) current.next() else current
    }

    private fun validate(
        owner: DraftOwner,
        questions: List<DraftQuestion>,
    ) {
        if (questions.size !in 1..MAX_DRAFT_QUESTIONS || questions.any { it.text.length > MAX_DRAFT_TEXT_LENGTH }) {
            throw InvalidQuestionSetException()
        }
        val ids = questions.mapNotNull { it.questionId }
        if (ids.isNotEmpty() && (ids.distinct().size != ids.size || !drafts.ownedQuestionIds(owner).containsAll(ids))) {
            throw InvalidQuestionSetException()
        }
    }

    private fun DraftVersions.next() = copy(draftVersion = draftVersion + 1)
}
