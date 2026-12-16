package com.readmates.auth.adapter.out.persistence

import com.readmates.auth.application.model.ClubSessionSummary
import com.readmates.auth.application.port.out.LoadClubSessionsPort
import com.readmates.shared.db.dbString
import com.readmates.shared.db.uuid
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository
import java.time.LocalDate
import java.time.LocalTime
import java.util.UUID

@Repository
class JdbcClubSessionsAdapter(
    private val jdbcTemplate: JdbcTemplate,
) : LoadClubSessionsPort {
    override fun loadOpenSessionsByMembership(userId: UUID): Map<UUID, ClubSessionSummary> =
        jdbcTemplate
            .query(
                """
                select m.id as membership_id, s.book_title, s.book_author, s.book_image_url,
                       s.session_date, s.start_time, p.rsvp_status
                from memberships m
                join clubs c on c.id = m.club_id and c.status = 'ACTIVE'
                join sessions s on s.club_id = c.id and s.state = 'OPEN'
                  and s.number = (
                    select max(open_session.number) from sessions open_session
                    where open_session.club_id = c.id and open_session.state = 'OPEN'
                  )
                left join session_participants p on p.club_id = c.id and p.session_id = s.id
                  and p.membership_id = m.id and p.participation_status = 'ACTIVE'
                where m.user_id = ? and m.status = 'ACTIVE'
                """.trimIndent(),
                { rs, _ ->
                    rs.uuid("membership_id") to
                        ClubSessionSummary(
                            bookTitle = rs.getString("book_title"),
                            bookAuthor = rs.getString("book_author"),
                            bookImageUrl = rs.getString("book_image_url"),
                            date = rs.getObject("session_date", LocalDate::class.java).toString(),
                            startTime = rs.getObject("start_time", LocalTime::class.java).toString(),
                            myRsvpStatus = rs.getString("rsvp_status"),
                        )
                },
                userId.dbString(),
            ).toMap()
}
