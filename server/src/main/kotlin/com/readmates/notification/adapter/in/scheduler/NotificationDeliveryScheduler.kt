@file:Suppress("ktlint:standard:package-name")

package com.readmates.notification.adapter.`in`.scheduler

import com.readmates.notification.application.config.NotificationRuntimeProperties
import com.readmates.notification.application.port.`in`.RunMailWorkerUseCase
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.stereotype.Component

// A replay resets delivery rows without publishing a second Kafka event.
@Component
@ConditionalOnProperty(prefix = "readmates.notifications", name = ["enabled"], havingValue = "true")
@ConditionalOnProperty(prefix = "readmates.notifications.worker", name = ["enabled"], havingValue = "true", matchIfMissing = true)
class NotificationDeliveryScheduler(
    private val deliveries: RunMailWorkerUseCase,
    worker: NotificationRuntimeProperties.Worker,
) {
    private val batchSize = worker.relayBatchSize

    @Scheduled(fixedDelayString = "#{@notificationWorkerRuntime.fixedDelay.toMillis()}")
    fun process() {
        deliveries.runBatch(batchSize)
    }
}
