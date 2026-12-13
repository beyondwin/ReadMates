package com.readmates.club.application.port.out

import com.readmates.club.application.model.DirectoryEntry
import com.readmates.club.domain.ClubStatus
import java.util.UUID

data class ClubSnapshot(
    val entry: DirectoryEntry,
    val status: ClubStatus,
    val public: Boolean,
    val consent: Boolean,
    val revision: String,
)

data class ClubReader(
    val id: UUID,
    val user: UUID,
    val name: String,
    val role: String,
    val revision: String,
)

interface ClubStewardshipPort {
    fun directory(): List<DirectoryEntry>

    fun snapshot(
        id: UUID,
        lock: Boolean,
    ): ClubSnapshot?

    fun reader(
        id: UUID,
        name: String,
        lock: Boolean,
    ): ClubReader?

    fun consent(
        id: UUID,
        listed: Boolean,
    )

    fun transfer(
        id: UUID,
        from: UUID,
        to: UUID,
    )

    fun advance(id: UUID)
}
