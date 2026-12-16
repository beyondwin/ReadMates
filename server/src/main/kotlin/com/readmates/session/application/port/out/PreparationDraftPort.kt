package com.readmates.session.application.port.out

import com.readmates.session.application.model.DraftOwner
import com.readmates.session.application.model.DraftQuestion
import com.readmates.session.application.model.DraftVersions
import com.readmates.session.application.model.PreparationDraft
import java.util.UUID

interface PreparationDraftPort {
    fun lockParticipant(
        owner: DraftOwner,
        userId: UUID,
    ): DraftVersions?

    fun ownedQuestionIds(owner: DraftOwner): Set<UUID>

    fun load(
        owner: DraftOwner,
        versions: DraftVersions,
        includeText: Boolean,
    ): PreparationDraft

    fun write(
        owner: DraftOwner,
        submissionVersion: Long,
        questions: List<DraftQuestion>,
    )

    fun delete(owner: DraftOwner)

    fun discardExpired(owner: DraftOwner): Boolean

    fun lockExpiredBatch(): List<DraftOwner>
}
