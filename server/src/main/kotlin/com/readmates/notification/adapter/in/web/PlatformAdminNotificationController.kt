@file:Suppress("ktlint:standard:package-name")

package com.readmates.notification.adapter.`in`.web

import com.readmates.club.domain.PlatformAdminRole
import com.readmates.notification.application.model.AdminNotificationDelivery
import com.readmates.notification.application.model.AdminNotificationFilter
import com.readmates.notification.application.model.AdminNotificationOutboxEvent
import com.readmates.notification.application.model.AdminNotificationReplayConfirmCommand
import com.readmates.notification.application.model.AdminNotificationReplayPreviewRequest
import com.readmates.notification.application.model.RecordDeliveryReceipt
import com.readmates.notification.application.model.RecordDeliveryRecovery
import com.readmates.notification.application.port.`in`.ManageAdminNotificationOperationsUseCase
import com.readmates.notification.application.port.`in`.RecoverRecordDeliveryUseCase
import com.readmates.notification.domain.NotificationChannel
import com.readmates.notification.domain.NotificationDeliveryStatus
import com.readmates.notification.domain.NotificationEventOutboxStatus
import com.readmates.shared.paging.PageRequest
import com.readmates.shared.security.CurrentPlatformAdmin
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import java.util.UUID

@RestController
@RequestMapping("/api/admin/notifications")
class PlatformAdminNotificationController(
    private val useCase: ManageAdminNotificationOperationsUseCase,
    private val recovery: RecoverRecordDeliveryUseCase,
) {
    @GetMapping("/snapshot")
    @Suppress("ktlint:standard:function-expression-body")
    fun snapshot(admin: CurrentPlatformAdmin): AdminNotificationOperationsSnapshotResponse {
        return useCase.snapshot(admin).toResponse()
    }

    @GetMapping("/events")
    @Suppress("LongParameterList")
    fun events(
        admin: CurrentPlatformAdmin,
        @RequestParam(required = false) clubId: UUID?,
        @RequestParam(required = false) eventId: UUID?,
        @RequestParam(required = false) status: NotificationEventOutboxStatus?,
        @RequestParam(defaultValue = "false") waitingOnly: Boolean,
        @RequestParam(required = false) limit: Int?,
        @RequestParam(required = false) cursor: String?,
    ): CursorPageResponse<AdminNotificationOutboxEventResponse> =
        useCase
            .listEvents(
                admin = admin,
                filter = AdminNotificationFilter(clubId = clubId, eventStatus = status, eventId = eventId, waitingOnly = waitingOnly),
                pageRequest = PageRequest.cursor(limit, cursor, defaultLimit = 50, maxLimit = 100),
            ).mapItems(AdminNotificationOutboxEvent::toResponse)

    @GetMapping("/deliveries")
    @Suppress("LongParameterList")
    fun deliveries(
        admin: CurrentPlatformAdmin,
        @RequestParam(required = false) clubId: UUID?,
        @RequestParam(required = false) eventId: UUID?,
        @RequestParam(required = false) status: NotificationDeliveryStatus?,
        @RequestParam(required = false) channel: NotificationChannel?,
        @RequestParam(defaultValue = "false") heldOnly: Boolean,
        @RequestParam(defaultValue = "false") unassignedOnly: Boolean,
        @RequestParam(defaultValue = "false") ownerReviewOnly: Boolean,
        @RequestParam(required = false) limit: Int?,
        @RequestParam(required = false) cursor: String?,
    ): CursorPageResponse<AdminNotificationDeliveryResponse> =
        useCase
            .listDeliveries(
                admin = admin,
                filter =
                    AdminNotificationFilter(
                        clubId = clubId,
                        deliveryStatus = status,
                        eventId = eventId,
                        channel = channel,
                        heldOnly = heldOnly || unassignedOnly || ownerReviewOnly,
                        ownerReviewOnly = ownerReviewOnly,
                        unassignedOnly = unassignedOnly,
                    ),
                pageRequest = PageRequest.cursor(limit, cursor, defaultLimit = 50, maxLimit = 100),
            ).mapItems { it.toResponse(admin.userId.toString(), admin.role == PlatformAdminRole.OWNER) }

    @PostMapping("/recover-record")
    fun recoverRecord(
        admin: CurrentPlatformAdmin,
        @RequestBody request: RecordDeliveryRecovery,
    ): RecordDeliveryReceipt = recovery.recover(admin, request)

    @PostMapping("/replay-preview")
    fun preview(
        admin: CurrentPlatformAdmin,
        @RequestBody request: AdminNotificationReplayPreviewRequestBody,
    ): AdminNotificationReplayPreviewResponse =
        useCase
            .previewReplay(admin, AdminNotificationReplayPreviewRequest(request.toFilter()))
            .toResponse()

    @PostMapping("/event-replay-preview")
    fun previewEvent(
        admin: CurrentPlatformAdmin,
        @RequestBody request: EventReplayPreviewRequestBody,
    ): AdminNotificationReplayPreviewResponse {
        val filter = AdminNotificationFilter(clubId = request.clubId, eventId = request.eventId)
        return useCase.previewReplay(admin, AdminNotificationReplayPreviewRequest(filter)).toResponse()
    }

    @PostMapping("/stopped-event-replay-preview")
    fun previewStoppedEvent(
        admin: CurrentPlatformAdmin,
        @RequestBody request: EventReplayPreviewRequestBody,
    ): AdminNotificationReplayPreviewResponse {
        val filter =
            AdminNotificationFilter(
                clubId = request.clubId,
                eventId = request.eventId,
                deliveryStatus = NotificationDeliveryStatus.DEAD,
            )
        return useCase.previewReplay(admin, AdminNotificationReplayPreviewRequest(filter)).toResponse()
    }

    @GetMapping("/replay-outcome")
    fun outcome(
        admin: CurrentPlatformAdmin,
        @RequestParam previewId: UUID,
        @RequestParam(required = false) clubId: UUID?,
    ): AdminNotificationReplayOutcomeResponse = useCase.replayOutcome(admin, previewId, clubId).toResponse()

    @PostMapping("/replay-confirm")
    fun confirm(
        admin: CurrentPlatformAdmin,
        @RequestBody request: AdminNotificationReplayConfirmRequestBody,
    ): AdminNotificationReplayConfirmResponse =
        useCase
            .confirmReplay(
                admin,
                AdminNotificationReplayConfirmCommand(
                    previewId = UUID.fromString(request.previewId),
                    selectionHash = request.selectionHash,
                    reason = request.reason,
                ),
            ).toResponse()
}

private fun AdminNotificationReplayPreviewRequestBody.toFilter(): AdminNotificationFilter {
    val replayFilter = filter
    return AdminNotificationFilter(
        clubId = replayFilter?.clubId?.let(UUID::fromString) ?: clubId?.let(UUID::fromString),
        deliveryStatus = replayFilter?.deliveryStatus,
        channel = replayFilter?.channel,
    )
}
