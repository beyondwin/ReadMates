package com.readmates.notification.application.port.out

import com.readmates.notification.application.model.MailReconciliation
import java.util.UUID

interface MailReconciliationPort {
    fun settle(command: MailReconciliation): Boolean

    fun audit(
        actor: UUID,
        command: MailReconciliation,
    )
}
