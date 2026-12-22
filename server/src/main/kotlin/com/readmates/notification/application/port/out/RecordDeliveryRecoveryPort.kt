package com.readmates.notification.application.port.out

import com.readmates.notification.application.model.RecordDeliveryReceipt
import com.readmates.notification.application.model.RecordDeliveryRecovery
import java.util.UUID

interface RecordDeliveryRecoveryPort {
    fun restore(command: RecordDeliveryRecovery): RecordDeliveryReceipt?

    fun auditRecovery(
        actor: UUID,
        command: RecordDeliveryRecovery,
    )
}
