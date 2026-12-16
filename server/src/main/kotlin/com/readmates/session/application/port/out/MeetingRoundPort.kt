package com.readmates.session.application.port.out

import com.readmates.session.application.model.MeetingRound
import com.readmates.session.application.model.RoundQuestion
import com.readmates.session.application.model.RoundScope
import com.readmates.shared.security.CurrentMember
import java.util.UUID

interface RefreshMeetingRoundPort {
    fun refresh(clubId: UUID)
}

interface MeetingRoundPort {
    fun permitted(
        member: CurrentMember,
        scope: RoundScope,
        host: Boolean,
        writing: Boolean,
    ): Boolean

    fun load(scope: RoundScope): MeetingRound?

    fun questions(scope: RoundScope): List<RoundQuestion>

    fun persist(
        scope: RoundScope,
        previous: MeetingRound?,
        next: MeetingRound,
    )

    fun receipt(
        scope: RoundScope,
        requestId: UUID,
    ): String?

    fun record(
        scope: RoundScope,
        requestId: UUID,
        key: String,
    )
}
