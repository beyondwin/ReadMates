package com.readmates.club.application.service

import com.readmates.club.application.PlatformAdminError
import com.readmates.club.application.PlatformAdminException
import com.readmates.club.application.model.FirstHostAction
import com.readmates.club.application.model.FirstHostCommand
import com.readmates.club.application.model.FirstHostPreview
import com.readmates.club.application.model.FirstHostResult
import com.readmates.club.application.model.FirstHostState
import com.readmates.club.application.model.FirstHostStatus
import com.readmates.club.application.model.PlatformAdminEmailDeliveryStatus
import com.readmates.club.application.port.`in`.ClubLifecycleUseCase
import com.readmates.club.application.port.`in`.FirstHostUseCase
import com.readmates.club.application.port.out.CreatePlatformAdminHostInvitationCommand
import com.readmates.club.application.port.out.FirstHostPort
import com.readmates.club.application.port.out.GeneratePlatformAdminInvitationTokenPort
import com.readmates.club.application.port.out.HostSetup
import com.readmates.club.application.port.out.PlatformAdminExistingUser
import com.readmates.club.application.port.out.PlatformAdminOnboardingPort
import com.readmates.club.application.port.out.SendPlatformAdminHostInvitationEmailPort
import com.readmates.club.domain.ClubStatus
import com.readmates.shared.security.AccessDeniedException
import com.readmates.shared.security.PlatformActor
import com.readmates.shared.security.PlatformCapability
import org.springframework.beans.factory.annotation.Value
import org.springframework.stereotype.Service
import org.springframework.transaction.support.TransactionTemplate
import java.security.MessageDigest
import java.time.OffsetDateTime
import java.time.ZoneOffset
import java.util.HexFormat
import java.util.UUID

private const val INVITE_DAYS = 30L
private const val EMAIL_LIMIT = 320
private const val NAME_LIMIT = 50
private val address = Regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$")

