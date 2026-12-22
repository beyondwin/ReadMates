package com.readmates.notification.application.model

import java.util.UUID

enum class ProviderDecision { ACCEPTED, REJECTED, REOPEN }

enum class ReopenReason { MISREAD, CONFLICTING_LOG }

data class MailReconciliation(
    val clubId: UUID,
    val eventId: UUID,
    val deliveryId: UUID,
    val attemptId: UUID,
    val decision: ProviderDecision,
    val reviewId: UUID? = null,
    val previousDecision: ProviderDecision? = null,
    val reason: ReopenReason? = null,
) {
    val nextReviewId: UUID = UUID.randomUUID()

    fun valid(): Boolean =
        when (decision) {
            ProviderDecision.REOPEN ->
                reviewId != null && previousDecision != null && previousDecision != ProviderDecision.REOPEN && reason != null
            else -> previousDecision == null && reason == null
        }
}
