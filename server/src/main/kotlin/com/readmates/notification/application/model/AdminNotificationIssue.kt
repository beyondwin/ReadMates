package com.readmates.notification.application.model

/** A null club identifies the publication stage. Deliveries always have a club. */
data class AdminNotificationIssue(
    val clubId: java.util.UUID?,
    val count: Long,
    val hasDead: Boolean,
)
