@file:Suppress("ktlint:standard:package-name")

package com.readmates.session.application.port.`in`

import com.readmates.session.application.model.PassageInput
import com.readmates.session.application.model.ReadingBook
import com.readmates.shared.security.CurrentMember
import java.util.UUID

interface PersonalReadingUseCase {
    fun books(member: CurrentMember): List<ReadingBook>

    fun save(
        member: CurrentMember,
        id: UUID?,
        input: PassageInput,
    )

    fun remove(
        member: CurrentMember,
        id: UUID,
        revision: Int,
    )
}
