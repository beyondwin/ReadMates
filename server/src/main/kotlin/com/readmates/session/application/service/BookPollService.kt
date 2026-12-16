package com.readmates.session.application.service

import com.readmates.session.application.model.BookChoice
import com.readmates.session.application.model.BookPoll
import com.readmates.session.application.model.BookPollConflict
import com.readmates.session.application.model.CreateBookPoll
import com.readmates.session.application.model.InvalidBookPoll
import com.readmates.session.application.port.`in`.BookPollUseCase
import com.readmates.session.application.port.out.BookPollPort
import com.readmates.shared.security.AccessDeniedException
import com.readmates.shared.security.CurrentMember
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.time.OffsetDateTime
import java.time.ZoneId
import java.util.UUID

private const val MAX_BOOKS = 8
private const val MAX_REASON = 300

@Service
@Transactional
class BookPollService(
    private val polls: BookPollPort,
) : BookPollUseCase {
    override fun current(member: CurrentMember): BookPoll? {
        authorize(member)
        val poll = polls.latest(member) ?: return null
        if (!poll.closed && !poll.deadline.isAfter(OffsetDateTime.now())) {
            polls.finish(poll.id)
            return read(member)
        }
        return poll
    }

    override fun create(
        member: CurrentMember,
        input: CreateBookPoll,
    ): BookPoll {
        authorize(member, true)
        if (polls.latest(member)?.let { it.selected == null } == true) throw BookPollConflict()
        if (input.books.size !in 2..MAX_BOOKS) throw InvalidBookPoll()
        val books = input.books.map(BookChoice::validated)
        if (books.distinctBy(BookChoice::comparisonKey).size != books.size) throw InvalidBookPoll()
        val readingEnd =
            input.readingDate
                .plusDays(1)
                .atStartOfDay(ZoneId.of("Asia/Seoul"))
                .toOffsetDateTime()
        if (!input.deadline.isAfter(OffsetDateTime.now()) || !input.deadline.isBefore(readingEnd)) throw InvalidBookPoll()
        polls.create(member.clubId, input.copy(books = books))
        return read(member)
    }

    override fun suggest(
        member: CurrentMember,
        id: UUID,
        book: BookChoice,
    ): BookPoll {
        val poll = openPoll(member, id)
        val candidate = book.validated()
        val key = candidate.comparisonKey()
        if (poll.books.any { BookChoice(it.title, it.author).comparisonKey() == key }) return poll
        val next = poll.books.maxOf { it.position } + 1
        if (next > MAX_BOOKS || !polls.appendCandidate(member.clubId, id, next, candidate)) throw BookPollConflict()
        return read(member)
    }

    private fun openPoll(
        member: CurrentMember,
        id: UUID,
    ): BookPoll {
        authorize(member)
        val poll = read(member)
        if (id != poll.id || poll.closed || !poll.deadline.isAfter(OffsetDateTime.now())) throw BookPollConflict()
        return poll
    }

    override fun vote(
        member: CurrentMember,
        id: UUID,
        position: Int?,
    ): BookPoll {
        val poll = openPoll(member, id)
        if (position != null && poll.books.none { it.position == position }) throw InvalidBookPoll()
        polls.vote(member, id, position)
        return read(member)
    }

    override fun close(
        member: CurrentMember,
        id: UUID,
    ): BookPoll {
        authorize(member, true)
        val poll = read(member)
        if (id != poll.id) throw BookPollConflict()
        if (!poll.closed) polls.finish(id)
        return read(member)
    }

    override fun select(
        member: CurrentMember,
        id: UUID,
        position: Int,
        reason: String?,
    ): BookPoll {
        authorize(member, true)
        val poll = read(member)
        if (id != poll.id || !poll.closed || poll.selected != null) throw BookPollConflict()
        val choice = poll.books.find { it.position == position } ?: throw InvalidBookPoll()
        val note = reason?.trim()?.ifBlank { null }
        if ((note?.length ?: 0) > MAX_REASON || (choice.votes < poll.books.maxOf { it.votes } && note == null)) {
            throw InvalidBookPoll()
        }
        polls.select(id, position, note)
        return read(member)
    }

    override fun expire() = polls.lockOverdue().forEach(polls::finish)

    private fun read(member: CurrentMember) = polls.latest(member) ?: throw BookPollConflict()

    private fun authorize(
        member: CurrentMember,
        host: Boolean = false,
    ) {
        if (!member.isActive || (host && !member.isHost) || !polls.lockAccess(member, host)) {
            throw AccessDeniedException("Active club membership required")
        }
    }
}
