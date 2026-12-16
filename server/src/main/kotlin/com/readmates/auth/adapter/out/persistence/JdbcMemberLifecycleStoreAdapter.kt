package com.readmates.auth.adapter.out.persistence

import com.readmates.auth.application.port.out.HostMemberListRow
import com.readmates.auth.application.port.out.LifecycleMembershipRow
import com.readmates.auth.application.port.out.MemberLifecycleStorePort
import com.readmates.auth.domain.IllegalMemberStateTransitionException
import com.readmates.auth.domain.MemberLifecycleStatus
import com.readmates.auth.domain.MembershipRole
import com.readmates.auth.domain.MembershipStatus
import com.readmates.session.application.port.out.RefreshMeetingRoundPort
import com.readmates.session.domain.SessionParticipationStatus
import com.readmates.shared.db.dbString
import com.readmates.shared.db.utcOffsetDateTime
import com.readmates.shared.db.utcOffsetDateTimeOrNull
import com.readmates.shared.db.uuid
import com.readmates.shared.paging.CursorCodec
import com.readmates.shared.paging.CursorPage
import com.readmates.shared.paging.PageRequest
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository
import java.sql.ResultSet
import java.util.UUID

@Repository
class JdbcMemberLifecycleStoreAdapter(
    private val jdbcTemplate: JdbcTemplate,
    private val rounds: RefreshMeetingRoundPort,
) : MemberLifecycleStorePort {
    override fun lockClubForUpdate(clubId: UUID) {
        jdbcTemplate.queryForObject(
            "select id from clubs where id = ? for update",
            String::class.java,
            clubId.dbString(),
        )
    }

    override fun listMembers(
        clubId: UUID,
        pageRequest: PageRequest,
    ): CursorPage<HostMemberListRow> {
        val cursor = HostMemberCursor.from(pageRequest.cursor)
        val rows =
            jdbcTemplate.query(
                """
                select
                  membership_id,
                  user_id,
                  email,
                  account_name,
                  display_name,
                  profile_image_url,
                  avatar_key,
                  role,
                  status,
                  joined_at,
                  created_at,
                  current_session_id,
                  participation_status
                from (
                  select
                    memberships.id as membership_id,
                    users.id as user_id,
                    users.email,
                    users.name as account_name,
                    coalesce(memberships.short_name, users.name) as display_name,
                    users.profile_image_url,
                    memberships.avatar_key,
                    memberships.role,
                    memberships.status,
                    memberships.joined_at,
                    memberships.created_at,
                    current_session.id as current_session_id,
                    session_participants.participation_status,
                    case memberships.role when 'HOST' then 0 else 1 end as role_rank,
                    case memberships.status
                      when 'ACTIVE' then 0
                      when 'VIEWER' then 1
                      when 'SUSPENDED' then 2
                      when 'LEFT' then 3
                      when 'INACTIVE' then 4
                      else 5
                    end as status_rank
                  from memberships
                  join users on users.id = memberships.user_id
                  left join sessions current_session on current_session.club_id = memberships.club_id
                    and current_session.state = 'OPEN'
                    and current_session.id = (
                      select sessions.id
                      from sessions
                      where sessions.club_id = memberships.club_id
                        and sessions.state = 'OPEN'
                      order by sessions.number desc
                      limit 1
                    )
                  left join session_participants on session_participants.session_id = current_session.id
                    and session_participants.club_id = memberships.club_id
                    and session_participants.membership_id = memberships.id
                  where memberships.club_id = ?
                ) ordered_members
                where (
                  ? is null
                  or role_rank > ?
                  or (role_rank = ? and status_rank > ?)
                  or (role_rank = ? and status_rank = ? and display_name > ?)
                  or (role_rank = ? and status_rank = ? and display_name = ? and email > ?)
                  or (role_rank = ? and status_rank = ? and display_name = ? and email = ? and membership_id > ?)
                )
                order by
                  role_rank,
                  status_rank,
                  display_name,
                  email,
                  membership_id
                limit ?
                """.trimIndent(),
                { resultSet, _ -> resultSet.toHostMemberListRow() },
                clubId.dbString(),
                cursor?.roleRank,
                cursor?.roleRank,
                cursor?.roleRank,
                cursor?.statusRank,
                cursor?.roleRank,
                cursor?.statusRank,
                cursor?.displayName,
                cursor?.roleRank,
                cursor?.statusRank,
                cursor?.displayName,
                cursor?.email,
                cursor?.roleRank,
                cursor?.statusRank,
                cursor?.displayName,
                cursor?.email,
                cursor?.id,
                pageRequest.limit + 1,
            )
        return pageFromRows(rows, pageRequest.limit, ::hostMemberCursor)
    }

    override fun suspendActiveMember(
        clubId: UUID,
        membershipId: UUID,
    ): Boolean {
        validateTransition(clubId, membershipId, MemberLifecycleStatus.SUSPENDED)
        val changed =
            jdbcTemplate.update(
                """
                update memberships
                set status = 'SUSPENDED',
                    updated_at = utc_timestamp(6)
                where id = ?
                  and club_id = ?
                  and role = 'MEMBER'
                  and status = 'ACTIVE'
                """.trimIndent(),
                membershipId.dbString(),
                clubId.dbString(),
            ) == 1
        if (changed) {
            clearFeedbackLinks(clubId, membershipId)
            rounds.refresh(clubId)
        }
        return changed
    }

    override fun restoreSuspendedMember(
        clubId: UUID,
        membershipId: UUID,
    ): Boolean {
        validateTransition(clubId, membershipId, MemberLifecycleStatus.ACTIVE)
        val changed =
            jdbcTemplate.update(
                """
                update memberships
                set status = 'ACTIVE',
                    joined_at = coalesce(joined_at, utc_timestamp(6)),
                    updated_at = utc_timestamp(6)
                where id = ?
                  and club_id = ?
                  and role = 'MEMBER'
                  and status = 'SUSPENDED'
                """.trimIndent(),
                membershipId.dbString(),
                clubId.dbString(),
            ) == 1
        if (changed) rounds.refresh(clubId)
        return changed
    }

    override fun markMemberLeftByHost(
        clubId: UUID,
        membershipId: UUID,
    ): Boolean {
        validateTransition(clubId, membershipId, MemberLifecycleStatus.LEFT)
        return jdbcTemplate
            .update(
                """
                update memberships
                set status = 'LEFT',
                    updated_at = utc_timestamp(6)
                where id = ?
                  and club_id = ?
                  and role = 'MEMBER'
                  and status in ('INVITED', 'VIEWER', 'ACTIVE', 'SUSPENDED')
                """.trimIndent(),
                membershipId.dbString(),
                clubId.dbString(),
            ).also { if (it == 1) clearPrivateWriting(clubId, membershipId) } == 1
    }

    override fun markMembershipLeft(
        clubId: UUID,
        membershipId: UUID,
    ): Boolean =
        jdbcTemplate
            .update(
                """
                update memberships
                set status = 'LEFT',
                    updated_at = utc_timestamp(6)
                where id = ?
                  and club_id = ?
                  and status in ('ACTIVE', 'SUSPENDED')
                """.trimIndent(),
                membershipId.dbString(),
                clubId.dbString(),
            ).also { if (it == 1) clearPrivateWriting(clubId, membershipId) } == 1

    private fun clearFeedbackLinks(
        clubId: UUID,
        membershipId: UUID,
    ) {
        jdbcTemplate.update(
            "delete from feedback_links where club_id = ? and membership_id = ?",
            clubId.dbString(),
            membershipId.dbString(),
        )
    }

    private fun clearPrivateWriting(
        clubId: UUID,
        membershipId: UUID,
    ) {
        jdbcTemplate.update(
            """
            update session_participants p join sessions s on s.id = p.session_id and s.club_id = p.club_id
            set p.question_draft_version = p.question_draft_version + 1, p.updated_at = p.updated_at
            where p.club_id = ? and p.membership_id = ? and s.state = 'OPEN'
            """.trimIndent(),
            clubId.dbString(),
            membershipId.dbString(),
        )
        clearFeedbackLinks(clubId, membershipId)
        jdbcTemplate.update(
            "delete from preparation_drafts where club_id = ? and membership_id = ?",
            clubId.dbString(),
            membershipId.dbString(),
        )
        jdbcTemplate.update(
            "delete from reading_passages where club_id=? and membership_id=?",
            clubId.dbString(),
            membershipId.dbString(),
        )
        rounds.refresh(clubId)
    }

    override fun findCurrentOpenSessionId(clubId: UUID): UUID? =
        jdbcTemplate
            .query(
                """
                select id
                from sessions
                where club_id = ?
                  and state = 'OPEN'
                order by number desc
                limit 1
                """.trimIndent(),
                { resultSet, _ -> resultSet.uuid("id") },
                clubId.dbString(),
            ).firstOrNull()

    override fun addToCurrentSession(
        clubId: UUID,
        sessionId: UUID,
        membershipId: UUID,
    ) {
        jdbcTemplate.update(
            """
            insert into session_participants (
              id,
              club_id,
              session_id,
              membership_id,
              rsvp_status,
              attendance_status,
              participation_status
            )
            values (?, ?, ?, ?, 'NO_RESPONSE', 'UNKNOWN', 'ACTIVE')
            on duplicate key update
              participation_status = 'ACTIVE',
              updated_at = utc_timestamp(6)
            """.trimIndent(),
            UUID.randomUUID().dbString(),
            clubId.dbString(),
            sessionId.dbString(),
            membershipId.dbString(),
        )
        rounds.refresh(clubId)
    }

    override fun markRemovedFromCurrentSession(
        clubId: UUID,
        sessionId: UUID,
        membershipId: UUID,
    ) {
        jdbcTemplate.update(
            """
            insert into session_participants (
              id,
              club_id,
              session_id,
              membership_id,
              rsvp_status,
              attendance_status,
              participation_status
            )
            values (?, ?, ?, ?, 'NO_RESPONSE', 'UNKNOWN', 'REMOVED')
            on duplicate key update
              participation_status = 'REMOVED',
              question_draft_version = question_draft_version + 1,
              updated_at = utc_timestamp(6)
            """.trimIndent(),
            UUID.randomUUID().dbString(),
            clubId.dbString(),
            sessionId.dbString(),
            membershipId.dbString(),
        )
        jdbcTemplate.update(
            "delete from preparation_drafts where club_id = ? and session_id = ? and membership_id = ?",
            clubId.dbString(),
            sessionId.dbString(),
            membershipId.dbString(),
        )
        rounds.refresh(clubId)
    }

    override fun findMembershipInClubForUpdate(
        clubId: UUID,
        membershipId: UUID,
    ): LifecycleMembershipRow? =
        jdbcTemplate
            .query(
                """
                select
                  memberships.id as membership_id,
                  users.id as user_id,
                  memberships.club_id,
                  users.email,
                  users.name as account_name,
                  coalesce(memberships.short_name, users.name) as display_name,
                  users.profile_image_url,
                  memberships.avatar_key,
                  memberships.role,
                  memberships.status
                from memberships
                join users on users.id = memberships.user_id
                where memberships.id = ?
                  and memberships.club_id = ?
                for update
                """.trimIndent(),
                { resultSet, _ -> resultSet.toLifecycleMembershipRow() },
                membershipId.dbString(),
                clubId.dbString(),
            ).firstOrNull()

    override fun lockActiveHostRows(clubId: UUID) {
        jdbcTemplate.query(
            """
            select id
            from memberships
            where club_id = ?
              and role = 'HOST'
              and status = 'ACTIVE'
            order by id
            for update
            """.trimIndent(),
            { _, _ -> Unit },
            clubId.dbString(),
        )
    }

    override fun activeHostCount(clubId: UUID): Int =
        jdbcTemplate.queryForObject(
            """
            select count(*)
            from memberships
            where club_id = ?
              and role = 'HOST'
              and status = 'ACTIVE'
            """.trimIndent(),
            Int::class.java,
            clubId.dbString(),
        ) ?: 0

    override fun findHostMemberListItem(
        clubId: UUID,
        membershipId: UUID,
    ): HostMemberListRow? =
        jdbcTemplate
            .query(
                """
                select
                  memberships.id as membership_id,
                  users.id as user_id,
                  users.email,
                  users.name as account_name,
                  coalesce(memberships.short_name, users.name) as display_name,
                  users.profile_image_url,
                  memberships.avatar_key,
                  memberships.role,
                  memberships.status,
                  memberships.joined_at,
                  memberships.created_at,
                  current_session.id as current_session_id,
                  session_participants.participation_status
                from memberships
                join users on users.id = memberships.user_id
                left join sessions current_session on current_session.club_id = memberships.club_id
                  and current_session.state = 'OPEN'
                  and current_session.id = (
                    select sessions.id
                    from sessions
                    where sessions.club_id = memberships.club_id
                      and sessions.state = 'OPEN'
                    order by sessions.number desc
                    limit 1
                  )
                left join session_participants on session_participants.session_id = current_session.id
                  and session_participants.club_id = memberships.club_id
                  and session_participants.membership_id = memberships.id
                where memberships.id = ?
                  and memberships.club_id = ?
                """.trimIndent(),
                { resultSet, _ -> resultSet.toHostMemberListRow() },
                membershipId.dbString(),
                clubId.dbString(),
            ).firstOrNull()

    private fun validateTransition(
        clubId: UUID,
        membershipId: UUID,
        next: MemberLifecycleStatus,
    ) {
        val currentStatusValue =
            jdbcTemplate.queryForObject(
                """
                select status
                from memberships
                where id = ?
                  and club_id = ?
                """.trimIndent(),
                String::class.java,
                membershipId.dbString(),
                clubId.dbString(),
            ) ?: return
        val current = MemberLifecycleStatus.fromStorage(currentStatusValue)
        if (!current.allowsTransitionTo(next)) {
            throw IllegalMemberStateTransitionException(current, next)
        }
    }

    private fun ResultSet.toLifecycleMembershipRow(): LifecycleMembershipRow =
        LifecycleMembershipRow(
            membershipId = uuid("membership_id"),
            userId = uuid("user_id"),
            clubId = uuid("club_id"),
            email = getString("email"),
            displayName = getString("display_name"),
            accountName = getString("account_name"),
            profileImageUrl = getString("profile_image_url"),
            avatarKey = getString("avatar_key"),
            role = MembershipRole.valueOf(getString("role")),
            status = MembershipStatus.valueOf(getString("status")),
        )

    private fun ResultSet.toHostMemberListRow(): HostMemberListRow {
        val currentSessionId = getString("current_session_id")?.let { uuid("current_session_id") }
        val participationStatus =
            getString("participation_status")
                ?.let { SessionParticipationStatus.valueOf(it) }
        return HostMemberListRow(
            membershipId = uuid("membership_id"),
            userId = uuid("user_id"),
            email = getString("email"),
            displayName = getString("display_name"),
            accountName = getString("account_name"),
            profileImageUrl = getString("profile_image_url"),
            avatarKey = getString("avatar_key"),
            role = MembershipRole.valueOf(getString("role")),
            status = MembershipStatus.valueOf(getString("status")),
            joinedAt = utcOffsetDateTimeOrNull("joined_at"),
            createdAt = utcOffsetDateTime("created_at"),
            currentSessionId = currentSessionId,
            participationStatus = participationStatus,
        )
    }
}

