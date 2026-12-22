package com.readmates.admin.operations.adapter.out.source

import com.readmates.admin.operations.application.model.AdminOperationSeverity
import com.readmates.admin.operations.application.model.AdminOperationSignal
import com.readmates.admin.operations.application.model.AdminOperationSignalBatch
import com.readmates.admin.operations.application.model.AdminOperationSourceStatus
import com.readmates.admin.operations.application.model.AdminOperationSourceType
import com.readmates.admin.operations.application.port.out.AdminOperationSignalProvider
import com.readmates.admin.operations.application.port.out.AdminOperationSignalVerification
import com.readmates.notification.application.model.AdminNotificationIssue
import com.readmates.notification.application.port.`in`.ListAdminNotificationIssuesUseCase
import com.readmates.shared.security.CurrentPlatformAdmin
import org.springframework.stereotype.Component
import java.time.Clock
import java.time.OffsetDateTime

@Component
class NotificationOperationSignalProvider(
    private val notificationOperations: ListAdminNotificationIssuesUseCase,
    private val clock: Clock,
) : AdminOperationSignalProvider {
    override val sourceType = AdminOperationSourceType.NOTIFICATION

    override fun collect(admin: CurrentPlatformAdmin): AdminOperationSignalBatch {
        val now = OffsetDateTime.now(clock)
        return AdminOperationSignalBatch(
            sourceType = sourceType,
            status = AdminOperationSourceStatus.AVAILABLE,
            generatedAt = now,
            authoritative = true,
            signals = notificationOperations.issues(admin).map { it.toSignal(now) },
        )
    }

    override fun verify(
        admin: CurrentPlatformAdmin,
        sourceKey: String,
    ): AdminOperationSignalVerification =
        if (notificationOperations.issues(admin).any { it.key() == sourceKey }) {
            AdminOperationSignalVerification.ACTIVE
        } else {
            AdminOperationSignalVerification.ABSENT
        }

    private fun AdminNotificationIssue.key(): String = clubId?.let { "NOTIFICATION:CLUB:$it" } ?: "NOTIFICATION:PLATFORM_BACKLOG"

    private fun AdminNotificationIssue.toSignal(now: OffsetDateTime): AdminOperationSignal =
        AdminOperationSignal(
            sourceType = sourceType,
            sourceKey = key(),
            clubId = clubId,
            severity = if (hasDead) AdminOperationSeverity.CRITICAL else AdminOperationSeverity.WARNING,
            summaryCode = if (clubId == null) "NOTIFICATION_PLATFORM_BACKLOG" else "NOTIFICATION_DELIVERY_FAILURE",
            impactCount = count.coerceAtMost(Int.MAX_VALUE.toLong()).toInt(),
            detailHref = clubId?.let { "/admin/notifications?clubId=$it" } ?: "/admin/notifications?focus=outbox_backlog",
            observedAt = now,
        )
}
