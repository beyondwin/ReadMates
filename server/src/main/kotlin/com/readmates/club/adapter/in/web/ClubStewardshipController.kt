@file:Suppress("ktlint:standard:package-name")

package com.readmates.club.adapter.`in`.web

import com.readmates.club.application.model.DirectoryChange
import com.readmates.club.application.model.StewardshipCommand
import com.readmates.club.application.port.`in`.ClubStewardshipUseCase
import com.readmates.shared.security.CurrentMember
import com.readmates.shared.security.CurrentPlatformAdmin
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RestController
import java.util.UUID

@RestController
class ClubStewardshipController(
    private val clubs: ClubStewardshipUseCase,
) {
    @GetMapping("/api/public/clubs")
    fun directory() = ResponseEntity.ok().header("Cache-Control", "no-store").body(clubs.directory())

    @GetMapping("/api/host/directory")
    fun preference(member: CurrentMember) = clubs.preference(member)

    @PutMapping("/api/host/directory")
    fun change(
        member: CurrentMember,
        @RequestBody command: DirectoryChange,
    ) = clubs.change(member, command)

    @PostMapping("/api/admin/clubs/{clubId}/stewardship/preview")
    fun preview(
        admin: CurrentPlatformAdmin,
        @PathVariable clubId: UUID,
        @RequestBody command: StewardshipCommand,
    ) = clubs.review(admin, clubId, command)

    @PostMapping("/api/admin/clubs/{clubId}/stewardship")
    fun confirm(
        admin: CurrentPlatformAdmin,
        @PathVariable clubId: UUID,
        @RequestBody command: StewardshipCommand,
    ): ResponseEntity<Void> {
        clubs.confirm(admin, clubId, command)
        return ResponseEntity.noContent().build()
    }
}
