package com.readmates.feedback.adapter.out.persistence

import com.readmates.feedback.application.model.FeedbackAttendee
import com.readmates.feedback.application.model.FeedbackLink
import com.readmates.feedback.application.model.FeedbackLinkConflict
import com.readmates.feedback.application.model.FeedbackLinkStatus
import com.readmates.feedback.application.model.FeedbackProposal
import com.readmates.feedback.application.model.FeedbackReservation
import com.readmates.feedback.application.model.FeedbackScope
import com.readmates.feedback.application.port.out.FeedbackLinkPort
import com.readmates.shared.db.dbString
import com.readmates.shared.db.utcOffsetDateTimeOrNull
import com.readmates.shared.db.uuid
import com.readmates.shared.security.CurrentMember
import org.springframework.dao.DuplicateKeyException
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository
import java.util.UUID

@Repository
class JdbcFeedbackLinkAdapter(
    private val db: JdbcTemplate,
) : FeedbackLinkPort {
    override fun permitted(
        member: CurrentMember,
        host: Boolean,
    ): Boolean =
        db
            .queryForList(
                """
                select m.id from memberships m join clubs c on c.id=m.club_id
                where m.club_id=? and m.id=? and m.user_id=? and c.status='ACTIVE'
                  and m.status='ACTIVE' and (not ? or m.role='HOST') for share
                """.trimIndent(),
                member.clubId.dbString(),
                member.membershipId.dbString(),
                member.userId.dbString(),
                host,
            ).isNotEmpty()

    override fun lockClosedSession(
        clubId: UUID,
        sessionId: UUID,
    ): Boolean =
        db
            .queryForList(
                "select id from sessions where club_id=? and id=? and state in ('CLOSED','PUBLISHED') for update",
                clubId.dbString(),
                sessionId.dbString(),
            ).isNotEmpty()

    override fun attendees(scope: FeedbackScope): List<FeedbackAttendee> =
        db.query(
            """
            select m.id,
              if(coalesce(m.short_name,u.name) like '%@%', '참석자', coalesce(m.short_name,u.name)) as display_name,
              if(u.name like '%@%', '참석자', u.name) as account_name
            from session_participants p join memberships m on p.club_id=m.club_id and p.membership_id=m.id
            join users u on u.id=m.user_id
            where p.club_id=? and p.session_id=? and p.participation_status='ACTIVE'
              and p.attendance_status='ATTENDED' and m.status='ACTIVE'
            order by display_name, m.id for share
            """.trimIndent(),
            { row, _ -> FeedbackAttendee(row.uuid("id"), row.getString("display_name"), row.getString("account_name")) },
            scope.clubId.dbString(),
            scope.sessionId.dbString(),
        )

    override fun purgeObsolete(scope: FeedbackScope) {
        db.update(
            """
            delete l from feedback_links l
            join memberships m on m.club_id=l.club_id and m.id=l.membership_id
            join session_participants p on p.club_id=l.club_id and p.session_id=l.session_id and p.membership_id=l.membership_id
            where l.club_id=? and l.session_id=? and (
              l.document_id<>? or l.expires_at<=utc_timestamp(6) or m.status<>'ACTIVE'
              or p.attendance_status<>'ATTENDED' or p.participation_status<>'ACTIVE'
            )
            """.trimIndent(),
            scope.clubId.dbString(),
            scope.sessionId.dbString(),
            scope.documentId.dbString(),
        )
    }

    override fun reservations(scope: FeedbackScope): List<FeedbackReservation> =
        db.query(
            """
            select membership_id,block_key,request_id from feedback_links
            where club_id=? and session_id=? and document_id=? and (expires_at is null or expires_at>utc_timestamp(6)) for share
            """.trimIndent(),
            { row, _ -> FeedbackReservation(row.uuid("membership_id"), row.uuid("block_key"), row.uuid("request_id")) },
            scope.clubId.dbString(),
            scope.sessionId.dbString(),
            scope.documentId.dbString(),
        )

    override fun create(
        scope: FeedbackScope,
        proposal: FeedbackProposal,
    ) {
        try {
            db.update(
                "insert into feedback_link_requests (document_id,request_id) values (?,?)",
                scope.documentId.dbString(),
                proposal.requestId.dbString(),
            )
            db.update(
                """
                insert into feedback_links
                  (id,club_id,session_id,membership_id,document_id,request_id,block_key,status,version,expires_at)
                values (?,?,?,?,?,?,?,'PENDING',1,utc_timestamp(6) + interval 7 day)
                """.trimIndent(),
                UUID.randomUUID().dbString(),
                scope.clubId.dbString(),
                scope.sessionId.dbString(),
                proposal.membershipId.dbString(),
                scope.documentId.dbString(),
                proposal.requestId.dbString(),
                proposal.blockKey.dbString(),
            )
        } catch (_: DuplicateKeyException) {
            throw FeedbackLinkConflict()
        }
    }

    override fun find(
        scope: FeedbackScope,
        membershipId: UUID,
    ): FeedbackLink? =
        db
            .query(
                """
                select id,block_key,status,version,expires_at from feedback_links
                where club_id=? and session_id=? and document_id=? and membership_id=?
                  and (expires_at is null or expires_at>utc_timestamp(6)) for share
                """.trimIndent(),
                { row, _ ->
                    FeedbackLink(
                        row.uuid("id"),
                        row.uuid("block_key"),
                        FeedbackLinkStatus.valueOf(row.getString("status")),
                        row.getLong("version"),
                        row.utcOffsetDateTimeOrNull("expires_at"),
                    )
                },
                scope.clubId.dbString(),
                scope.sessionId.dbString(),
                scope.documentId.dbString(),
                membershipId.dbString(),
            ).singleOrNull()

    override fun accept(
        scope: FeedbackScope,
        link: FeedbackLink,
    ) {
        val updated =
            db.update(
                """
                update feedback_links set status='ACCEPTED', version=version+1, expires_at=null
                where club_id=? and session_id=? and document_id=? and id=? and version=?
                  and status='PENDING' and expires_at>utc_timestamp(6)
                """.trimIndent(),
                scope.clubId.dbString(),
                scope.sessionId.dbString(),
                scope.documentId.dbString(),
                link.proposalId.dbString(),
                link.version,
            )
        if (updated != 1) throw FeedbackLinkConflict()
    }

    override fun wasRemoved(
        scope: FeedbackScope,
        receipt: UUID,
    ): Boolean =
        db
            .queryForList(
                "select request_id from feedback_link_requests where document_id=? and request_id=?",
                scope.documentId.dbString(),
                receipt.dbString(),
            ).isNotEmpty()

    override fun remove(
        scope: FeedbackScope,
        link: FeedbackLink,
        receipt: UUID,
    ) {
        val removed =
            db.update(
                """
                delete from feedback_links where club_id=? and session_id=? and document_id=? and id=? and version=?
                  and (expires_at is null or expires_at>utc_timestamp(6))
                """.trimIndent(),
                scope.clubId.dbString(),
                scope.sessionId.dbString(),
                scope.documentId.dbString(),
                link.proposalId.dbString(),
                link.version,
            )
        if (removed != 1) throw FeedbackLinkConflict()
        db.update(
            "insert into feedback_link_requests (document_id,request_id) values (?,?)",
            scope.documentId.dbString(),
            receipt.dbString(),
        )
    }

    override fun expireBatch() {
        db.update("delete from feedback_links where expires_at<=utc_timestamp(6) order by expires_at limit 500")
    }
}
