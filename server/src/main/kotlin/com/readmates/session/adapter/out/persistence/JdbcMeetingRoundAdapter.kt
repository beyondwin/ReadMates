package com.readmates.session.adapter.out.persistence

import com.readmates.auth.domain.BookClubAvatarKey
import com.readmates.session.application.model.MeetingRound
import com.readmates.session.application.model.RoundMark
import com.readmates.session.application.model.RoundPhase
import com.readmates.session.application.model.RoundQuestion
import com.readmates.session.application.model.RoundScope
import com.readmates.session.application.model.RoundStatus
import com.readmates.session.application.port.out.MeetingRoundPort
import com.readmates.session.application.port.out.RefreshMeetingRoundPort
import com.readmates.shared.db.dbString
import com.readmates.shared.db.uuid
import com.readmates.shared.security.CurrentMember
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository
import java.util.UUID

@Repository
class JdbcMeetingRoundAdapter(
    private val db: JdbcTemplate,
) : MeetingRoundPort,
    RefreshMeetingRoundPort {
    override fun permitted(
        member: CurrentMember,
        scope: RoundScope,
        host: Boolean,
        writing: Boolean,
    ): Boolean {
        val lock = if (writing) "for update" else "for share"
        val session =
            db.queryForList(
                "select id from sessions where club_id = ? and id = ? and state = 'OPEN' $lock",
                scope.clubId.dbString(),
                scope.sessionId.dbString(),
            )
        if (session.isEmpty()) return false
        return db
            .queryForList(
                """
                select m.id from session_participants p
                join clubs c on c.id = p.club_id and c.status = 'ACTIVE'
                join memberships m on m.id = p.membership_id and m.club_id = p.club_id and m.status = 'ACTIVE'
                where p.club_id = ? and p.session_id = ? and p.membership_id = ?
                  and p.participation_status = 'ACTIVE' and m.user_id = ? and (not ? or m.role = 'HOST')
                for share
                """.trimIndent(),
                scope.clubId.dbString(),
                scope.sessionId.dbString(),
                member.membershipId.dbString(),
                member.userId.dbString(),
                host,
            ).isNotEmpty()
    }

    override fun load(scope: RoundScope): MeetingRound? {
        val state =
            db
                .query(
                    """
                    select phase, version, current_question_id from meeting_rounds
                    where club_id = ? and session_id = ? for share
                    """.trimIndent(),
                    { row, _ ->
                        MeetingRound(
                            RoundPhase.valueOf(row.getString("phase")),
                            row.getLong("version"),
                            row.getString("current_question_id")?.let(UUID::fromString),
                        )
                    },
                    scope.clubId.dbString(),
                    scope.sessionId.dbString(),
                ).singleOrNull() ?: return null
        val items =
            db.query(
                """
                select question_id, question_version, status from meeting_round_items
                where club_id = ? and session_id = ? order by position_index for share
                """.trimIndent(),
                { row, _ ->
                    RoundMark(row.uuid("question_id"), row.getLong("question_version"), RoundStatus.valueOf(row.getString("status")))
                },
                scope.clubId.dbString(),
                scope.sessionId.dbString(),
            )
        return state.copy(items = items)
    }

    override fun questions(scope: RoundScope): List<RoundQuestion> =
        db.query(
            """
            select q.id, q.question_version, q.text, q.draft_thought, coalesce(m.short_name, u.name) as author_name, m.avatar_key
            from questions q
            join memberships m on m.id = q.membership_id and m.club_id = q.club_id and m.status = 'ACTIVE'
            join users u on u.id = m.user_id
            join session_participants p on p.club_id = q.club_id and p.session_id = q.session_id
              and p.membership_id = m.id and p.participation_status = 'ACTIVE'
            where q.club_id = ? and q.session_id = ?
            order by q.priority, q.created_at, u.name, q.id for share
            """.trimIndent(),
            { row, _ ->
                RoundQuestion(
                    row.uuid("id"),
                    row.getLong("question_version"),
                    row.getString("text"),
                    row.getString("draft_thought"),
                    row.getString("author_name"),
                    (BookClubAvatarKey.fromWireValue(row.getString("avatar_key")) ?: BookClubAvatarKey.fallback).wireValue,
                )
            },
            scope.clubId.dbString(),
            scope.sessionId.dbString(),
        )

    override fun persist(
        scope: RoundScope,
        previous: MeetingRound?,
        next: MeetingRound,
    ) {
        val clubId = scope.clubId.dbString()
        val sessionId = scope.sessionId.dbString()
        db.update(
            """
            insert into meeting_rounds (club_id, session_id, phase, current_question_id, version)
            values (?, ?, ?, ?, ?)
            on duplicate key update phase = values(phase), current_question_id = values(current_question_id),
              version = values(version), ended_at = if(values(phase) = 'ENDED', coalesce(ended_at, utc_timestamp(6)), null)
            """.trimIndent(),
            clubId,
            sessionId,
            next.phase.name,
            next.currentId?.dbString(),
            next.version,
        )
        if (previous?.items == next.items) return
        db.update("delete from meeting_round_items where club_id = ? and session_id = ?", clubId, sessionId)
        if (next.items.isEmpty()) return
        db.batchUpdate(
            """
            insert into meeting_round_items (club_id, session_id, question_id, question_version, position_index, status)
            values (?, ?, ?, ?, ?, ?)
            """.trimIndent(),
            next.items.mapIndexed { index, item ->
                arrayOf<Any>(clubId, sessionId, item.id.dbString(), item.version, index, item.status.name)
            },
        )
    }

    override fun receipt(
        scope: RoundScope,
        requestId: UUID,
    ): String? =
        db
            .queryForList(
                "select command_key from meeting_round_commands where club_id = ? and session_id = ? and request_id = ? for share",
                String::class.java,
                scope.clubId.dbString(),
                scope.sessionId.dbString(),
                requestId.dbString(),
            ).singleOrNull()

    override fun record(
        scope: RoundScope,
        requestId: UUID,
        key: String,
    ) {
        db.update(
            "insert into meeting_round_commands (club_id, session_id, request_id, command_key) values (?, ?, ?, ?)",
            scope.clubId.dbString(),
            scope.sessionId.dbString(),
            requestId.dbString(),
            key,
        )
    }

    // Called in the same transaction as the source edit, never from a poll.
    override fun refresh(clubId: UUID) {
        val sessions =
            db.query(
                """
                select s.id from meeting_rounds r join sessions s on s.id = r.session_id and s.club_id = r.club_id
                where r.club_id = ? and s.state = 'OPEN' for update of s
                """.trimIndent(),
                { row, _ -> RoundScope(clubId, row.uuid("id")) },
                clubId.dbString(),
            )
        sessions.forEach { scope ->
            val saved = load(scope) ?: return@forEach
            val aligned = saved.align(questions(scope))
            if (saved != aligned) persist(scope, saved, aligned)
        }
    }
}
