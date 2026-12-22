package com.readmates.notification.application.service

import com.readmates.club.domain.PlatformAdminRole
import com.readmates.notification.application.NotificationApplicationError
import com.readmates.notification.application.NotificationApplicationException
import com.readmates.notification.application.model.MailReconciliation
import com.readmates.notification.application.port.`in`.ReconcileMailUseCase
import com.readmates.notification.application.port.out.MailReconciliationPort
import com.readmates.shared.security.AccessDeniedException
import com.readmates.shared.security.CurrentPlatformAdmin
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

@Service
class MailReconciliationService(
    private val port: MailReconciliationPort,
) : ReconcileMailUseCase {
    @Transactional(rollbackFor = [Exception::class])
    override fun reconcile(
        admin: CurrentPlatformAdmin,
        command: MailReconciliation,
    ) {
        if (admin.role != PlatformAdminRole.OWNER) {
            throw AccessDeniedException("Only owners can reconcile held mail")
        }
        if (!command.valid() || !port.settle(command)) {
            throw NotificationApplicationException(
                NotificationApplicationError.MAIL_RECONCILIATION_CONFLICT,
                "No matching held mail attempt",
            )
        }
        port.audit(admin.userId, command)
    }
}
