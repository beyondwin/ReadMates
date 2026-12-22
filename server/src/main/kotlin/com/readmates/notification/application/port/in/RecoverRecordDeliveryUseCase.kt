@file:Suppress("ktlint:standard:package-name")

package com.readmates.notification.application.port.`in`

import com.readmates.notification.application.model.RecordDeliveryReceipt
import com.readmates.notification.application.model.RecordDeliveryRecovery
import com.readmates.shared.security.CurrentPlatformAdmin

interface RecoverRecordDeliveryUseCase {
    fun recover(
        admin: CurrentPlatformAdmin,
        command: RecordDeliveryRecovery,
    ): RecordDeliveryReceipt
}
