package com.readmates.feedback.application.port.out

import com.readmates.feedback.application.model.ReflectionNote
import com.readmates.feedback.application.model.ReflectionSource
import com.readmates.shared.security.CurrentMember
import java.util.UUID

interface ReflectionPort {
    fun sources(
        member: CurrentMember,
        pair: Pair<UUID, UUID>? = null,
    ): List<ReflectionSource>

    fun notes(member: CurrentMember): List<ReflectionNote>

    fun save(
        member: CurrentMember,
        note: ReflectionNote,
        previous: UUID?,
    )

    fun remove(
        member: CurrentMember,
        note: ReflectionNote,
    )
}
