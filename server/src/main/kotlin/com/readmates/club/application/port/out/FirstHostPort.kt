package com.readmates.club.application.port.out

import com.readmates.club.application.model.FirstHostAction
import com.readmates.club.application.model.FirstHostState
import com.readmates.club.application.model.PlatformAdminEmailDeliveryStatus
import com.readmates.club.domain.ClubStatus
import java.time.OffsetDateTime
import java.util.UUID

data class HostSetup(
    val id: UUID,
    val slug: String,
    val name: String,
    val status: ClubStatus,
    val revision: String,
    val hasHost: Boolean,
    val previouslyAssigned: Boolean,
    val liveCount: Int,
    val invitation: HostInvite?,
)

data class HostInvite(
    val id: UUID,
    val email: String,
    val name: String,
    val status: String,
    val live: Boolean,
    val platformIssued: Boolean,
    val expiresAt: OffsetDateTime,
    val delivery: PlatformAdminEmailDeliveryStatus?,
    val revision: String,
)

interface FirstHostPort {
    fun lockClub(id: UUID)

    fun load(id: UUID): HostSetup?

    fun target(
        email: String,
        lock: Boolean,
    ): PlatformAdminExistingUser?

    fun hasMembership(
        clubId: UUID,
        userId: UUID,
    ): Boolean

    fun rotateLink(
        id: UUID,
        hash: String,
    ): Boolean

    fun applied(eventId: UUID): Boolean

    fun record(
        eventId: UUID,
        clubId: UUID,
        owner: UUID,
        reason: FirstHostState,
        action: FirstHostAction,
    )
}
