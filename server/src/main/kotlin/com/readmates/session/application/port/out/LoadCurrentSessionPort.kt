package com.readmates.session.application.port.out

import com.readmates.session.application.BoardOneLineReview
import com.readmates.session.application.CurrentSessionPayload
import com.readmates.shared.security.CurrentMember
import java.util.UUID

interface LoadCurrentSessionPort {
    fun loadCurrentSession(member: CurrentMember): CurrentSessionPayload

    fun loadOneLineReviews(
        member: CurrentMember,
        sessionId: UUID,
    ): List<BoardOneLineReview>?
}