private fun hostMemberCursor(row: HostMemberListRow): String? =
    CursorCodec.encode(
        mapOf(
            "roleRank" to hostMemberRoleRank(row.role).toString(),
            "statusRank" to hostMemberStatusRank(row.status).toString(),
            "displayName" to row.displayName,
            "email" to row.email,
            "id" to row.membershipId.toString(),
        ),
    )

private fun hostMemberRoleRank(role: MembershipRole): Int =
    when (role) {
        MembershipRole.HOST -> 0
        else -> 1
    }

private fun hostMemberStatusRank(status: MembershipStatus): Int =
    when (status) {
        MembershipStatus.ACTIVE -> 0
        MembershipStatus.VIEWER -> 1
        MembershipStatus.SUSPENDED -> 2
        MembershipStatus.LEFT -> 3
        MembershipStatus.INACTIVE -> 4
        else -> 5
    }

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

private data class HostMemberCursor(
    val roleRank: Int,
    val statusRank: Int,
    val displayName: String,
    val email: String,
    val id: String,
) {
    companion object {
        fun from(cursor: Map<String, String>): HostMemberCursor? {
            val roleRank = cursor["roleRank"]?.toIntOrNull() ?: return null
            val statusRank = cursor["statusRank"]?.toIntOrNull() ?: return null
            val displayName = cursor["displayName"] ?: return null
            val email = cursor["email"] ?: return null
            val id = cursor["id"]?.takeIf { it.isNotBlank() } ?: return null
            return HostMemberCursor(roleRank, statusRank, displayName, email, id)
        }
    }
}
