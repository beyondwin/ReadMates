package com.readmates.club.application.model

import java.time.OffsetDateTime
import java.util.UUID

enum class FirstHostState {
    MISSING,
    EXPIRED,
    REVOKED,
    INVITED,
    FAILED,
    ASSIGNED,
    BLOCKED,
}

enum class FirstHostAction {
    ASSIGN,
    INVITE,
    RESEND,
}

data class FirstHostStatus(
    val clubId: UUID,
    val state: FirstHostState,
    val delivery: PlatformAdminEmailDeliveryStatus?,
    val expiresAt: OffsetDateTime?,
    val checkedAt: OffsetDateTime,
    val actions: List<FirstHostAction>,
    val version: String,
)

data class FirstHostCommand(
    val version: String,
    val action: FirstHostAction,
    val reason: FirstHostState,
    val email: String,
    val name: String = "",
    val confirmation: String? = null,
)

data class FirstHostPreview(
    val clubId: UUID,
    val clubName: String,
    val slug: String,
    val name: String,
    val email: String,
    val action: FirstHostAction,
    val confirmation: String,
)

data class FirstHostResult(
    val clubId: UUID,
    val action: FirstHostAction,
)
