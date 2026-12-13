package com.readmates.session.adapter.`in`.web

import com.readmates.session.application.CurrentSessionPayload
import com.readmates.session.application.port.`in`.GetCurrentSessionUseCase
import com.readmates.shared.security.CurrentMember
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import java.util.UUID

@RestController
@RequestMapping("/api/sessions/current")
class CurrentSessionController(
    private val getCurrentSessionUseCase: GetCurrentSessionUseCase,
) {
    @GetMapping
    fun current(member: CurrentMember): CurrentSessionPayload = getCurrentSessionUseCase.currentSession(member)

    @GetMapping("/one-line-reviews")
    fun oneLineReviews(
        member: CurrentMember,
        @RequestParam sessionId: UUID,
    ) = getCurrentSessionUseCase.oneLineReviews(member, sessionId)
}
