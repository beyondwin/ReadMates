package com.readmates.notification.application.service

import com.readmates.club.domain.PlatformAdminRole
import com.readmates.notification.application.NotificationApplicationError
import com.readmates.notification.application.NotificationApplicationException
import com.readmates.notification.application.model.RecordDeliveryReceipt
import com.readmates.notification.application.model.RecordDeliveryRecovery
import com.readmates.notification.application.port.`in`.RecoverRecordDeliveryUseCase
import com.readmates.notification.application.port.out.RecordDeliveryRecoveryPort
import com.readmates.shared.security.AccessDeniedException
import com.readmates.shared.security.CurrentPlatformAdmin
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Isolation
import org.springframework.transaction.annotation.Transactional

@Service
class RecordDeliveryRecoveryService(
    private val port: RecordDeliveryRecoveryPort,
) : RecoverRecordDeliveryUseCase {
    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = [Exception::class])
    override fun recover(
        admin: CurrentPlatformAdmin,
        command: RecordDeliveryRecovery,
    ): RecordDeliveryReceipt {
        if (admin.role != PlatformAdminRole.OWNER) throw AccessDeniedException("Only owners can recover record deliveries")
        val receipt =
            port.restore(command) ?: throw NotificationApplicationException(
                NotificationApplicationError.RECORD_DELIVERY_CONFLICT,
                "Record delivery cannot be recovered",
            )
        if (receipt.appRegistered != command.appCount || receipt.emailQueued != command.emailCount) {
            throw NotificationApplicationException(NotificationApplicationError.RECORD_DELIVERY_CONFLICT, "Delivery plan changed")
        }
        port.auditRecovery(admin.userId, command)
        return receipt
    }
}
