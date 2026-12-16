@file:Suppress("ktlint:standard:package-name")

package com.readmates.feedback.adapter.`in`.scheduling

import com.readmates.feedback.application.port.`in`.FeedbackLinkUseCase
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.stereotype.Component

@Component
class FeedbackLinkExpiryScheduler(
    private val links: FeedbackLinkUseCase,
) {
    @Scheduled(initialDelayString = "5m", fixedDelayString = "5m")
    fun expire() = links.expireBatch()
}
