package com.readmates.notification.adapter.`in`.web

import com.readmates.notification.application.port.`in`.ManageMemberNotificationsUseCase
import com.readmates.notification.application.port.`in`.ManageNotificationPreferencesUseCase
import com.readmates.shared.adapter.`in`.web.ApiErrorResponse
import com.readmates.shared.adapter.`in`.web.apiErrorResponse
import com.readmates.shared.adapter.`in`.web.defaultApiErrorCode
import com.readmates.shared.paging.PageRequest
import com.readmates.shared.security.CurrentMember
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.http.converter.HttpMessageNotReadableException
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException
import java.util.UUID

@RestController
@RequestMapping("/api/me/notifications")
class MemberNotificationController(
    private val manageMemberNotificationsUseCase: ManageMemberNotificationsUseCase,
) {
    @GetMapping
    fun list(
        member: CurrentMember,
        @RequestParam(required = false) limit: Int?,
        @RequestParam(required = false) cursor: String?,
    ): MemberNotificationListResponse =
        manageMemberNotificationsUseCase
            .list(member, PageRequest.cursor(limit, cursor, defaultLimit = 50, maxLimit = 100))
            .toResponse()

    @GetMapping("/unread-count")
    fun unreadCount(member: CurrentMember): Map<String, Int> = mapOf("unreadCount" to manageMemberNotificationsUseCase.unreadCount(member))

    @PostMapping("/{id}/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun markRead(
        member: CurrentMember,
        @PathVariable id: UUID,
    ) {
        manageMemberNotificationsUseCase.markRead(member, id)
    }

    @PostMapping("/read-all")
    fun markAllRead(member: CurrentMember): Map<String, Int> = mapOf("updatedCount" to manageMemberNotificationsUseCase.markAllRead(member))

    @PostMapping("/read-all-for-membership")
    fun markAllReadForMembership(
        member: CurrentMember,
        @RequestBody request: MarkAllReadForMembershipRequest,
    ): Map<String, Int> {
        val expectedMembershipId =
            request.membershipIdOrNull() ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST)
        return mapOf("updatedCount" to manageMemberNotificationsUseCase.markAllReadForMembership(member, expectedMembershipId))
    }

    // Spring's default handling logs the parse error, which can quote the request body.
    @ExceptionHandler(HttpMessageNotReadableException::class)
    fun handleUnreadableRequest(): ResponseEntity<ApiErrorResponse> =
        apiErrorResponse(
            status = HttpStatus.BAD_REQUEST,
            code = HttpStatus.BAD_REQUEST.defaultApiErrorCode(),
        )
}

@RestController
@RequestMapping("/api/me/notifications/preferences")
class MemberNotificationPreferenceController(
    private val manageNotificationPreferencesUseCase: ManageNotificationPreferencesUseCase,
) {
    @GetMapping
    fun getPreferences(member: CurrentMember): NotificationPreferencesResponse =
        manageNotificationPreferencesUseCase.getPreferences(member).toResponse()

    @PutMapping
    fun savePreferences(
        member: CurrentMember,
        @RequestBody request: NotificationPreferencesRequest,
    ): NotificationPreferencesResponse = manageNotificationPreferencesUseCase.savePreferences(member, request.toModel()).toResponse()
}
