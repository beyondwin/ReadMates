@file:Suppress("ktlint:standard:package-name")

package com.readmates.session.application.port.`in`

import com.readmates.session.application.model.BookChoice
import com.readmates.session.application.model.BookPoll
import com.readmates.session.application.model.CreateBookPoll
import com.readmates.shared.security.CurrentMember
import java.util.UUID

interface BookPollUseCase {
    fun current(member: CurrentMember): BookPoll?

    fun create(
        member: CurrentMember,
        input: CreateBookPoll,
    ): BookPoll

    fun suggest(
        member: CurrentMember,
        id: UUID,
        book: BookChoice,
    ): BookPoll

    fun vote(
        member: CurrentMember,
        id: UUID,
        position: Int?,
    ): BookPoll

    fun close(
        member: CurrentMember,
        id: UUID,
    ): BookPoll

    fun select(
        member: CurrentMember,
        id: UUID,
        position: Int,
        reason: String?,
    ): BookPoll

    fun expire()
}
