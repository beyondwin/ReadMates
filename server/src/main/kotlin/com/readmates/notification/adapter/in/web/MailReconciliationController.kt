@file:Suppress("ktlint:standard:package-name")

package com.readmates.notification.adapter.`in`.web

import com.readmates.notification.application.model.MailReconciliation
import com.readmates.notification.application.model.ProviderDecision
import com.readmates.notification.application.model.ReopenReason
import com.readmates.notification.application.port.`in`.ReconcileMailUseCase
import com.readmates.shared.security.CurrentPlatformAdmin
import org.springframework.http.HttpStatus
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException
import java.util.UUID

data class MailReconciliationRequest(
    val clubId: UUID,
    val eventId: UUID,
    val deliveryId: UUID,
    val attemptId: UUID,
    val decision: String,
    val reviewId: UUID? = null,
    val previousDecision: String? = null,
    val reason: String? = null,
)

data class MailReconciliationResponse(
    val deliveryId: UUID,
    val decision: String,
)

@RestController
class MailReconciliationController(
    private val useCase: ReconcileMailUseCase,
) {
    @PostMapping("/api/admin/notifications/reconcile")
    fun reconcile(
        admin: CurrentPlatformAdmin,
        @RequestBody request: MailReconciliationRequest,
    ): MailReconciliationResponse {
        val command =
            MailReconciliation(
                request.clubId,
                request.eventId,
                request.deliveryId,
                request.attemptId,
                parse(request.decision),
                request.reviewId,
                request.previousDecision?.let { parse<ProviderDecision>(it) },
                request.reason?.let { parse<ReopenReason>(it) },
            )
        useCase.reconcile(admin, command)
        return MailReconciliationResponse(request.deliveryId, command.decision.name)
    }

    private inline fun <reified T : Enum<T>> parse(value: String): T =
        enumValues<T>().singleOrNull { it.name == value } ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST)
}
