package com.readmates.feedback.application.service

import com.readmates.feedback.application.FeedbackDocumentError
import com.readmates.feedback.application.FeedbackDocumentException
import com.readmates.feedback.application.FeedbackDocumentParser
import com.readmates.feedback.application.model.FeedbackAttendee
import com.readmates.feedback.application.model.FeedbackDecision
import com.readmates.feedback.application.model.FeedbackLinkConflict
import com.readmates.feedback.application.model.FeedbackLinkOptions
import com.readmates.feedback.application.model.FeedbackLinkRef
import com.readmates.feedback.application.model.FeedbackLinkStatus
import com.readmates.feedback.application.model.FeedbackProposal
import com.readmates.feedback.application.model.FeedbackReservation
import com.readmates.feedback.application.model.FeedbackScope
import com.readmates.feedback.application.model.MyFeedbackLink
import com.readmates.feedback.application.port.`in`.FeedbackLinkUseCase
import com.readmates.feedback.application.port.out.FeedbackDocumentStorePort
import com.readmates.feedback.application.port.out.FeedbackLinkPort
import com.readmates.shared.security.AccessDeniedException
import com.readmates.shared.security.CurrentMember
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.util.UUID

@Service
@Transactional
class FeedbackLinkService(
    private val documents: FeedbackDocumentStorePort,
    private val links: FeedbackLinkPort,
) : FeedbackLinkUseCase {
    private val parser = FeedbackDocumentParser()

    override fun options(
        member: CurrentMember,
        sessionId: UUID,
    ): FeedbackLinkOptions {
        val context = load(member, sessionId, true)
        return context.options(links.reservations(context.scope))
    }

    override fun propose(
        member: CurrentMember,
        sessionId: UUID,
        proposal: FeedbackProposal,
    ): FeedbackLinkOptions {
        val context = load(member, sessionId, true)
        context.validate(proposal)
        val reserved = links.reservations(context.scope)
        val requested = FeedbackReservation(proposal.membershipId, proposal.blockKey, proposal.requestId)
        if (requested in reserved) return context.options(reserved)
        if (reserved.any { it.membershipId == proposal.membershipId || it.blockKey == proposal.blockKey }) {
            throw FeedbackLinkConflict()
        }
        links.create(context.scope, proposal)
        return context.options(reserved + requested)
    }

    override fun mine(
        member: CurrentMember,
        sessionId: UUID,
    ): MyFeedbackLink = current(load(member, sessionId, false), member.membershipId)

    override fun decide(
        member: CurrentMember,
        sessionId: UUID,
        ref: FeedbackLinkRef,
        decision: FeedbackDecision,
    ): MyFeedbackLink = change(member, sessionId, ref, decision)

    override fun withdraw(
        member: CurrentMember,
        sessionId: UUID,
        ref: FeedbackLinkRef,
    ): MyFeedbackLink = change(member, sessionId, ref, null)

    private fun change(
        member: CurrentMember,
        sessionId: UUID,
        ref: FeedbackLinkRef,
        decision: FeedbackDecision?,
    ): MyFeedbackLink {
        val context = load(member, sessionId, false)
        val before = current(context, member.membershipId)
        if (before.documentVersion != ref.documentVersion) throw FeedbackLinkConflict()
        // A non-identifying receipt allows safe retry after a lost decline or withdrawal response.
        val receipt = UUID.nameUUIDFromBytes("remove/${member.membershipId}/${ref.proposalId}/${ref.version}/$decision".toByteArray())
        if (before.link == null && decision != FeedbackDecision.ACCEPT && links.wasRemoved(context.scope, receipt)) return before
        val link = before.link ?: throw FeedbackLinkConflict()
        if (link.proposalId != ref.proposalId) throw FeedbackLinkConflict()
        val accepted = link.status == FeedbackLinkStatus.ACCEPTED
        when {
            accepted && decision == FeedbackDecision.ACCEPT && ref.version == link.version - 1 -> return before
            ref.version != link.version || accepted != (decision == null) -> throw FeedbackLinkConflict()
            decision == FeedbackDecision.ACCEPT -> links.accept(context.scope, link)
            else -> links.remove(context.scope, link, receipt)
        }
        return current(context, member.membershipId)
    }

    private fun current(
        context: LinkContext,
        membershipId: UUID,
    ): MyFeedbackLink {
        val link = links.find(context.scope, membershipId)
        return MyFeedbackLink(context.scope.documentId, link?.takeIf { it.blockKey in context.blocks })
    }

    override fun expireBatch() = links.expireBatch()

    private fun load(
        member: CurrentMember,
        sessionId: UUID,
        host: Boolean,
    ): LinkContext {
        if (!member.isActive || (host && !member.isHost) || !links.permitted(member, host)) {
            throw AccessDeniedException("Active membership required")
        }
        if (!links.lockClosedSession(member.clubId, sessionId)) throw missingDocument()
        val document = documents.findLatestDocument(member.clubId, sessionId) ?: throw missingDocument()
        val scope = FeedbackScope(member.clubId, sessionId, document.documentId)
        val attendees = links.attendees(scope)
        if (!host && attendees.none { it.membershipId == member.membershipId }) {
            throw AccessDeniedException("Attendance required")
        }
        val blocks =
            parser
                .parse(document.sourceText)
                .participants.indices
                .map { feedbackBlockKey(document.documentId, it) }
        links.purgeObsolete(scope)
        return LinkContext(scope, attendees, blocks)
    }

    private fun missingDocument() = FeedbackDocumentException(FeedbackDocumentError.NOT_FOUND, "Feedback document not found")
}

private data class LinkContext(
    val scope: FeedbackScope,
    val attendees: List<FeedbackAttendee>,
    val blocks: List<UUID>,
) {
    fun validate(proposal: FeedbackProposal) {
        if (scope.documentId != proposal.documentVersion || proposal.blockKey !in blocks ||
            attendees.none { it.membershipId == proposal.membershipId }
        ) {
            throw FeedbackLinkConflict()
        }
    }

    // Ordering must not disclose which membership owns a given block.
    fun options(reservations: List<FeedbackReservation>) =
        FeedbackLinkOptions(
            scope.documentId,
            attendees,
            reservations.map { it.blockKey }.sorted(),
            reservations.map { it.membershipId }.sorted(),
        )
}
