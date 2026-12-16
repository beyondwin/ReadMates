package com.readmates.session.application.port.out

import com.readmates.session.application.model.BookChoice
import com.readmates.session.application.model.BookPoll
import com.readmates.session.application.model.CreateBookPoll
import com.readmates.shared.security.CurrentMember
import java.util.UUID

interface BookPollPort {
    fun lockAccess(
        member: CurrentMember,
        requireHost: Boolean,
    ): Boolean

    fun latest(member: CurrentMember): BookPoll?

    fun create(
        clubId: UUID,
        input: CreateBookPoll,
    )

    fun appendCandidate(
        clubId: UUID,
        id: UUID,
        position: Int,
        book: BookChoice,
    ): Boolean

    fun vote(
        member: CurrentMember,
        id: UUID,
        position: Int?,
    )

    fun finish(id: UUID)

    fun select(
        id: UUID,
        position: Int,
        reason: String?,
    )

    fun lockOverdue(): List<UUID>
}
