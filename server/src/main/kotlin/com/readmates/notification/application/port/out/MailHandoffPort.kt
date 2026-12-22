package com.readmates.notification.application.port.out

import com.readmates.notification.application.model.MailHandoffCommand
import java.util.UUID

fun interface MailHandoffPort {
    fun append(
        command: MailHandoffCommand,
        actorId: UUID,
        owner: Boolean,
    ): Boolean
}
