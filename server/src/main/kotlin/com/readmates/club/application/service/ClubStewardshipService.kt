package com.readmates.club.application.service

import com.readmates.club.application.PlatformAdminError
import com.readmates.club.application.PlatformAdminException
import com.readmates.club.application.model.ClubAction
import com.readmates.club.application.model.ClubActionReason
import com.readmates.club.application.model.ClubReview
import com.readmates.club.application.model.DirectoryChange
import com.readmates.club.application.model.DirectoryPreference
import com.readmates.club.application.model.StewardshipCommand
import com.readmates.club.application.port.`in`.ClubLifecycleUseCase
import com.readmates.club.application.port.`in`.ClubStewardshipUseCase
import com.readmates.club.application.port.out.ClubLifecyclePort
import com.readmates.club.application.port.out.ClubReader
import com.readmates.club.application.port.out.ClubStewardshipPort
import com.readmates.club.domain.ClubStatus
import com.readmates.club.domain.PlatformAdminRole
import com.readmates.shared.security.AccessDeniedException
import com.readmates.shared.security.CurrentMember
import com.readmates.shared.security.CurrentPlatformAdmin
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import tools.jackson.databind.ObjectMapper
import java.security.MessageDigest
import java.util.HexFormat
import java.util.UUID

@Service
class ClubStewardshipService(
    private val store: ClubStewardshipPort,
    private val lifecycle: ClubLifecycleUseCase,
    private val audit: ClubLifecyclePort,
    private val mapper: ObjectMapper,
) : ClubStewardshipUseCase {
    override fun directory() = store.directory()

    override fun preference(member: CurrentMember) = preference(member, false)

    private fun preference(
        member: CurrentMember,
        lock: Boolean,
    ): DirectoryPreference {
        val club = snapshot(member.clubId, lock)
        val host = store.reader(member.clubId, member.displayName, lock)
        if (!member.isHost || host?.role != "HOST" || host.id != member.membershipId || host.user != member.userId) {
            throw AccessDeniedException("Active club host required")
        }
        if (club.status != ClubStatus.ACTIVE) changed()
        return DirectoryPreference(club.entry, club.consent, club.public, digest(member.clubId, host, club))
    }

    @Transactional
    override fun change(
        member: CurrentMember,
        command: DirectoryChange,
    ): DirectoryPreference {
        val current = preference(member, true)
        if (current.version != command.version || (command.listed && !current.eligible)) changed()
        if (current.listed != command.listed) {
            store.consent(member.clubId, command.listed)
            val event = if (command.listed) "DIRECTORY_CONSENTED" else "DIRECTORY_WITHDRAWN"
            audit.insertAuditEvent(member.clubId, member.userId, null, event, "{}")
        }
        return preference(member, false)
    }

    override fun review(
        admin: CurrentPlatformAdmin,
        clubId: UUID,
        command: StewardshipCommand,
    ) = prepare(admin, clubId, command, false).review

    @Transactional
    override fun confirm(
        admin: CurrentPlatformAdmin,
        clubId: UUID,
        command: StewardshipCommand,
    ) {
        val plan = prepare(admin, clubId, command, true)
        if (plan.review.confirmation != command.confirmation) changed()
        when (command.action) {
            ClubAction.SUSPEND -> lifecycle.suspend(clubId, admin, command.reason.name)
            ClubAction.RESTORE -> lifecycle.restore(clubId, admin)
            ClubAction.TRANSFER -> {
                val from = requireNotNull(plan.from).id
                val to = requireNotNull(plan.to).id
                store.transfer(clubId, from, to)
                val details = mapOf("from" to from, "to" to to, "reason" to command.reason)
                audit.insertAuditEvent(clubId, admin.userId, admin.role.name, "HOST_TRANSFERRED", mapper.writeValueAsString(details))
            }
        }
    }

    private fun prepare(
        admin: CurrentPlatformAdmin,
        id: UUID,
        command: StewardshipCommand,
        lock: Boolean,
    ): Plan {
        if (admin.role != PlatformAdminRole.OWNER) throw AccessDeniedException("Platform owner required")
        val club = snapshot(id, lock)
        val transfer = command.action == ClubAction.TRANSFER
        val required = if (command.action == ClubAction.RESTORE) ClubStatus.SUSPENDED else ClubStatus.ACTIVE
        if (club.status != required || !command.validReason()) changed()
        val from = if (transfer) target(id, command.from, "HOST", lock) else null
        val to = if (transfer) target(id, command.to, "MEMBER", lock) else null
        if (to?.user == admin.userId) throw AccessDeniedException("Cannot assign yourself")
        val confirmation = digest(admin.userId, id, club, command.action, command.reason, from, to)
        val review = ClubReview(id, club.entry, club.status, command.action, command.reason, from?.name, to?.name, confirmation)
        return Plan(review, from, to)
    }

    private fun StewardshipCommand.validReason(): Boolean =
        when (action) {
            ClubAction.SUSPEND -> reason == ClubActionReason.HOST_REQUEST || reason == ClubActionReason.POLICY
            ClubAction.RESTORE -> reason == ClubActionReason.RESOLVED
            ClubAction.TRANSFER -> reason == ClubActionReason.SUCCESSION
        }

    private fun target(
        id: UUID,
        name: String,
        role: String,
        lock: Boolean,
    ) = store.reader(id, name.trim(), lock)?.takeIf { it.role == role }
        ?: throw PlatformAdminException(PlatformAdminError.INVALID_CLUB, "Check club roles")

    private fun snapshot(
        id: UUID,
        lock: Boolean,
    ) = store.snapshot(id, lock) ?: throw PlatformAdminException(PlatformAdminError.CLUB_NOT_FOUND, "Club not found")

    private fun digest(vararg fields: Any?): String =
        HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(mapper.writeValueAsBytes(fields)))

    private fun changed(): Nothing = throw PlatformAdminException(PlatformAdminError.CLUB_CHANGED, "Review club again")

    private data class Plan(
        val review: ClubReview,
        val from: ClubReader?,
        val to: ClubReader?,
    )
}
