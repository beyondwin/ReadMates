package com.readmates.session.application.service

import com.readmates.session.application.model.InvalidPassage
import com.readmates.session.application.model.PassageConflict
import com.readmates.session.application.model.PassageInput
import com.readmates.session.application.model.ReadingBook
import com.readmates.session.application.port.`in`.PersonalReadingUseCase
import com.readmates.session.application.port.out.PersonalReadingPort
import com.readmates.shared.security.AccessDeniedException
import com.readmates.shared.security.CurrentMember
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.util.UUID

private const val LAST_PAGE = 99999
private const val MAX_PASSAGE_LENGTH = 1000

@Service
class PersonalReadingService(
    private val store: PersonalReadingPort,
) : PersonalReadingUseCase {
    @Transactional(readOnly = true)
    override fun books(member: CurrentMember): List<ReadingBook> {
        authorize(member, false)
        return store.books(member)
    }

    @Transactional
    override fun save(
        member: CurrentMember,
        id: UUID?,
        input: PassageInput,
    ) {
        authorize(member, true)
        val text = input.text.trim()
        if (input.page !in 1..LAST_PAGE || text.length !in 1..MAX_PASSAGE_LENGTH) throw InvalidPassage()
        if (id == null && !store.participating(member, input.sessionId)) throw PassageConflict()
        if (!store.save(member, id, input.copy(text = text))) throw PassageConflict()
    }

    @Transactional
    override fun remove(
        member: CurrentMember,
        id: UUID,
        revision: Int,
    ) {
        authorize(member, true)
        if (!store.remove(member, id, revision)) throw PassageConflict()
    }

    private fun authorize(
        member: CurrentMember,
        lock: Boolean,
    ) {
        if (!member.isActive || !store.active(member, lock)) throw AccessDeniedException("Active reader required")
    }
}
