package com.readmates.notification.adapter.out.persistence

import com.readmates.notification.application.model.MemberNotificationItem
import com.readmates.notification.application.port.out.MemberNotificationPort
import com.readmates.notification.domain.NotificationEventType
import com.readmates.shared.db.dbString
import com.readmates.shared.db.toUtcLocalDateTime
import com.readmates.shared.db.utcOffsetDateTime
import com.readmates.shared.db.utcOffsetDateTimeOrNull
import com.readmates.shared.db.uuid
import com.readmates.shared.paging.CursorCodec
import com.readmates.shared.paging.CursorPage
import com.readmates.shared.paging.PageRequest
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository
import java.sql.ResultSet
import java.time.OffsetDateTime
import java.util.UUID

@Repository
class JdbcMemberNotificationAdapter(
    private val jdbcTemplate: JdbcTemplate,
) : MemberNotificationPort {
    override fun listForMembership(
        clubId: UUID,
        membershipId: UUID,
        pageRequest: PageRequest,
    ): CursorPage<MemberNotificationItem> {
        val cursor = MemberNotificationCreatedAtDescCursor.from(pageRequest.cursor)
        val createdBefore = cursor?.createdAt?.toUtcLocalDateTime()
        val rows =
            jdbcTemplate.query(
                """
                select inbox.*,
                  case when announced.snapshot_sha256 = dispatch.content_revision
                         and current_record.snapshot_sha256 <> announced.snapshot_sha256 then
                    case when inbox.event_type = 'FEEDBACK_DOCUMENT_PUBLISHED' and exists (
                        select 1 from session_feedback_documents f
                        where f.session_id = meeting.id and f.club_id = meeting.club_id
                    ) then $memberFeedbackChanged
                    when inbox.event_type = 'SESSION_RECORD_UPDATED' then $memberRecordChanged end
                  end as content_changed,
                  case when meeting.id is not null and (
                      inbox.event_type <> 'FEEDBACK_DOCUMENT_PUBLISHED' or exists (
                        select 1 from session_feedback_documents f
                        where f.session_id = meeting.id and f.club_id = meeting.club_id
                      )
                  ) then (
                    select case
                      when count(*) = 0 then null
                      when max((other.created_at, other.id) > (inbox.created_at, inbox.id)) = 1 then 'EARLIER'
                      else 'LATEST' end
                    from notification_manual_dispatches d
                    join member_notifications other on other.club_id = d.club_id and other.event_id = d.event_id
                      and other.event_type = d.event_type
                    where d.club_id = meeting.club_id and d.session_id = meeting.id and d.event_type = inbox.event_type
                      and other.recipient_membership_id = inbox.recipient_membership_id and other.id <> inbox.id
                  ) end as notice_sequence
                from (
                  select id, event_id, event_type, title, body, deep_link_path, read_at, created_at, club_id, recipient_membership_id
                  from member_notifications
                  where club_id = ?
                    and recipient_membership_id = ?
                    and (? is null or created_at < ? or (created_at = ? and id < ?))
                  order by created_at desc, id desc
                  limit ?
                ) inbox
                left join notification_manual_dispatches dispatch on dispatch.club_id = inbox.club_id
                  and dispatch.event_id = inbox.event_id and dispatch.event_type = inbox.event_type
                  and inbox.event_type in ('SESSION_RECORD_UPDATED', 'FEEDBACK_DOCUMENT_PUBLISHED')
                left join sessions meeting on meeting.id = dispatch.session_id and meeting.club_id = inbox.club_id
                  and meeting.state = 'PUBLISHED' and meeting.visibility in ('MEMBER', 'PUBLIC', 'MEMBER_ONLY')
                  and exists (
                    select 1 from session_participants p
                    join memberships m on m.id = p.membership_id and m.club_id = p.club_id and m.status = 'ACTIVE'
                    where p.session_id = meeting.id and p.club_id = meeting.club_id
                      and p.participation_status = 'ACTIVE' and p.attendance_status = 'ATTENDED'
                      and p.membership_id = inbox.recipient_membership_id
                  )
                left join lateral (
                  select snapshot_json, snapshot_sha256 from session_record_revisions r
                  where r.club_id = meeting.club_id and r.session_id = meeting.id and r.applied_at <= dispatch.created_at
                  order by version desc limit 1
                ) announced on true
                left join lateral (
                  select snapshot_json, snapshot_sha256 from session_record_revisions r
                  where r.club_id = meeting.club_id and r.session_id = meeting.id
                  order by version desc limit 1
                ) current_record on true
                order by inbox.created_at desc, inbox.id desc
                """.trimIndent(),
                { resultSet, _ -> resultSet.toMemberNotificationItem() },
                clubId.dbString(),
                membershipId.dbString(),
                createdBefore,
                createdBefore,
                createdBefore,
                cursor?.id,
                pageRequest.limit + 1,
            )
        return pageFromRows(rows, pageRequest.limit) { row ->
            memberNotificationCreatedAtDescCursor(row.createdAt, row.id.toString())
        }
    }

    override fun unreadCount(
        clubId: UUID,
        membershipId: UUID,
    ): Int =
        jdbcTemplate.queryForObject(
            """
            select count(*)
            from member_notifications
            where club_id = ?
              and recipient_membership_id = ?
              and read_at is null
            """.trimIndent(),
            Int::class.java,
            clubId.dbString(),
            membershipId.dbString(),
        ) ?: 0

    override fun markRead(
        clubId: UUID,
        membershipId: UUID,
        notificationId: UUID,
    ): Boolean =
        jdbcTemplate.update(
            """
            update member_notifications
            set read_at = coalesce(read_at, utc_timestamp(6))
            where club_id = ?
              and recipient_membership_id = ?
              and id = ?
            """.trimIndent(),
            clubId.dbString(),
            membershipId.dbString(),
            notificationId.dbString(),
        ) > 0

    override fun markAllRead(
        clubId: UUID,
        membershipId: UUID,
    ): Int =
        jdbcTemplate.update(
            """
            update member_notifications
            set read_at = utc_timestamp(6)
            where club_id = ?
              and recipient_membership_id = ?
              and read_at is null
            """.trimIndent(),
            clubId.dbString(),
            membershipId.dbString(),
        )

    private fun ResultSet.toMemberNotificationItem(): MemberNotificationItem =
        MemberNotificationItem(
            id = uuid("id"),
            eventId = uuid("event_id"),
            eventType = NotificationEventType.valueOf(getString("event_type")),
            title = getString("title"),
            body = getString("body"),
            deepLinkPath = getString("deep_link_path"),
            readAt = utcOffsetDateTimeOrNull("read_at"),
            contentChanged = getBoolean("content_changed"),
            sequence = getString("notice_sequence"),
            createdAt = utcOffsetDateTime("created_at"),
        )
}

private fun memberNotificationCreatedAtDescCursor(
    createdAt: OffsetDateTime,
    id: String,
): String? =
    CursorCodec.encode(
        mapOf(
            "createdAt" to createdAt.toString(),
            "id" to id,
        ),
    )

private fun <T> pageFromRows(
    rows: List<T>,
    limit: Int,
    cursorFor: (T) -> String?,
): CursorPage<T> {
    val visibleRows = rows.take(limit)
    return CursorPage(
        items = visibleRows,
        nextCursor = if (rows.size > limit) visibleRows.lastOrNull()?.let(cursorFor) else null,
    )
}

private data class MemberNotificationCreatedAtDescCursor(
    val createdAt: OffsetDateTime,
    val id: String,
) {
    companion object {
        fun from(cursor: Map<String, String>): MemberNotificationCreatedAtDescCursor? {
            val createdAt =
                cursor["createdAt"]?.let { runCatching { OffsetDateTime.parse(it) }.getOrNull() }
                    ?: return null
            val id = cursor["id"]?.takeIf { it.isNotBlank() } ?: return null
            return MemberNotificationCreatedAtDescCursor(createdAt, id)
        }
    }
}
