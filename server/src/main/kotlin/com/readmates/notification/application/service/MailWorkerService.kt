package com.readmates.notification.application.service

import com.readmates.notification.application.port.`in`.ProcessNotificationDeliveriesUseCase
import com.readmates.notification.application.port.`in`.RunMailWorkerUseCase
import com.readmates.notification.application.port.out.MailWorkerActivityPort
import org.springframework.stereotype.Service

@Service
class MailWorkerService(
    private val deliveries: ProcessNotificationDeliveriesUseCase,
    private val activity: MailWorkerActivityPort,
) : RunMailWorkerUseCase {
    override fun runBatch(limit: Int) {
        activity.started()
        var processed: Int? = null
        try {
            processed = deliveries.processPending(limit)
        } finally {
            if (processed == null) activity.failed() else activity.completed(processed)
        }
    }
}
