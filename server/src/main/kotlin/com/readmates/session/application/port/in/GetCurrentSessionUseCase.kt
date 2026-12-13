package com.readmates.session.application.port.`in`

import com.readmates.session.application.BoardOneLineReview
import com.readmates.session.application.CurrentSessionPayload
import com.readmates.shared.security.CurrentMember
import java.util.UUID

interface GetCurrentSessionUseCase {
    fun currentSession(member: CurrentMember): CurrentSessionPayload

    fun oneLineReviews(
        member: CurrentMember,
        sessionId: UUID,
    ): List<BoardOneLineReview>
}
