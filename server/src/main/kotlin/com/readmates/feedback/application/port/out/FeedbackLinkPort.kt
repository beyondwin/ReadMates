package com.readmates.feedback.application.port.out

import com.readmates.feedback.application.model.FeedbackAttendee
import com.readmates.feedback.application.model.FeedbackLink
import com.readmates.feedback.application.model.FeedbackProposal
import com.readmates.feedback.application.model.FeedbackReservation
import com.readmates.feedback.application.model.FeedbackScope
import com.readmates.shared.security.CurrentMember
import java.util.UUID

interface FeedbackLinkPort {
    fun permitted(
        member: CurrentMember,
        host: Boolean,
    ): Boolean

    fun lockClosedSession(
        clubId: UUID,
        sessionId: UUID,
    ): Boolean

    fun attendees(scope: FeedbackScope): List<FeedbackAttendee>

    fun purgeObsolete(scope: FeedbackScope)

    fun reservations(scope: FeedbackScope): List<FeedbackReservation>

    fun create(
        scope: FeedbackScope,
        proposal: FeedbackProposal,
    )

    fun find(
        scope: FeedbackScope,
        membershipId: UUID,
    ): FeedbackLink?

    fun accept(
        scope: FeedbackScope,
        link: FeedbackLink,
    )

    fun wasRemoved(
        scope: FeedbackScope,
        receipt: UUID,
    ): Boolean

    fun remove(
        scope: FeedbackScope,
        link: FeedbackLink,
        receipt: UUID,
    )

    fun expireBatch()
}
