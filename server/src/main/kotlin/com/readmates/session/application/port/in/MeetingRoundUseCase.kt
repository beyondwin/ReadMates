@file:Suppress("ktlint:standard:package-name")

package com.readmates.session.application.port.`in`

import com.readmates.session.application.model.RoundBoard
import com.readmates.session.application.model.RoundCommand
import com.readmates.session.application.model.RoundView
import com.readmates.shared.security.CurrentMember
import java.util.UUID

interface MeetingRoundUseCase {
    fun current(
        member: CurrentMember,
        sessionId: UUID,
    ): RoundView

    fun board(
        member: CurrentMember,
        sessionId: UUID,
    ): RoundBoard

    fun command(
        member: CurrentMember,
        sessionId: UUID,
        command: RoundCommand,
    ): RoundBoard
}
