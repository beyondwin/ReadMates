package com.readmates.club.adapter.out.persistence

import com.readmates.club.application.model.DirectoryEntry
import com.readmates.club.application.port.out.ClubReader
import com.readmates.club.application.port.out.ClubSnapshot
import com.readmates.club.application.port.out.ClubStewardshipPort
import com.readmates.club.domain.ClubStatus
import com.readmates.shared.db.dbString
import com.readmates.shared.db.uuid
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository
import java.sql.ResultSet
import java.util.UUID

@Repository
class JdbcClubStewardshipAdapter(
    private val db: JdbcTemplate,
) : ClubStewardshipPort {
    override fun directory(): List<DirectoryEntry> =
        db.query(
            """
            select slug, name, tagline from clubs
            where status='ACTIVE' and public_visibility='PUBLIC' and directory_consent
            order by name, slug
            """.trimIndent(),
            { rs, _ -> rs.entry() },
        )

    override fun snapshot(
        id: UUID,
        lock: Boolean,
    ): ClubSnapshot? =
        db
            .query(
                """
                select slug, name, tagline, status, public_visibility, directory_consent, updated_at, stewardship_version
                from clubs where id = ?
                """.trimIndent() + locking(lock),
                { rs, _ ->
                    ClubSnapshot(
                        rs.entry(),
                        ClubStatus.valueOf(rs.getString("status")),
                        rs.getString("public_visibility") == "PUBLIC",
                        rs.getBoolean("directory_consent"),
                        rs.getString("updated_at") + "/" + rs.getLong("stewardship_version"),
                    )
                },
                id.dbString(),
            ).singleOrNull()

    override fun reader(
        id: UUID,
        name: String,
        lock: Boolean,
    ): ClubReader? =
        db
            .query(
                """
                select m.id, m.user_id, coalesce(m.short_name,u.name) as display_name, m.role, m.updated_at
                from memberships m join users u on u.id=m.user_id
                where m.club_id=? and m.status='ACTIVE' and coalesce(m.short_name,u.name)=?
                """.trimIndent() + locking(lock),
                { rs, _ ->
                    ClubReader(
                        rs.uuid("id"),
                        rs.uuid("user_id"),
                        rs.getString("display_name"),
                        rs.getString("role"),
                        rs.getString("updated_at"),
                    )
                },
                id.dbString(),
                name,
            ).singleOrNull()
            ?.takeIf { it.name == name }

    override fun consent(
        id: UUID,
        listed: Boolean,
    ) {
        db.update("update clubs set directory_consent=? where id=?", listed, id.dbString())
        advance(id)
    }

    override fun transfer(
        id: UUID,
        from: UUID,
        to: UUID,
    ) {
        val changed =
            db.update(
                """
                update memberships set role=case when id=? then 'HOST' else 'MEMBER' end
                where club_id=? and status='ACTIVE' and ((id=? and role='HOST') or (id=? and role='MEMBER'))
                """.trimIndent(),
                to.dbString(),
                id.dbString(),
                from.dbString(),
                to.dbString(),
            )
        check(changed == 2)
        advance(id)
    }

    override fun advance(id: UUID) {
        db.update("update clubs set stewardship_version=stewardship_version+1 where id=?", id.dbString())
    }

    private fun ResultSet.entry() = DirectoryEntry(getString("slug"), getString("name"), getString("tagline"))

    private fun locking(lock: Boolean) = if (lock) " for update" else ""
}
