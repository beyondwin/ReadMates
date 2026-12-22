package com.readmates.notification.application.model

import java.time.OffsetDateTime
import java.util.UUID

enum class HoldAction { TAKE, RELEASE, WAITING_LOG, NO_REFERENCE, OWNER_REVIEW }

data class MailHandoffCommand(
    val clubId: UUID,
    val eventId: UUID,
    val deliveryId: UUID,
    val key: String,
    val version: Long,
    val action: HoldAction,
)

data class MailHandoff(
    val key: String,
    val version: Long,
    val assigneeId: UUID?,
    val lastCheck: String?,
    val checkedAt: OffsetDateTime?,
    val changedAt: OffsetDateTime?,
    val closingCaseId: UUID?,
    val ownerReason: String? = null,
)
