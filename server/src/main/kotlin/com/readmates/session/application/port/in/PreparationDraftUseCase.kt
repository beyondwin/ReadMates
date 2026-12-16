@file:Suppress("ktlint:standard:package-name")

package com.readmates.session.application.port.`in`

import com.readmates.session.application.model.DraftVersions
import com.readmates.session.application.model.PreparationDraft
import com.readmates.session.application.model.UpdateQuestionDraft
import com.readmates.shared.security.CurrentMember
import java.util.UUID

interface PreparationDraftUseCase {
    fun read(
        member: CurrentMember,
        sessionId: UUID,
        includeText: Boolean,
    ): PreparationDraft

    fun save(
        member: CurrentMember,
        sessionId: UUID,
        input: UpdateQuestionDraft,
    ): PreparationDraft

    fun remove(
        member: CurrentMember,
        sessionId: UUID,
        expected: DraftVersions,
    ): PreparationDraft

    fun expireBatch()
}
