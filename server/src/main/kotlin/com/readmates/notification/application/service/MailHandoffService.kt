package com.readmates.notification.application.service

import com.readmates.club.domain.PlatformAdminRole
import com.readmates.notification.application.NotificationApplicationError
import com.readmates.notification.application.NotificationApplicationException
import com.readmates.notification.application.model.MailHandoffCommand
import com.readmates.notification.application.port.`in`.UpdateMailHandoffUseCase
import com.readmates.notification.application.port.out.MailHandoffPort
import com.readmates.shared.security.AccessDeniedException
import com.readmates.shared.security.CurrentPlatformAdmin
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

@Service
class MailHandoffService(
    private val port: MailHandoffPort,
) : UpdateMailHandoffUseCase {
    @Transactional(rollbackFor = [Exception::class])
    override fun update(
        admin: CurrentPlatformAdmin,
        command: MailHandoffCommand,
    ) {
        if (admin.role !in setOf(PlatformAdminRole.OWNER, PlatformAdminRole.OPERATOR)) {
            throw AccessDeniedException("Mail handoff requires an operator")
        }
        if (!port.append(command, admin.userId, admin.role == PlatformAdminRole.OWNER)) {
            throw NotificationApplicationException(
                NotificationApplicationError.MAIL_RECONCILIATION_CONFLICT,
                "Mail hold or assignment changed",
            )
        }
    }
}
