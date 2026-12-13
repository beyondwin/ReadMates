@file:Suppress("ktlint:standard:package-name")

package com.readmates.club.adapter.`in`.web

import com.readmates.club.application.model.FirstHostCommand
import com.readmates.club.application.port.`in`.FirstHostUseCase
import com.readmates.shared.security.CurrentPlatformAdmin
import com.readmates.shared.security.toPlatformActor
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController
import java.util.UUID

@RestController
@RequestMapping("/api/admin/clubs/{clubId}/first-host")
class FirstHostController(
    private val recovery: FirstHostUseCase,
) {
    @GetMapping
    fun status(
        admin: CurrentPlatformAdmin,
        @PathVariable clubId: UUID,
    ) = recovery.status(admin.toPlatformActor(), clubId)

    @PostMapping("/preview")
    fun preview(
        admin: CurrentPlatformAdmin,
        @PathVariable clubId: UUID,
        @RequestBody request: FirstHostCommand,
    ) = recovery.preview(admin.toPlatformActor(), clubId, request)

    @PostMapping
    fun commit(
        admin: CurrentPlatformAdmin,
        @PathVariable clubId: UUID,
        @RequestBody request: FirstHostCommand,
    ) = recovery.commit(admin.toPlatformActor(), clubId, request)
}
