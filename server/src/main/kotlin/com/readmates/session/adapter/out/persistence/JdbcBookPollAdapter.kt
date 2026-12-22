package com.readmates.session.adapter.out.persistence

import com.readmates.session.application.model.BookCandidate
import com.readmates.session.application.model.BookChoice
import com.readmates.session.application.model.BookPoll
import com.readmates.session.application.model.CreateBookPoll
import com.readmates.session.application.port.out.BookPollPort
import com.readmates.shared.db.toUtcLocalDateTime
import com.readmates.shared.db.utcOffsetDateTime
import com.readmates.shared.db.uuid
import com.readmates.shared.security.CurrentMember
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository
import java.time.LocalDate
import java.util.UUID

@Repository
class JdbcBookPollAdapter(
    private val db: JdbcTemplate,
) : BookPollPort {
    override fun lockAccess(
        member: CurrentMember,
        requireHost: Boolean,
    ): Boolean {
        val roles =
            db.queryForList(
                """
                select m.role from clubs c join memberships m on c.id=m.club_id
                where c.id=? and c.status='ACTIVE' and m.id=? and m.user_id=? and m.status='ACTIVE' for update
                """.trimIndent(),
                String::class.java,
                member.clubId.toString(),
                member.membershipId.toString(),
                member.userId.toString(),
            )
        return roles.isNotEmpty() && (!requireHost || roles.single() == "HOST")
    }

    override fun latest(member: CurrentMember): BookPoll? {
        val poll =
            db
                .query(
                    """
                    select id, reading_date, deadline, closed_at, selected_position, selection_reason
                    from book_polls where club_id=? order by created_at desc,id desc limit 1 for update
                    """.trimIndent(),
                    { rs, _ ->
                        BookPoll(
                            rs.uuid("id"),
                            rs.getObject("reading_date", LocalDate::class.java),
                            rs.utcOffsetDateTime("deadline"),
                            rs.getObject("closed_at") != null,
                            rs.getObject("selected_position") as Int?,
                            rs.getString("selection_reason"),
                            emptyList(),
                            null,
                        )
                    },
                    member.clubId.toString(),
                ).firstOrNull() ?: return null
        val choices =
            db.query(
                """
                select b.ordinal,b.title,b.author,coalesce(b.final_votes,count(m.id)) votes,
                       max(if(m.id=?,b.ordinal,null)) mine
                from book_candidates b
                left join book_votes v on v.poll_id=b.poll_id and v.club_id=b.club_id and v.candidate=b.ordinal
                left join memberships m on m.id=v.membership_id and m.club_id=v.club_id and m.status='ACTIVE'
                where b.poll_id=? and b.club_id=?
                group by b.ordinal,b.title,b.author,b.final_votes order by b.ordinal
                """.trimIndent(),
                { rs, _ ->
                    BookCandidate(rs.getInt("ordinal"), rs.getString("title"), rs.getString("author"), rs.getInt("votes")) to
                        rs.getInt("mine").takeIf { it > 0 }
                },
                member.membershipId.toString(),
                poll.id.toString(),
                member.clubId.toString(),
            )
        val result = poll.copy(books = choices.map { it.first }, myVote = choices.firstNotNullOfOrNull { it.second })
        if (poll.selected == null) return result
        return db
            .query(
                """
                select s.id, m.role, s.state, s.session_date, sp.participation_status
                from book_poll_sessions link
                join sessions s on s.club_id=link.club_id and s.id=link.session_id
                join memberships m on m.club_id=s.club_id and m.id=? and m.user_id=? and m.status='ACTIVE'
                left join session_participants sp on sp.club_id=s.club_id and sp.session_id=s.id and sp.membership_id=m.id
                where link.club_id=? and link.poll_id=?
                """.trimIndent(),
                { rs, _ ->
                    val host = member.isHost && rs.getString("role") == "HOST"
                    val current = rs.getString("state") == "OPEN" && rs.getString("participation_status") == "ACTIVE"
                    result.copy(
                        hostSessionId = rs.uuid("id").takeIf { host },
                        currentMeeting = current,
                        meetingDate = rs.getObject("session_date", LocalDate::class.java).takeIf { host || current },
                    )
                },
                member.membershipId.toString(),
                member.userId.toString(),
                member.clubId.toString(),
                poll.id.toString(),
            ).singleOrNull() ?: result
    }

    override fun create(
        clubId: UUID,
        input: CreateBookPoll,
    ) {
        val id = UUID.randomUUID().toString()
        db.update(
            "insert into book_polls(id,club_id,reading_date,deadline) values (?,?,?,?)",
            id,
            clubId.toString(),
            input.readingDate,
            input.deadline.toUtcLocalDateTime(),
        )
        db.batchUpdate(
            "insert into book_candidates(poll_id,club_id,ordinal,title,author) values (?,?,?,?,?)",
            input.books.mapIndexed { i, book -> arrayOf<Any>(id, clubId.toString(), i + 1, book.title, book.author) },
        )
    }

    override fun appendCandidate(
        clubId: UUID,
        id: UUID,
        position: Int,
        book: BookChoice,
    ): Boolean =
        db.update(
            """
            insert into book_candidates(poll_id,club_id,ordinal,title,author)
            select id,club_id,?,?,? from book_polls
            where id=? and club_id=? and closed_at is null and deadline>utc_timestamp(6)
            """.trimIndent(),
            position,
            book.title,
            book.author,
            id.toString(),
            clubId.toString(),
        ) == 1

    override fun vote(
        member: CurrentMember,
        id: UUID,
        position: Int?,
    ) {
        val args = arrayOf(id.toString(), member.clubId.toString(), member.membershipId.toString())
        if (position == null) {
            db.update("delete from book_votes where poll_id=? and club_id=? and membership_id=?", *args)
        } else {
            db.update(
                """
                insert into book_votes(poll_id,club_id,membership_id,candidate) values (?,?,?,?)
                on duplicate key update candidate=?
                """.trimIndent(),
                *args,
                position,
                position,
            )
        }
    }

    override fun finish(id: UUID) {
        db.update(
            """
            update book_candidates b set final_votes=(
              select count(*) from book_votes v join memberships m on m.id=v.membership_id and m.club_id=v.club_id
              where v.poll_id=b.poll_id and v.club_id=b.club_id and v.candidate=b.ordinal and m.status='ACTIVE'
            ) where b.poll_id=?
            """.trimIndent(),
            id.toString(),
        )
        db.update("delete from book_votes where poll_id=?", id.toString())
        db.update("update book_polls set closed_at=utc_timestamp(6) where id=?", id.toString())
    }

    override fun select(
        id: UUID,
        position: Int,
        reason: String?,
    ) {
        db.update("update book_polls set selected_position=?, selection_reason=? where id=?", position, reason, id.toString())
    }

    override fun lockOverdue(): List<UUID> =
        db.query(
            """
            select id from book_polls where closed_at is null and deadline <= utc_timestamp(6)
            order by deadline limit 25 for update skip locked
            """.trimIndent(),
            { rs, _ -> rs.uuid("id") },
        )
}
