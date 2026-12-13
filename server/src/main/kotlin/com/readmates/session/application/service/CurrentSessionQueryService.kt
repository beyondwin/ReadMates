package com.readmates.session.application.service

import com.readmates.session.application.port.`in`.GetCurrentSessionUseCase
import com.readmates.session.application.port.out.LoadCurrentSessionPort
import com.readmates.shared.security.AccessDeniedException
import com.readmates.shared.security.CurrentMember
import org.springframework.stereotype.Service
import java.util.UUID

@Service
class CurrentSessionQueryService(
    private val port: LoadCurrentSessionPort,
) : GetCurrentSessionUseCase {
    override fun currentSession(member: CurrentMember) = port.loadCurrentSession(member)

    override fun oneLineReviews(
        member: CurrentMember,
        sessionId: UUID,
    ) = (if (member.isActive) port.loadOneLineReviews(member, sessionId) else null)
        ?: throw AccessDeniedException("Active session participation required")
}