@Service
@Suppress("LongParameterList")
class FirstHostService(
    private val store: FirstHostPort,
    private val onboarding: PlatformAdminOnboardingPort,
    private val lifecycle: ClubLifecycleUseCase,
    private val tokens: GeneratePlatformAdminInvitationTokenPort,
    private val mail: SendPlatformAdminHostInvitationEmailPort,
    private val transaction: TransactionTemplate,
    @param:Value("\${readmates.app-base-url:http://localhost:3000}")
    private val baseUrl: String,
) : FirstHostUseCase {
    override fun status(
        admin: PlatformActor,
        clubId: UUID,
    ): FirstHostStatus {
        requireAccess(admin, PlatformCapability.VIEW_CLUBS)
        return load(clubId).statusFor(admin)
    }

    override fun preview(
        admin: PlatformActor,
        clubId: UUID,
        command: FirstHostCommand,
    ): FirstHostPreview {
        requireAccess(admin, PlatformCapability.RECOVER_FIRST_HOST)
        return review(admin, load(clubId), command, false).preview
    }

    override fun commit(
        admin: PlatformActor,
        clubId: UUID,
        command: FirstHostCommand,
    ): FirstHostResult {
        requireAccess(admin, PlatformCapability.RECOVER_FIRST_HOST)
        val confirmation = command.confirmation ?: changed()
        val eventId = UUID.nameUUIDFromBytes(digest(admin.adminId, clubId, command.fingerprint(), confirmation).toByteArray())
        val pending =
            transaction.execute {
                store.lockClub(clubId)
                if (store.applied(eventId)) return@execute null
                val setup = load(clubId)
                val target = review(admin, setup, command, true)
                if (target.preview.confirmation != confirmation) changed()
                val delivery = apply(admin, setup, target)
                store.record(eventId, clubId, admin.adminId, command.reason, command.action)
                delivery
            }
        pending?.let { send(it) }
        return FirstHostResult(clubId, command.action)
    }

    private fun review(
        admin: PlatformActor,
        setup: HostSetup,
        command: FirstHostCommand,
        lock: Boolean,
    ): Target {
        val status = setup.statusFor(admin)
        if (command.version != status.version || command.action !in status.actions || command.reason != status.state) changed()
        val email = command.email.trim().lowercase()
        if (email.length > EMAIL_LIMIT || !address.matches(email)) invalid()
        val user = verifiedAccount(admin, setup, email, lock)
        val name =
            when (command.action) {
                FirstHostAction.ASSIGN -> user?.name ?: invalid()
                FirstHostAction.INVITE -> command.name.trim().takeIf { user == null && it.length in 1..NAME_LIMIT } ?: invalid()
                FirstHostAction.RESEND -> setup.invitation?.takeIf { it.email.equals(email, true) }?.name ?: invalid()
            }
        val proof = digest(admin.adminId, setup.id, command.fingerprint(), user?.userId, name)
        return Target(FirstHostPreview(setup.id, setup.name, setup.slug, name, email, command.action, proof), user?.userId)
    }

    private fun verifiedAccount(
        admin: PlatformActor,
        setup: HostSetup,
        email: String,
        lock: Boolean,
    ): PlatformAdminExistingUser? {
        val user = store.target(email, lock)
        if (user != null &&
            (!user.email.equals(email, true) || user.userId == admin.adminId || store.hasMembership(setup.id, user.userId))
        ) {
            invalid()
        }
        return user
    }

    private fun apply(
        admin: PlatformActor,
        setup: HostSetup,
        target: Target,
    ): Delivery? {
        val preview = target.preview
        if (preview.action == FirstHostAction.ASSIGN) {
            onboarding.upsertHostMembership(setup.id, checkNotNull(target.userId), preview.name)
            lifecycle.activateAfterFirstHostJoin(setup.id)
            return null
        }
        val token = tokens.generate()
        val invitationId =
            if (preview.action == FirstHostAction.RESEND) {
                val id = checkNotNull(setup.invitation).id
                if (!store.rotateLink(id, token.tokenHash)) changed()
                id
            } else {
                val id = UUID.randomUUID()
                onboarding.createHostInvitation(
                    CreatePlatformAdminHostInvitationCommand(
                        id,
                        setup.id,
                        admin.adminId,
                        preview.email,
                        preview.name,
                        token.tokenHash,
                        OffsetDateTime.now(ZoneOffset.UTC).plusDays(INVITE_DAYS),
                    ),
                )
                id
            }
        return Delivery(invitationId, preview, "${baseUrl.trimEnd('/')}/clubs/${setup.slug}/invite/${token.rawToken}")
    }

    private fun send(delivery: Delivery) {
        val status =
            try {
                mail.send(delivery.target.email, delivery.target.clubName, delivery.url)
            } catch (_: Exception) {
                PlatformAdminEmailDeliveryStatus.FAILED
            }
        onboarding.recordDelivery(delivery.id, status)
    }

    private fun load(id: UUID): HostSetup =
        store.load(id) ?: throw PlatformAdminException(PlatformAdminError.CLUB_NOT_FOUND, "Club not found")

    private fun requireAccess(
        admin: PlatformActor,
        capability: PlatformCapability,
    ) {
        if (!admin.can(capability)) throw AccessDeniedException("First host action not permitted")
    }

    private fun changed(): Nothing = throw PlatformAdminException(PlatformAdminError.FIRST_HOST_CHANGED, "Review first host again")

    private fun invalid(): Nothing = throw PlatformAdminException(PlatformAdminError.FIRST_HOST_TARGET_INVALID, "Invalid first host target")

    private data class Target(
        val preview: FirstHostPreview,
        val userId: UUID?,
    )

    private data class Delivery(
        val id: UUID,
        val target: FirstHostPreview,
        val url: String,
    )
}

private fun HostSetup.statusFor(admin: PlatformActor): FirstHostStatus {
    val state = currentState()
    val allowed =
        when (state) {
            FirstHostState.MISSING, FirstHostState.REVOKED, FirstHostState.EXPIRED ->
                listOf(FirstHostAction.INVITE, FirstHostAction.ASSIGN)
            FirstHostState.FAILED -> listOf(FirstHostAction.RESEND)
            else -> emptyList()
        }
    return FirstHostStatus(
        id,
        state,
        invitation?.delivery,
        invitation?.expiresAt,
        OffsetDateTime.now(ZoneOffset.UTC),
        if (admin.can(PlatformCapability.RECOVER_FIRST_HOST)) allowed else emptyList(),
        digest(id, revision, state, invitation?.id, invitation?.revision, invitation?.expiresAt, invitation?.delivery),
    )
}

private fun HostSetup.currentState(): FirstHostState =
    when {
        hasHost -> FirstHostState.ASSIGNED
        status != ClubStatus.SETUP_REQUIRED || previouslyAssigned || liveCount > 1 -> FirstHostState.BLOCKED
        invitation == null -> FirstHostState.MISSING
        !invitation.platformIssued -> FirstHostState.BLOCKED
        invitation.status == "REVOKED" -> FirstHostState.REVOKED
        !invitation.live -> FirstHostState.EXPIRED
        invitation.delivery == PlatformAdminEmailDeliveryStatus.FAILED -> FirstHostState.FAILED
        else -> FirstHostState.INVITED
    }

private fun FirstHostCommand.fingerprint(): String = digest(version, action, reason, email, name)

private fun digest(vararg fields: Any?): String {
    val input = fields.joinToString("") { "${it.toString().length}:$it" }
    return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(input.toByteArray()))
}
