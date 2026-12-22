@file:Suppress("ktlint:standard:package-name")

package com.readmates.notification.adapter.`in`.web

import com.readmates.notification.application.model.HoldAction
import com.readmates.notification.application.model.MailHandoffCommand
import com.readmates.notification.application.port.`in`.UpdateMailHandoffUseCase
import com.readmates.shared.security.CurrentPlatformAdmin
import org.springframework.http.HttpStatus
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException
import java.util.UUID

data class MailHandoffRequest(
    val clubId: UUID,
    val eventId: UUID,
    val deliveryId: UUID,
    val key: String,
    val version: Long?,
    val action: String,
)

data class MailHandoffReceipt(
    val deliveryId: UUID,
    val version: Long,
)

@RestController
class MailHandoffController(
    private val useCase: UpdateMailHandoffUseCase,
) {
    @PostMapping("/api/admin/notifications/handoff")
    fun update(
        admin: CurrentPlatformAdmin,
        @RequestBody request: MailHandoffRequest,
    ): MailHandoffReceipt {
        val action = HoldAction.entries.singleOrNull { it.name == request.action }
        val version = request.version
        if (action == null || version == null || version < 0 || !request.key.matches(Regex("[a-f0-9]{64}"))) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST)
        }
        useCase.update(
            admin,
            MailHandoffCommand(request.clubId, request.eventId, request.deliveryId, request.key, version, action),
        )
        return MailHandoffReceipt(request.deliveryId, version + 1)
    }
}
