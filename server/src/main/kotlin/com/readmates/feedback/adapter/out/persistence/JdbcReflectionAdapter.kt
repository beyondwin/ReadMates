package com.readmates.feedback.adapter.out.persistence

import com.readmates.feedback.application.model.ReflectionConflict
import com.readmates.feedback.application.model.ReflectionNote
import com.readmates.feedback.application.model.ReflectionSource
import com.readmates.feedback.application.port.out.ReflectionPort
import com.readmates.shared.db.dbString
import com.readmates.shared.db.uuid
import com.readmates.shared.security.CurrentMember
import org.springframework.dao.DuplicateKeyException
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository
import java.time.LocalDate
import java.util.UUID

@Repository
class JdbcReflectionAdapter(
    private val db: JdbcTemplate,
) : ReflectionPort {
    override fun sources(
        member: CurrentMember,
        pair: Pair<UUID, UUID>?,
    ): List<ReflectionSource> =
        db.query(
            """
            select l.id, l.session_id, s.number, s.book_title, s.session_date, l.document_id, l.block_key, d.source_text
            from feedback_links l
            join sessions s on s.club_id=l.club_id and s.id=l.session_id
            join session_feedback_documents d on d.id=l.document_id and d.session_id=s.id and d.club_id=s.club_id
            join session_participants p on p.session_id=s.id and p.club_id=s.club_id and p.membership_id=l.membership_id
            where l.club_id=? and l.membership_id=? and l.status='ACCEPTED'
              and (? or l.id in (?,?))
              and s.state in ('CLOSED','PUBLISHED') and p.participation_status='ACTIVE' and p.attendance_status='ATTENDED'
              and not exists (select 1 from session_feedback_documents newer
                              where newer.session_id=d.session_id and newer.club_id=d.club_id and newer.version>d.version)
            order by s.session_date desc,s.number desc,s.id desc for share
            """.trimIndent(),
            { row, _ ->
                ReflectionSource(
                    row.uuid("id"),
                    row.uuid("session_id"),
                    row.getInt("number"),
                    row.getString("book_title"),
                    row.getObject("session_date", LocalDate::class.java),
                    row.uuid("document_id"),
                    row.uuid("block_key"),
                    row.getString("source_text"),
                )
            },
            member.clubId.dbString(),
            member.membershipId.dbString(),
            pair == null,
            pair?.first?.dbString(),
            pair?.second?.dbString(),
        )

    override fun notes(member: CurrentMember): List<ReflectionNote> =
        db.query(
            "select first_id,second_id,body,version from private_reflections where club_id=? and membership_id=?",
            { r, _ -> ReflectionNote(r.uuid("first_id"), r.uuid("second_id"), r.getString("body"), r.uuid("version")) },
            member.clubId.dbString(),
            member.membershipId.dbString(),
        )

    override fun save(
        member: CurrentMember,
        note: ReflectionNote,
        previous: UUID?,
    ) {
        val values =
            arrayOf(
                note.body,
                note.version.dbString(),
                member.clubId.dbString(),
                member.membershipId.dbString(),
                note.firstId.dbString(),
                note.secondId.dbString(),
            )
        if (previous == null) {
            try {
                db.update(
                    "insert into private_reflections (body,version,club_id,membership_id,first_id,second_id) values (?,?,?,?,?,?)",
                    *values,
                )
            } catch (_: DuplicateKeyException) {
                throw ReflectionConflict()
            }
        } else {
            val count =
                db.update(
                    "update private_reflections set body=?,version=? where club_id=? and membership_id=? and first_id=? and second_id=? and version=?",
                    *values,
                    previous.dbString(),
                )
            if (count != 1) throw ReflectionConflict()
        }
    }

    override fun remove(
        member: CurrentMember,
        note: ReflectionNote,
    ) {
        val count =
            db.update(
                "delete from private_reflections where club_id=? and membership_id=? and first_id=? and second_id=? and version=?",
                member.clubId.dbString(),
                member.membershipId.dbString(),
                note.firstId.dbString(),
                note.secondId.dbString(),
                note.version.dbString(),
            )
        if (count != 1) throw ReflectionConflict()
    }
}
