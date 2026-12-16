@file:Suppress("ktlint:standard:package-name")

package com.readmates.feedback.application.port.`in`

import com.readmates.feedback.application.model.ReflectionSheet
import com.readmates.feedback.application.model.WriteReflection
import com.readmates.shared.security.CurrentMember
import java.util.UUID

interface ReflectionUseCase {
    fun read(member: CurrentMember): ReflectionSheet

    fun write(
        member: CurrentMember,
        command: WriteReflection,
    ): ReflectionSheet

    fun remove(
        member: CurrentMember,
        firstId: UUID,
        secondId: UUID,
        version: UUID,
    ): ReflectionSheet
}
