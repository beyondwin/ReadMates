package com.readmates.session.adapter.out.persistence

import com.readmates.session.application.model.DraftOwner
import com.readmates.session.application.model.DraftQuestion
import com.readmates.session.application.model.DraftVersions
import com.readmates.session.application.model.PreparationDraft
import com.readmates.session.application.port.out.PreparationDraftPort
import com.readmates.shared.db.dbString
import com.readmates.shared.db.utcOffsetDateTime
import com.readmates.shared.db.uuid
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository
import tools.jackson.databind.ObjectMapper
import java.util.UUID

private const val DRAFT_SCOPE = "club_id = ? and session_id = ? and membership_id = ?"
private const val EXPIRED = "updated_at <= utc_timestamp(6) - interval 30 day"

@Repository
class JdbcPreparationDraftAdapter(
    private val db: JdbcTemplate,
    private val mapper: ObjectMapper,
) : PreparationDraftPort {
    override fun lockParticipant(
        owner: DraftOwner,
        userId: UUID,
    ): DraftVersions? =
        db
            .query(
                """
                select p.question_draft_version, p.question_submission_version
                from session_participants p
                join clubs c on c.id = p.club_id and c.status = 'ACTIVE'
                join sessions s on s.id = p.session_id and s.club_id = p.club_id and s.state = 'OPEN'
                join memberships m on m.id = p.membership_id and m.club_id = p.club_id and m.status = 'ACTIVE'
                where p.club_id = ? and p.session_id = ? and p.membership_id = ?
                  and m.user_id = ? and p.participation_status = 'ACTIVE'
                for update of p for share of c, s, m
                """.trimIndent(),
                { rs, _ -> DraftVersions(rs.getLong("question_draft_version"), rs.getLong("question_submission_version")) },
                owner.clubId.dbString(),
                owner.sessionId.dbString(),
                owner.membershipId.dbString(),
                userId.dbString(),
            ).singleOrNull()

    override fun ownedQuestionIds(owner: DraftOwner): Set<UUID> =
        db
            .query(
                "select id from questions where $DRAFT_SCOPE for share",
                { rs, _ -> rs.uuid("id") },
                owner.clubId.dbString(),
                owner.sessionId.dbString(),
                owner.membershipId.dbString(),
            ).toSet()

    override fun load(
        owner: DraftOwner,
        versions: DraftVersions,
        includeText: Boolean,
    ): PreparationDraft {
        val projection = if (includeText) ", questions_json" else ""
        return db
            .query(
                "select updated_at, base_submission_version$projection from preparation_drafts where $DRAFT_SCOPE for share",
                { rs, _ ->
                    val questions =
                        if (includeText) {
                            mapper.readValue(rs.getString("questions_json"), Array<DraftQuestion>::class.java).toList()
                        } else {
                            emptyList()
                        }
                    PreparationDraft(
                        versions.draftVersion,
                        versions.submissionVersion,
                        rs.getLong("base_submission_version"),
                        rs.utcOffsetDateTime("updated_at"),
                        questions,
                    )
                },
                owner.clubId.dbString(),
                owner.sessionId.dbString(),
                owner.membershipId.dbString(),
            ).singleOrNull() ?: PreparationDraft(versions.draftVersion, versions.submissionVersion)
    }

    override fun write(
        owner: DraftOwner,
        submissionVersion: Long,
        questions: List<DraftQuestion>,
    ) {
        db.update(
            """
            insert into preparation_drafts (club_id, session_id, membership_id, base_submission_version, questions_json, updated_at)
            values (?, ?, ?, ?, ?, utc_timestamp(6))
            on duplicate key update base_submission_version = values(base_submission_version),
              questions_json = values(questions_json), updated_at = utc_timestamp(6)
            """.trimIndent(),
            owner.clubId.dbString(),
            owner.sessionId.dbString(),
            owner.membershipId.dbString(),
            submissionVersion,
            mapper.writeValueAsString(questions),
        )
        advance(owner)
    }

    override fun delete(owner: DraftOwner) {
        db.update(
            "delete from preparation_drafts where $DRAFT_SCOPE",
            owner.clubId.dbString(),
            owner.sessionId.dbString(),
            owner.membershipId.dbString(),
        )
        advance(owner)
    }

    override fun discardExpired(owner: DraftOwner): Boolean {
        val deleted =
            db.update(
                "delete from preparation_drafts where $DRAFT_SCOPE and $EXPIRED",
                owner.clubId.dbString(),
                owner.sessionId.dbString(),
                owner.membershipId.dbString(),
            )
        if (deleted == 0) return false
        advance(owner)
        return true
    }

    override fun lockExpiredBatch(): List<DraftOwner> =
        db.query(
            """
            select d.club_id, d.session_id, d.membership_id from preparation_drafts d
            join session_participants p using (club_id, session_id, membership_id)
            where d.$EXPIRED
            order by d.updated_at limit 100 for update skip locked
            """.trimIndent(),
            { rs, _ -> DraftOwner(rs.uuid("club_id"), rs.uuid("session_id"), rs.uuid("membership_id")) },
        )

    private fun advance(owner: DraftOwner) {
        // Keep private editing out of the shared participation activity timestamp.
        check(
            db.update(
                """
                update session_participants set question_draft_version = question_draft_version + 1,
                  updated_at = updated_at where $DRAFT_SCOPE
                """.trimIndent(),
                owner.clubId.dbString(),
                owner.sessionId.dbString(),
                owner.membershipId.dbString(),
            ) == 1,
        )
    }
}
