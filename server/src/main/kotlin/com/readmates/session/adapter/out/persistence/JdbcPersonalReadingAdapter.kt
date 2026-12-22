package com.readmates.session.adapter.out.persistence

import com.readmates.session.application.model.Passage
import com.readmates.session.application.model.PassageInput
import com.readmates.session.application.model.ReadingBook
import com.readmates.session.application.model.ReadingQuestion
import com.readmates.session.application.port.out.PersonalReadingPort
import com.readmates.shared.db.dbString
import com.readmates.shared.db.uuid
import com.readmates.shared.security.CurrentMember
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository
import java.time.LocalDate
import java.util.UUID

@Repository
class JdbcPersonalReadingAdapter(
    private val db: JdbcTemplate,
) : PersonalReadingPort {
    override fun active(
        member: CurrentMember,
        lock: Boolean,
    ): Boolean =
        db
            .queryForList(
                """
                select m.id from memberships m join clubs c on c.id=m.club_id
                where m.id=? and m.user_id=? and m.club_id=? and m.status='ACTIVE' and c.status='ACTIVE'
                """.trimIndent() + if (lock) " for update" else "",
                member.membershipId.dbString(),
                member.userId.dbString(),
                member.clubId.dbString(),
            ).isNotEmpty()

    override fun participating(
        member: CurrentMember,
        sessionId: UUID,
    ): Boolean =
        db
            .queryForList(
                """
                select s.id from sessions s join session_participants p on p.session_id=s.id and p.club_id=s.club_id
                where s.club_id=? and s.id=? and p.membership_id=? and p.participation_status='ACTIVE'
                and (s.state='OPEN' or (s.state in ('CLOSED','PUBLISHED') and (s.visibility in ('MEMBER','PUBLIC') or (? and s.visibility='MEMBER_ONLY'))))
                for update
                """.trimIndent(),
                member.clubId.dbString(),
                sessionId.dbString(),
                member.membershipId.dbString(),
                member.isActive,
            ).isNotEmpty()

    override fun books(member: CurrentMember): List<ReadingBook> {
        val club = member.clubId.dbString()
        val owner = member.membershipId.dbString()
        val passages =
            db
                .query(
                    """
                    select * from reading_passages where club_id=? and membership_id=?
                    order by page_number, created_at, id
                    """.trimIndent(),
                    { rs, _ ->
                        rs.uuid("session_id") to
                            Passage(
                                rs.uuid("id"),
                                rs.getInt("page_number"),
                                rs.getString("passage_text"),
                                rs.getInt("revision"),
                            )
                    },
                    club,
                    owner,
                ).groupBy({ it.first }, { it.second })
        val questions =
            db
                .query(
                    "select session_id, id, text from questions where club_id=? and membership_id=? order by priority, id",
                    { rs, _ -> rs.uuid("session_id") to ReadingQuestion(rs.uuid("id"), rs.getString("text")) },
                    club,
                    owner,
                ).groupBy({ it.first }, { it.second })
        return db
            .query(
                BOOKS,
                { rs, _ ->
                    val id = rs.uuid("id")
                    val entries = questions[id].orEmpty()
                    val participating = rs.getBoolean("participating")
                    ReadingBook(
                        id,
                        rs.getInt("number"),
                        rs.getObject("session_date", LocalDate::class.java),
                        rs.getString("book_title"),
                        rs.getString("book_author"),
                        rs.getString("book_image_url"),
                        rs.getString("state") == "OPEN",
                        participating,
                        rs.getBoolean("attended"),
                        rs.getObject("reading_progress") as Int?,
                        rs.getString("text"),
                        rs.getString("body"),
                        entries.map { it.body },
                        passages[id].orEmpty(),
                        entries.takeIf { participating && member.isActive },
                    )
                },
                owner,
                owner,
                owner,
                owner,
                club,
                member.isActive,
            ).filter {
                it.attended || it.progress != null || it.line != null || it.review != null ||
                    it.participating || it.questions.isNotEmpty() || it.passages.isNotEmpty()
            }
    }

    override fun save(
        member: CurrentMember,
        id: UUID?,
        input: PassageInput,
    ): Boolean {
        val club = member.clubId.dbString()
        val owner = member.membershipId.dbString()
        return if (id == null) {
            db.update(
                """
                insert into reading_passages (id,club_id,membership_id,session_id,page_number,passage_text)
                values (?,?,?,?,?,?)
                """.trimIndent(),
                UUID.randomUUID().dbString(),
                club,
                owner,
                input.sessionId.dbString(),
                input.page,
                input.text,
            ) == 1
        } else {
            db.update(
                """
                update reading_passages set page_number=?, passage_text=?, revision=revision+1
                where id=? and club_id=? and membership_id=? and session_id=? and revision=?
                """.trimIndent(),
                input.page,
                input.text,
                id.dbString(),
                club,
                owner,
                input.sessionId.dbString(),
                input.revision,
            ) == 1
        }
    }

    override fun remove(
        member: CurrentMember,
        id: UUID,
        revision: Int,
    ): Boolean =
        db.update(
            "delete from reading_passages where id=? and club_id=? and membership_id=? and revision=?",
            id.dbString(),
            member.clubId.dbString(),
            member.membershipId.dbString(),
            revision,
        ) == 1
}

private val BOOKS =
    """
    select s.id,s.number,s.session_date,s.book_title,s.book_author,s.book_image_url,s.state,
      p.participation_status='ACTIVE' as participating,
      p.participation_status='ACTIVE' and p.attendance_status='ATTENDED' as attended,
      c.reading_progress, l.text, r.body
    from sessions s
    left join session_participants p on p.session_id=s.id and p.club_id=s.club_id and p.membership_id=?
    left join reading_checkins c on c.session_id=s.id and c.club_id=s.club_id and c.membership_id=?
    left join one_line_reviews l on l.session_id=s.id and l.club_id=s.club_id and l.membership_id=?
    left join long_reviews r on r.session_id=s.id and r.club_id=s.club_id and r.membership_id=?
    where s.club_id=? and (s.state='OPEN' or (s.state in ('CLOSED','PUBLISHED') and (s.visibility in ('MEMBER','PUBLIC') or (? and s.visibility='MEMBER_ONLY'))))
    order by s.session_date desc,s.number desc
    """.trimIndent()
