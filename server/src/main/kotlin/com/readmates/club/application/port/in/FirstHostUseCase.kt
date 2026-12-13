@file:Suppress("ktlint:standard:package-name")

package com.readmates.club.application.port.`in`

import com.readmates.club.application.model.FirstHostCommand
import com.readmates.club.application.model.FirstHostPreview
import com.readmates.club.application.model.FirstHostResult
import com.readmates.club.application.model.FirstHostStatus
import com.readmates.shared.security.PlatformActor
import java.util.UUID

interface FirstHostUseCase {
    fun status(
        admin: PlatformActor,
        clubId: UUID,
    ): FirstHostStatus

    fun preview(
        admin: PlatformActor,
        clubId: UUID,
        command: FirstHostCommand,
    ): FirstHostPreview

    fun commit(
        admin: PlatformActor,
        clubId: UUID,
        command: FirstHostCommand,
    ): FirstHostResult
}
