package com.readmates.notification.application.model

import java.util.UUID

data class RecordDeliveryRecovery(
    val clubId: UUID,
    val eventId: UUID,
    val manualDispatchId: UUID,
    val appCount: Int,
    val emailCount: Int,
)

data class RecordDeliveryReceipt(
    val eventId: UUID,
    val appRegistered: Int,
    val emailQueued: Int,
)
