package com.readmates.club.application.model

import com.readmates.club.domain.ClubStatus
import java.util.UUID

data class DirectoryEntry(
    val slug: String,
    val name: String,
    val tagline: String,
)

data class DirectoryPreference(
    val entry: DirectoryEntry,
    val listed: Boolean,
    val eligible: Boolean,
    val version: String,
)

data class DirectoryChange(
    val listed: Boolean,
    val version: String,
)

enum class ClubAction { SUSPEND, RESTORE, TRANSFER }

enum class ClubActionReason { HOST_REQUEST, POLICY, RESOLVED, SUCCESSION }

data class StewardshipCommand(
    val action: ClubAction,
    val reason: ClubActionReason,
    val from: String = "",
    val to: String = "",
    val confirmation: String? = null,
)

data class ClubReview(
    val clubId: UUID,
    val club: DirectoryEntry,
    val status: ClubStatus,
    val action: ClubAction,
    val reason: ClubActionReason,
    val from: String?,
    val to: String?,
    val confirmation: String,
)
