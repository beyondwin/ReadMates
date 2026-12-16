@file:Suppress("ktlint:standard:package-name")

package com.readmates.session.adapter.`in`.scheduling

import com.readmates.session.application.port.`in`.BookPollUseCase
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.stereotype.Component

@Component
class BookPollExpiryScheduler(
    private val polls: BookPollUseCase,
) {
    @Scheduled(initialDelayString = "1m", fixedDelayString = "1m")
    fun expire() = polls.expire()
}
