package com.readmates.session.application.port.out

import com.readmates.session.application.model.PassageInput
import com.readmates.session.application.model.ReadingBook
import com.readmates.shared.security.CurrentMember
import java.util.UUID

interface PersonalReadingPort {
    fun active(
        member: CurrentMember,
        lock: Boolean,
    ): Boolean

    fun books(member: CurrentMember): List<ReadingBook>

    fun participating(
        member: CurrentMember,
        sessionId: UUID,
    ): Boolean

    fun save(
        member: CurrentMember,
        id: UUID?,
        input: PassageInput,
    ): Boolean

    fun remove(
        member: CurrentMember,
        id: UUID,
        revision: Int,
    ): Boolean
}
