@file:Suppress("ktlint:standard:package-name")

package com.readmates.session.adapter.`in`.scheduling

import com.readmates.session.application.port.`in`.PreparationDraftUseCase
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.stereotype.Component

@Component
class PreparationDraftExpiryScheduler(
    private val drafts: PreparationDraftUseCase,
) {
    @Scheduled(initialDelayString = "5m", fixedDelayString = "5m")
    fun expire() = drafts.expireBatch()
}
