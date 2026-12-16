package com.readmates.feedback.application.model

import java.time.OffsetDateTime
import java.util.UUID

enum class FeedbackLinkStatus { PENDING, ACCEPTED }

enum class FeedbackDecision { ACCEPT, DECLINE }

class FeedbackLinkConflict : RuntimeException("Feedback link changed")

data class FeedbackScope(
    val clubId: UUID,
    val sessionId: UUID,
    val documentId: UUID,
)

data class FeedbackAttendee(
    val membershipId: UUID,
    val displayName: String,
    val accountName: String,
)

data class FeedbackProposal(
    val documentVersion: UUID,
    val blockKey: UUID,
    val membershipId: UUID,
    val requestId: UUID,
)

data class FeedbackLinkRef(
    val documentVersion: UUID,
    val proposalId: UUID,
    val version: Long,
)

data class FeedbackLink(
    val proposalId: UUID,
    val blockKey: UUID,
    val status: FeedbackLinkStatus,
    val version: Long,
    val expiresAt: OffsetDateTime?,
)

data class MyFeedbackLink(
    val documentVersion: UUID,
    val link: FeedbackLink?,
)

data class FeedbackLinkOptions(
    val documentVersion: UUID,
    val attendees: List<FeedbackAttendee>,
    val occupiedBlockKeys: List<UUID>,
    val occupiedMembershipIds: List<UUID>,
)

data class FeedbackReservation(
    val membershipId: UUID,
    val blockKey: UUID,
    val requestId: UUID,
)
