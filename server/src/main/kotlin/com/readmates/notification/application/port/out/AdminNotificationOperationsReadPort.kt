package com.readmates.notification.application.port.out

import com.readmates.notification.application.model.AdminNotificationDelivery
import com.readmates.notification.application.model.AdminNotificationFilter
import com.readmates.notification.application.model.AdminNotificationIssue
import com.readmates.notification.application.model.AdminNotificationOperationsSnapshot
import com.readmates.notification.application.model.AdminNotificationOutboxEvent
import com.readmates.shared.paging.CursorPage
import com.readmates.shared.paging.PageRequest

interface AdminNotificationOperationsReadPort {
    fun issues(): List<AdminNotificationIssue>

    fun snapshot(): AdminNotificationOperationsSnapshot

    fun listEvents(
        filter: AdminNotificationFilter,
        pageRequest: PageRequest,
    ): CursorPage<AdminNotificationOutboxEvent>

    fun listDeliveries(
        filter: AdminNotificationFilter,
        pageRequest: PageRequest,
    ): CursorPage<AdminNotificationDelivery>
}
