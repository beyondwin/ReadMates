@file:Suppress("ktlint:standard:package-name")

package com.readmates.notification.application.port.`in`

import com.readmates.notification.application.model.MailReconciliation
import com.readmates.shared.security.CurrentPlatformAdmin

fun interface ReconcileMailUseCase {
    fun reconcile(
        admin: CurrentPlatformAdmin,
        command: MailReconciliation,
    )
}
