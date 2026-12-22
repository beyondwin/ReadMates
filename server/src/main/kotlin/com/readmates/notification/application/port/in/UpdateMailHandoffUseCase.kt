@file:Suppress("ktlint:standard:package-name")

package com.readmates.notification.application.port.`in`

import com.readmates.notification.application.model.MailHandoffCommand
import com.readmates.shared.security.CurrentPlatformAdmin

fun interface UpdateMailHandoffUseCase {
    fun update(
        admin: CurrentPlatformAdmin,
        command: MailHandoffCommand,
    )
}
