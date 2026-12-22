package com.readmates.notification.application.service

import com.readmates.notification.application.config.NotificationRuntimeProperties
import com.readmates.notification.application.model.NotificationDeliveryItem
import com.readmates.notification.application.model.NotificationDeliveryRetryableException
import com.readmates.notification.application.model.NotificationEventMessage
import com.readmates.notification.application.port.`in`.DispatchNotificationEventUseCase
import com.readmates.notification.application.port.out.NotificationDeliveryStatusPort
import com.readmates.notification.domain.NotificationChannel
import com.readmates.notification.domain.NotificationDeliveryStatus
import io.micrometer.core.instrument.Counter
import io.micrometer.core.instrument.MeterRegistry
import org.slf4j.LoggerFactory
import org.springframework.stereotype.Service
import java.util.UUID

@Service
class NotificationDispatchService(
    private val deliveryStatusPort: NotificationDeliveryStatusPort,
    private val deliveryEngine: NotificationDeliveryEngine,
    private val transactionalOps: NotificationDeliveryTransactionalOperations,
    private val meterRegistry: MeterRegistry,
    runtimeProperties: NotificationRuntimeProperties,
) : DispatchNotificationEventUseCase {
    private val workerHandlesRetries = runtimeProperties.enabled && runtimeProperties.worker.enabled
    private val operationalLogger = LoggerFactory.getLogger(javaClass)
    private val unknownStatusCounter =
        Counter
            .builder("notification.dispatch.unknown_status")
            .description("Email deliveries whose status was UNKNOWN at claim time")
            .register(meterRegistry)

    override fun dispatch(message: NotificationEventMessage) {
        val deliveries = transactionalOps.persistPlannedDeliveries(message)
        val retryableFailures = mutableListOf<NotificationDeliveryRetryableException>()
        deliveries
            .filter { it.channel == NotificationChannel.EMAIL }
            .forEach { delivery ->
                dispatchEmail(delivery)?.let(retryableFailures::add)
            }
        if (retryableFailures.isNotEmpty()) {
            throw retryableDispatchException(retryableFailures)
        }
    }

    private fun dispatchEmail(delivery: NotificationDeliveryItem): NotificationDeliveryRetryableException? {
        val claimed = transactionalOps.claimEmailDelivery(delivery.id) ?: return handleUnclaimedEmailDelivery(delivery.id)
        return when (val result = deliveryEngine.sendClaimed(claimed)) {
            DeliveryEngineResult.Sent,
            DeliveryEngineResult.Dead,
            -> null

            is DeliveryEngineResult.RetryableFailure ->
                // Failure and next attempt have been persisted before the engine returns.
                if (workerHandlesRetries) null else NotificationDeliveryRetryableException(result.message)
        }
    }

    private fun handleUnclaimedEmailDelivery(deliveryId: UUID): NotificationDeliveryRetryableException? {
        val status = deliveryStatusPort.findDeliveryStatus(deliveryId)
        when (status) {
            NotificationDeliveryStatus.SENT,
            NotificationDeliveryStatus.SKIPPED,
            NotificationDeliveryStatus.DEAD,
            -> return null

            NotificationDeliveryStatus.PENDING,
            NotificationDeliveryStatus.FAILED,
            NotificationDeliveryStatus.SENDING,
            -> {
                if (workerHandlesRetries) return null
                return NotificationDeliveryRetryableException(
                    "Email delivery $deliveryId is not claimable with status $status",
                )
            }

            null,
            -> {
                operationalLogger.warn(
                    "Email delivery {} returned UNKNOWN status; treating as retryable",
                    deliveryId,
                )
                unknownStatusCounter.increment()
                return NotificationDeliveryRetryableException(
                    "Email delivery $deliveryId returned UNKNOWN status; will retry",
                )
            }
        }
    }

    private fun retryableDispatchException(
        failures: List<NotificationDeliveryRetryableException>,
    ): NotificationDeliveryRetryableException {
        val noun = if (failures.size == 1) "email delivery" else "email deliveries"
        return NotificationDeliveryRetryableException(
            "${failures.size} $noun remain retryable after dispatch pass: ${failures.first().message}",
        )
    }
}
