package com.readmates.club.adapter.out.persistence

import com.readmates.club.application.model.FirstHostAction
import com.readmates.club.application.model.FirstHostState
import com.readmates.club.application.model.PlatformAdminEmailDeliveryStatus
import com.readmates.club.application.port.out.FirstHostPort
import com.readmates.club.application.port.out.HostInvite
import com.readmates.club.application.port.out.HostSetup
import com.readmates.club.application.port.out.PlatformAdminExistingUser
import com.readmates.club.domain.ClubStatus
import com.readmates.shared.db.dbString
import com.readmates.shared.db.utcOffsetDateTime
import com.readmates.shared.db.uuid
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository
import java.util.UUID

@Repository
class JdbcFirstHostAdapter(
    private val db: JdbcTemplate,
) : FirstHostPort {
    override fun lockClub(id: UUID) {
        db.queryForList("select id from clubs where id = ? for update", id.dbString())
    }

    override fun load(id: UUID): HostSetup? =
        db
            .query(
                """
                select c.slug, c.name as club_name, c.status as club_status, c.updated_at as revision,
                  exists(select 1 from memberships where club_id=c.id and role='HOST' and status='ACTIVE') as has_host,
                  (exists(select 1 from memberships where club_id=c.id and role='HOST') or
                   exists(select 1 from invitations where club_id=c.id and role='HOST' and status='ACCEPTED')) as prior,
                  (select count(*) from invitations where club_id=c.id and role='HOST'
                   and status='PENDING' and expires_at >= utc_timestamp(6)) as live_count,
                  i.*, (i.status='PENDING' and i.expires_at >= utc_timestamp(6)) as live
                from clubs c left join invitations i on i.id = (
                  select id from invitations where club_id=c.id and role='HOST'
                  order by (status='PENDING' and expires_at >= utc_timestamp(6)) desc, created_at desc, id desc limit 1
                )
                where c.id=?
                """.trimIndent(),
                { row, _ ->
                    val invite =
                        row.getString("id")?.let {
                            HostInvite(
                                UUID.fromString(it),
                                row.getString("invited_email"),
                                row.getString("invited_name"),
                                row.getString("status"),
                                row.getBoolean("live"),
                                row.getString("invited_by_platform_admin_user_id") != null,
                                row.utcOffsetDateTime("expires_at"),
                                row.getString("host_delivery_status")?.let(PlatformAdminEmailDeliveryStatus::valueOf),
                                row.getString("updated_at"),
                            )
                        }
                    HostSetup(
                        id,
                        row.getString("slug"),
                        row.getString("club_name"),
                        ClubStatus.valueOf(row.getString("club_status")),
                        row.getString("revision"),
                        row.getBoolean("has_host"),
                        row.getBoolean("prior"),
                        row.getInt("live_count"),
                        invite,
                    )
                },
                id.dbString(),
            ).firstOrNull()

    override fun target(
        email: String,
        lock: Boolean,
    ): PlatformAdminExistingUser? {
        val suffix = if (lock) " for update" else ""
        return db
            .query(
                "select id, email, name from users where email = ?$suffix",
                { row, _ -> PlatformAdminExistingUser(row.uuid("id"), row.getString("email"), row.getString("name")) },
                email,
            ).firstOrNull()
    }

    override fun hasMembership(
        clubId: UUID,
        userId: UUID,
    ): Boolean =
        db
            .queryForList(
                "select id from memberships where club_id = ? and user_id = ? for update",
                clubId.dbString(),
                userId.dbString(),
            ).isNotEmpty()

    override fun rotateLink(
        id: UUID,
        hash: String,
    ): Boolean =
        db.update(
            """
            update invitations set token_hash = ?, host_delivery_status = null, updated_at = utc_timestamp(6)
            where id = ? and role = 'HOST' and status = 'PENDING' and expires_at >= utc_timestamp(6)
              and host_delivery_status = 'FAILED'
            """.trimIndent(),
            hash,
            id.dbString(),
        ) == 1

    override fun applied(eventId: UUID): Boolean =
        db.queryForList("select id from club_audit_events where id = ?", eventId.dbString()).isNotEmpty()

    override fun record(
        eventId: UUID,
        clubId: UUID,
        owner: UUID,
        reason: FirstHostState,
        action: FirstHostAction,
    ) {
        db.update(
            """
            insert into club_audit_events (id, club_id, actor_user_id, actor_platform_role, event_type, metadata_json)
            values (?, ?, ?, 'OWNER', ?, json_object('trigger', ?, 'after', ?))
            """.trimIndent(),
            eventId.dbString(),
            clubId.dbString(),
            owner.dbString(),
            "FIRST_HOST_$action",
            reason.name,
            if (action == FirstHostAction.ASSIGN) "ASSIGNED" else "INVITED",
        )
    }
}
