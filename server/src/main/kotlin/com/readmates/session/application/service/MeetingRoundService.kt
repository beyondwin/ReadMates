package com.readmates.session.application.service

import com.readmates.session.application.model.MeetingRound
import com.readmates.session.application.model.RoundBoard
import com.readmates.session.application.model.RoundCommand
import com.readmates.session.application.model.RoundConflict
import com.readmates.session.application.model.RoundScope
import com.readmates.session.application.model.RoundView
import com.readmates.session.application.port.`in`.MeetingRoundUseCase
import com.readmates.session.application.port.out.MeetingRoundPort
import com.readmates.shared.security.AccessDeniedException
import com.readmates.shared.security.CurrentMember
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.util.UUID

@Service
@Transactional
class MeetingRoundService(
    private val store: MeetingRoundPort,
) : MeetingRoundUseCase {
    override fun current(
        member: CurrentMember,
        sessionId: UUID,
    ): RoundView = read(member, sessionId, false).view

    override fun board(
        member: CurrentMember,
        sessionId: UUID,
    ): RoundBoard = read(member, sessionId, true)

    private fun read(
        member: CurrentMember,
        sessionId: UUID,
        host: Boolean,
    ): RoundBoard {
        val scope = access(member, sessionId, host, false)
        val saved = store.load(scope)
        if (!host && saved == null) return MeetingRound().board(sessionId, emptyList())
        val visible = store.questions(scope)
        return (saved ?: MeetingRound()).align(visible).board(sessionId, visible)
    }

    override fun command(
        member: CurrentMember,
        sessionId: UUID,
        command: RoundCommand,
    ): RoundBoard {
        val scope = access(member, sessionId, true, true)
        val key = command.key(member.membershipId)
        val replay = store.receipt(scope, command.requestId)
        if (replay != null && replay != key) throw RoundConflict()
        val saved = store.load(scope)
        val visible = store.questions(scope)
        val aligned = (saved ?: MeetingRound()).align(visible)
        // A receipt proves a command was applied, never a right to replay old text.
        if (replay != null) return aligned.board(sessionId, visible)
        val next = aligned.apply(command)
        store.persist(scope, saved, next)
        store.record(scope, command.requestId, key)
        return next.board(sessionId, visible)
    }

    private fun access(
        member: CurrentMember,
        sessionId: UUID,
        host: Boolean,
        writing: Boolean,
    ): RoundScope {
        val scope = RoundScope(member.clubId, sessionId)
        if (!member.isActive || (host && !member.isHost) || !store.permitted(member, scope, host, writing)) {
            throw AccessDeniedException("Current meeting participation required")
        }
        return scope
    }
}
