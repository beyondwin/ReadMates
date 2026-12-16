package com.readmates.session.adapter.out.persistence

import com.readmates.session.application.CurrentSessionNotOpenException
import com.readmates.session.application.PreparationConflictException
import com.readmates.session.application.model.CheckinResult
import com.readmates.session.application.model.LongReviewResult
import com.readmates.session.application.model.OneLineReviewResult
import com.readmates.session.application.model.QuestionResult
import com.readmates.session.application.model.QuestionRevision
import com.readmates.session.application.model.ReplaceQuestionsCommand
import com.readmates.session.application.model.ReplaceQuestionsResult
import com.readmates.session.application.model.RsvpResult
import com.readmates.session.application.model.SaveCheckinCommand
import com.readmates.session.application.model.SaveLongReviewCommand
import com.readmates.session.application.model.SaveOneLineReviewCommand
import com.readmates.session.application.model.SaveQuestionCommand
import com.readmates.session.application.model.UpdateRsvpCommand
import com.readmates.session.application.model.revise
import com.readmates.session.application.port.out.RefreshMeetingRoundPort
import com.readmates.session.application.port.out.SessionParticipationWritePort
import com.readmates.shared.db.dbString
import com.readmates.shared.db.uuid
import com.readmates.shared.security.AccessDeniedException
import com.readmates.shared.security.CurrentMember
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository
import java.sql.ResultSet
import java.time.LocalDateTime
import java.util.UUID

private data class WritingTarget(
    val club: String,
    val session: String,
    val membership: String,
    val submissionVersion: Long,
    val draftVersion: Long,
)

private data class SavedQuestion(
    val revision: QuestionRevision,
    val createdAt: LocalDateTime,
    val updatedAt: LocalDateTime,
)

