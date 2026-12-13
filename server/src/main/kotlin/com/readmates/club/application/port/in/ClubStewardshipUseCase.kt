@file:Suppress("ktlint:standard:package-name")

package com.readmates.club.application.port.`in`

import com.readmates.club.application.model.ClubReview
import com.readmates.club.application.model.DirectoryChange
import com.readmates.club.application.model.DirectoryEntry
import com.readmates.club.application.model.DirectoryPreference
import com.readmates.club.application.model.StewardshipCommand
import com.readmates.shared.security.CurrentMember
import com.readmates.shared.security.CurrentPlatformAdmin
import java.util.UUID

interface ClubStewardshipUseCase {
    fun directory(): List<DirectoryEntry>

    fun preference(member: CurrentMember): DirectoryPreference

    fun change(
        member: CurrentMember,
        command: DirectoryChange,
    ): DirectoryPreference

    fun review(
        admin: CurrentPlatformAdmin,
        clubId: UUID,
        command: StewardshipCommand,
    ): ClubReview

    fun confirm(
        admin: CurrentPlatformAdmin,
        clubId: UUID,
        command: StewardshipCommand,
    )
}
