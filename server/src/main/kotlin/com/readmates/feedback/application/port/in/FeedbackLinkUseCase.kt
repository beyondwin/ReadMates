@file:Suppress("ktlint:standard:package-name")

package com.readmates.feedback.application.port.`in`

import com.readmates.feedback.application.model.FeedbackDecision
import com.readmates.feedback.application.model.FeedbackLinkOptions
import com.readmates.feedback.application.model.FeedbackLinkRef
import com.readmates.feedback.application.model.FeedbackProposal
import com.readmates.feedback.application.model.MyFeedbackLink
import com.readmates.shared.security.CurrentMember
import java.util.UUID

interface FeedbackLinkUseCase {
    fun options(
        member: CurrentMember,
        sessionId: UUID,
    ): FeedbackLinkOptions

    fun propose(
        member: CurrentMember,
        sessionId: UUID,
        proposal: FeedbackProposal,
    ): FeedbackLinkOptions

    fun mine(
        member: CurrentMember,
        sessionId: UUID,
    ): MyFeedbackLink

    fun decide(
        member: CurrentMember,
        sessionId: UUID,
        ref: FeedbackLinkRef,
        decision: FeedbackDecision,
    ): MyFeedbackLink

    fun withdraw(
        member: CurrentMember,
        sessionId: UUID,
        ref: FeedbackLinkRef,
    ): MyFeedbackLink

    fun expireBatch()
}