@Repository
class JdbcSessionParticipationWriteAdapter(
    private val jdbcTemplate: JdbcTemplate,
    private val rounds: RefreshMeetingRoundPort,
) : SessionParticipationWritePort {
    // SessionMemberWriteService owns the transaction. Lock the latest open
    // session and its exact participant before validating either version.
    private fun target(
        member: CurrentMember,
        expectedSessionId: UUID?,
        editingQuestions: Boolean = false,
    ): WritingTarget {
        if (!member.isActive) throw AccessDeniedException("Approved active membership is required")
        val lock = if (editingQuestions) "for update of s, p for share of c, m" else "for update of p for share of c, s, m"
        val target =
            jdbcTemplate
                .query(
                    """
                    select s.id, p.participation_status, p.question_submission_version, p.question_draft_version
                    from sessions s
                    join clubs c on c.id = s.club_id and c.status = 'ACTIVE'
                    join memberships m on m.club_id = c.id and m.id = ? and m.user_id = ? and m.status = 'ACTIVE'
                    left join session_participants p on p.session_id = s.id and p.club_id = s.club_id and p.membership_id = m.id
                    where s.club_id = ? and s.state = 'OPEN'
                    order by s.number desc
                    limit 1 $lock
                    """.trimIndent(),
                    { row, _ -> row.writingTarget(member) },
                    member.membershipId.dbString(),
                    member.userId.dbString(),
                    member.clubId.dbString(),
                ).singleOrNull() ?: throw CurrentSessionNotOpenException()
        if (expectedSessionId != null && expectedSessionId.dbString() != target.session) throw CurrentSessionNotOpenException()
        return target
    }

    private fun ResultSet.writingTarget(member: CurrentMember): WritingTarget {
        val participation = getString("participation_status")
        if (participation == "REMOVED") throw AccessDeniedException("Current session participation is required")
        if (participation != "ACTIVE") throw CurrentSessionNotOpenException()
        return WritingTarget(
            member.clubId.dbString(),
            getString("id"),
            member.membershipId.dbString(),
            getLong("question_submission_version"),
            getLong("question_draft_version"),
        )
    }

    override fun updateRsvp(command: UpdateRsvpCommand): RsvpResult {
        val target = target(command.member, command.sessionId)
        jdbcTemplate.update(
            """
            update session_participants set rsvp_status = ?, updated_at = utc_timestamp(6)
            where club_id = ? and session_id = ? and membership_id = ?
            """.trimIndent(),
            command.status,
            target.club,
            target.session,
            target.membership,
        )
        return RsvpResult(command.status)
    }

    override fun saveCheckin(command: SaveCheckinCommand): CheckinResult {
        val target = target(command.member, command.sessionId)
        jdbcTemplate.update(
            """
            insert into reading_checkins (id, club_id, session_id, membership_id, reading_progress)
            values (?, ?, ?, ?, ?)
            on duplicate key update reading_progress = values(reading_progress), updated_at = utc_timestamp(6)
            """.trimIndent(),
            UUID.randomUUID().dbString(),
            target.club,
            target.session,
            target.membership,
            command.readingProgress,
        )
        return CheckinResult(command.readingProgress)
    }

    override fun saveQuestion(command: SaveQuestionCommand): QuestionResult {
        val target = target(command.member, command.sessionId, editingQuestions = true)
        val existing = savedQuestions(target)
        val previous = existing.values.find { it.revision.priority == command.priority }?.revision
        // This legacy endpoint addresses a slot, not an ID. A different text
        // replaces the slot instead of moving an old link to an unrelated text.
        val question =
            if (previous != null && previous.text == command.text) {
                previous.edit(command.priority, command.text, command.draftThought ?: previous.thought)
            } else {
                QuestionRevision(UUID.randomUUID(), command.priority, command.text, command.draftThought, 1)
            }
        val retained = existing.values.map { it.revision }.filterNot { it.priority == command.priority }
        persistQuestions(target, existing, retained + question, false)
        return question.result()
    }

    override fun replaceQuestions(command: ReplaceQuestionsCommand): ReplaceQuestionsResult {
        val target = target(command.member, command.sessionId, editingQuestions = true)
        if (
            (command.submissionVersion != null && command.submissionVersion != target.submissionVersion) ||
            (command.draftVersion != null && command.draftVersion != target.draftVersion)
        ) {
            throw PreparationConflictException()
        }

        if (command.draftVersion != null && expiredDraft(target)) throw PreparationConflictException()
        val existing = savedQuestions(target)
        val questions = command.revise(existing.values.map { it.revision })
        val consumeDraft = command.draftVersion != null
        persistQuestions(target, existing, questions, consumeDraft)
        return ReplaceQuestionsResult(
            questions.map { it.result() },
            target.submissionVersion + 1,
            if (consumeDraft) target.draftVersion + 1 else null,
        )
    }

    private fun expiredDraft(target: WritingTarget): Boolean =
        jdbcTemplate
            .queryForList(
                """
                select 1 from preparation_drafts
                where club_id = ? and session_id = ? and membership_id = ?
                  and updated_at <= utc_timestamp(6) - interval 30 day
                for update
                """.trimIndent(),
                target.club,
                target.session,
                target.membership,
            ).isNotEmpty()

    private fun savedQuestions(target: WritingTarget): Map<UUID, SavedQuestion> =
        jdbcTemplate
            .query(
                """
                select id, priority, text, draft_thought, question_version, created_at, updated_at
                from questions where club_id = ? and session_id = ? and membership_id = ? for update
                """.trimIndent(),
                { row, _ ->
                    SavedQuestion(
                        QuestionRevision(
                            row.uuid("id"),
                            row.getInt("priority"),
                            row.getString("text"),
                            row.getString("draft_thought"),
                            row.getLong("question_version"),
                        ),
                        row.getObject("created_at", LocalDateTime::class.java),
                        row.getObject("updated_at", LocalDateTime::class.java),
                    )
                },
                target.club,
                target.session,
                target.membership,
            ).associateBy { it.revision.id }

    private fun persistQuestions(
        target: WritingTarget,
        existing: Map<UUID, SavedQuestion>,
        questions: List<QuestionRevision>,
        consumeDraft: Boolean,
    ) {
        // Priorities are unique and bounded to 1..5. Rebuild the locked set in
        // one transaction so swapping two full slots preserves IDs and dates.
        jdbcTemplate.update(
            "delete from questions where club_id = ? and session_id = ? and membership_id = ?",
            target.club,
            target.session,
            target.membership,
        )
        questions.forEach { item ->
            val previous = existing[item.id]
            jdbcTemplate.update(
                """
                insert into questions (
                  id, club_id, session_id, membership_id, priority, text,
                  draft_thought, question_version, created_at, updated_at
                ) values (?, ?, ?, ?, ?, ?, ?, ?, coalesce(?, utc_timestamp(6)), coalesce(?, utc_timestamp(6)))
                """.trimIndent(),
                item.id.dbString(),
                target.club,
                target.session,
                target.membership,
                item.priority,
                item.text,
                item.thought,
                item.version,
                previous?.createdAt,
                previous?.takeIf { it.revision == item }?.updatedAt,
            )
        }
        if (consumeDraft) {
            jdbcTemplate.update(
                "delete from preparation_drafts where club_id = ? and session_id = ? and membership_id = ?",
                target.club,
                target.session,
                target.membership,
            )
        }
        jdbcTemplate.update(
            """
            update session_participants
            set question_submission_version = question_submission_version + 1,
                question_draft_version = question_draft_version + ?
            where club_id = ? and session_id = ? and membership_id = ?
            """.trimIndent(),
            if (consumeDraft) 1 else 0,
            target.club,
            target.session,
            target.membership,
        )
        rounds.refresh(UUID.fromString(target.club))
    }

    override fun saveOneLineReview(command: SaveOneLineReviewCommand): OneLineReviewResult {
        val target = target(command.member, command.sessionId)
        jdbcTemplate.update(
            """
            insert into one_line_reviews (id, club_id, session_id, membership_id, text, visibility)
            values (?, ?, ?, ?, ?, 'PUBLIC')
            on duplicate key update text = values(text), visibility = values(visibility), updated_at = utc_timestamp(6)
            """.trimIndent(),
            UUID.randomUUID().dbString(),
            target.club,
            target.session,
            target.membership,
            command.text,
        )
        return OneLineReviewResult(command.text)
    }

    override fun saveLongReview(command: SaveLongReviewCommand): LongReviewResult {
        val target = target(command.member, command.sessionId)
        if (command.body.isBlank()) {
            jdbcTemplate.update(
                "delete from long_reviews where club_id = ? and session_id = ? and membership_id = ?",
                target.club,
                target.session,
                target.membership,
            )
            return LongReviewResult("")
        }
        jdbcTemplate.update(
            """
            insert into long_reviews (id, club_id, session_id, membership_id, body, visibility)
            values (?, ?, ?, ?, ?, 'PUBLIC')
            on duplicate key update body = values(body), visibility = values(visibility), updated_at = utc_timestamp(6)
            """.trimIndent(),
            UUID.randomUUID().dbString(),
            target.club,
            target.session,
            target.membership,
            command.body,
        )
        return LongReviewResult(command.body)
    }
}
