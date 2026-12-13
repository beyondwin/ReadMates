package com.readmates.auth.adapter.out.persistence

import com.readmates.auth.application.model.DevSeedLoginIdentity
import com.readmates.auth.application.model.JoinedClubSummary
import com.readmates.auth.application.port.out.DevSeedMemberLookupPort
import com.readmates.auth.application.port.out.GoogleAccountStorePort
import com.readmates.auth.application.port.out.MemberAccountDuplicateException
import com.readmates.auth.application.port.out.MemberIdentityLookupPort
import com.readmates.auth.application.port.out.MembershipDuplicateException
import com.readmates.auth.application.port.out.PlatformAdminLookupPort
import com.readmates.auth.domain.BookClubAvatarKey
import com.readmates.auth.domain.MembershipRole
import com.readmates.auth.domain.MembershipStatus
import com.readmates.club.domain.PlatformAdminRole
import com.readmates.shared.db.dbString
import com.readmates.shared.db.uuid
import com.readmates.shared.security.CurrentMember
import com.readmates.shared.security.CurrentPlatformAdmin
import com.readmates.shared.security.CurrentUser
import org.springframework.dao.DuplicateKeyException
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository
import java.util.Locale
import java.util.UUID

@Repository
class JdbcMemberAccountAdapter(
    private val jdbcTemplate: JdbcTemplate,
) : MemberIdentityLookupPort,
    GoogleAccountStorePort,
    PlatformAdminLookupPort,
    DevSeedMemberLookupPort {
    override fun findActiveMemberByEmail(email: String): CurrentMember? = queryActiveMemberByEmail(email)

    override fun findDevSeedActiveMemberByEmail(email: String): CurrentMember? {
        val normalizedEmail = email.trim().lowercase(Locale.ROOT)
        if (normalizedEmail !in DEV_SEED_EMAILS) {
            return null
        }
        return queryActiveMemberByEmail(normalizedEmail)
    }

    override fun findDevSeedLoginIdentityByEmail(email: String): DevSeedLoginIdentity? {
        val normalizedEmail = email.trim().lowercase(Locale.ROOT)
        if (normalizedEmail !in DEV_SEED_EMAILS) {
            return null
        }

        val member = queryActiveMemberByEmail(normalizedEmail)
        return member
            ?.let {
                DevSeedLoginIdentity(
                    userId = it.userId,
                    email = it.email,
                    member = it,
                    platformAdmin = findPlatformAdmin(it.userId),
                )
            }
            ?: findDevSeedPlatformAdminIdentity(normalizedEmail)
    }

    private fun findDevSeedPlatformAdminIdentity(normalizedEmail: String): DevSeedLoginIdentity? {
        val user = queryUserByEmail(normalizedEmail)
        val platformAdmin = user?.let { findPlatformAdmin(it.userId) }
        return if (user != null && platformAdmin != null) {
            DevSeedLoginIdentity(
                userId = user.userId,
                email = user.email,
                member = null,
                platformAdmin = platformAdmin,
            )
        } else {
            null
        }
    }

    companion object {
        private const val VIEWER_ALIAS_SUFFIX_LENGTH = 8

        @JvmField
        internal val DEV_SEED_EMAILS: Set<String> =
            setOf(
                "host@example.com",
                "member1@example.com",
                "member2@example.com",
                "member3@example.com",
                "member4@example.com",
                "member5@example.com",
                "admin-owner@example.com",
                "admin-operator@example.com",
                "admin-support@example.com",
            )
    }

    override fun findActiveMemberByUserId(userId: String): CurrentMember? {
        val normalizedUserId = userId.trim().takeIf { it.isNotEmpty() } ?: return null
        return jdbcTemplate
            .query(
                """
                select
                  users.id as user_id,
                  memberships.id as membership_id,
                  clubs.id as club_id,
                  clubs.slug as club_slug,
                  clubs.name as club_name,
                  users.email,
                  users.name as account_name,
                  coalesce(memberships.short_name, users.name) as display_name,
                  memberships.role,
                  memberships.status as membership_status,
                  memberships.avatar_key
                from users
                join memberships on memberships.user_id = users.id
                join clubs on clubs.id = memberships.club_id and clubs.status in ('ACTIVE','SETUP_REQUIRED')
                where users.id = ?
                  and memberships.status in ('ACTIVE', 'SUSPENDED', 'VIEWER')
                order by memberships.joined_at is null, memberships.joined_at desc, memberships.created_at desc
                limit 1
                """.trimIndent(),
                { resultSet, _ -> resultSet.toCurrentMember() },
                UUID.fromString(normalizedUserId).dbString(),
            ).firstOrNull()
    }

    override fun findMemberByUserIdAndClubId(
        userId: UUID,
        clubId: UUID,
    ): CurrentMember? =
        jdbcTemplate
            .query(
                """
                select
                  users.id as user_id,
                  memberships.id as membership_id,
                  clubs.id as club_id,
                  clubs.slug as club_slug,
                  clubs.name as club_name,
                  users.email,
                  users.name as account_name,
                  coalesce(memberships.short_name, users.name) as display_name,
                  memberships.role,
                  memberships.status as membership_status,
                  memberships.avatar_key
                from users
                join memberships on memberships.user_id = users.id
                join clubs on clubs.id = memberships.club_id and clubs.status in ('ACTIVE','SETUP_REQUIRED')
                where users.id = ?
                  and clubs.id = ?
                  and memberships.status in ('ACTIVE', 'SUSPENDED', 'VIEWER')
                limit 1
                """.trimIndent(),
                { resultSet, _ -> resultSet.toCurrentMember() },
                userId.dbString(),
                clubId.dbString(),
            ).firstOrNull()

    override fun findMemberByEmailAndClubId(
        email: String,
        clubId: UUID,
    ): CurrentMember? {
        val normalizedEmail = email.trim().lowercase(Locale.ROOT).takeIf { it.isNotEmpty() } ?: return null
        return jdbcTemplate
            .query(
                """
                select
                  users.id as user_id,
                  memberships.id as membership_id,
                  clubs.id as club_id,
                  clubs.slug as club_slug,
                  clubs.name as club_name,
                  users.email,
                  users.name as account_name,
                  coalesce(memberships.short_name, users.name) as display_name,
                  memberships.role,
                  memberships.status as membership_status,
                  memberships.avatar_key
                from users
                join memberships on memberships.user_id = users.id
                join clubs on clubs.id = memberships.club_id and clubs.status in ('ACTIVE','SETUP_REQUIRED')
                where lower(users.email) = ?
                  and clubs.id = ?
                  and memberships.status in ('ACTIVE', 'SUSPENDED', 'VIEWER')
                limit 1
                """.trimIndent(),
                { resultSet, _ -> resultSet.toCurrentMember() },
                normalizedEmail,
                clubId.dbString(),
            ).firstOrNull()
    }

    override fun listJoinedClubs(userId: UUID): List<JoinedClubSummary> =
        jdbcTemplate.query(
            """
            select
              clubs.id as club_id,
              clubs.slug as club_slug,
              clubs.name as club_name,
              memberships.id as membership_id,
              memberships.role,
              memberships.status,
              primary_domains.hostname as primary_host
            from memberships
            join clubs on clubs.id = memberships.club_id and clubs.status in ('ACTIVE','SETUP_REQUIRED')
            left join (
              select club_id, min(hostname) as hostname
              from club_domains
              where status = 'ACTIVE'
                and is_primary = true
              group by club_id
            ) primary_domains on primary_domains.club_id = clubs.id
            where memberships.user_id = ?
              and memberships.status in ('ACTIVE', 'SUSPENDED', 'VIEWER')
            order by memberships.joined_at is null, memberships.joined_at desc, memberships.created_at desc
            """.trimIndent(),
            { resultSet, _ ->
                JoinedClubSummary(
                    clubId = resultSet.uuid("club_id"),
                    clubSlug = resultSet.getString("club_slug"),
                    clubName = resultSet.getString("club_name"),
                    membershipId = resultSet.uuid("membership_id"),
                    role = MembershipRole.valueOf(resultSet.getString("role")),
                    status = MembershipStatus.valueOf(resultSet.getString("status")),
                    primaryHost = resultSet.getString("primary_host"),
                )
            },
            userId.dbString(),
        )

    override fun findPlatformAdmin(userId: UUID): CurrentPlatformAdmin? =
        jdbcTemplate
            .query(
                """
                select platform_admins.user_id, users.email, platform_admins.role
                from platform_admins
                join users on users.id = platform_admins.user_id
                where platform_admins.user_id = ?
                  and platform_admins.status = 'ACTIVE'
                limit 1
                """.trimIndent(),
                { resultSet, _ ->
                    CurrentPlatformAdmin(
                        userId = resultSet.uuid("user_id"),
                        email = resultSet.getString("email").lowercase(Locale.ROOT),
                        role = PlatformAdminRole.valueOf(resultSet.getString("role")),
                    )
                },
                userId.dbString(),
            ).firstOrNull()

    override fun findMemberByGoogleSubject(googleSubjectId: String): CurrentMember? {
        val normalizedSubject = googleSubjectId.trim().takeIf { it.isNotEmpty() } ?: return null
        return jdbcTemplate
            .query(
                """
                select
                  users.id as user_id,
                  memberships.id as membership_id,
                  clubs.id as club_id,
                  clubs.slug as club_slug,
                  clubs.name as club_name,
                  users.email,
                  users.name as account_name,
                  coalesce(memberships.short_name, users.name) as display_name,
                  memberships.role,
                  memberships.status as membership_status,
                  memberships.avatar_key
                from users
                join memberships on memberships.user_id = users.id
                join clubs on clubs.id = memberships.club_id and clubs.status in ('ACTIVE','SETUP_REQUIRED')
                where users.google_subject_id = ?
                  and memberships.status in ('ACTIVE', 'SUSPENDED', 'VIEWER')
                order by memberships.joined_at is null, memberships.joined_at desc, memberships.created_at desc
                limit 1
                """.trimIndent(),
                { resultSet, _ -> resultSet.toCurrentMember() },
                normalizedSubject,
            ).firstOrNull()
    }

    override fun findUserIdByGoogleSubject(googleSubjectId: String): UUID? {
        val normalizedSubject = googleSubjectId.trim().takeIf { it.isNotEmpty() } ?: return null
        return jdbcTemplate
            .query(
                "select id from users where google_subject_id = ? limit 1",
                { resultSet, _ -> resultSet.uuid("id") },
                normalizedSubject,
            ).firstOrNull()
    }

    override fun findAnyUserIdByEmail(email: String): UUID? {
        val normalizedEmail = email.trim().lowercase(Locale.ROOT).takeIf { it.isNotEmpty() } ?: return null
        return jdbcTemplate
            .query(
                """
                select id
                from users
                where lower(email) = ?
                limit 1
                """.trimIndent(),
                { resultSet, _ -> resultSet.uuid("id") },
                normalizedEmail,
            ).firstOrNull()
    }

    override fun findUserById(userId: UUID): CurrentUser? =
        jdbcTemplate
            .query(
                """
                select id, email
                from users
                where id = ?
                limit 1
                """.trimIndent(),
                { resultSet, _ ->
                    CurrentUser(
                        userId = resultSet.uuid("id"),
                        email = resultSet.getString("email").lowercase(Locale.ROOT),
                    )
                },
                userId.dbString(),
            ).firstOrNull()

    override fun findMembershipStatusByUserId(userId: UUID): MembershipStatus? =
        jdbcTemplate
            .query(
                """
                select memberships.status
                from memberships
                where memberships.user_id = ?
                order by memberships.joined_at is null, memberships.joined_at desc, memberships.created_at desc
                limit 1
                """.trimIndent(),
                { resultSet, _ -> MembershipStatus.valueOf(resultSet.getString("status")) },
                userId.dbString(),
            ).firstOrNull()

    override fun findMembershipStatusByUserIdAndClubId(
        userId: UUID,
        clubId: UUID,
    ): MembershipStatus? =
        jdbcTemplate
            .query(
                "select status from memberships where user_id = ? and club_id = ? limit 1",
                { resultSet, _ -> MembershipStatus.valueOf(resultSet.getString("status")) },
                userId.dbString(),
                clubId.dbString(),
            ).firstOrNull()

    override fun connectGoogleSubject(
        userId: UUID,
        googleSubjectId: String,
        profileImageUrl: String?,
    ): Boolean {
        val normalizedSubject = googleSubjectId.trim().takeIf { it.isNotEmpty() } ?: return false
        val normalizedProfileImageUrl = profileImageUrl?.trim()?.takeIf { it.isNotEmpty() }
        return try {
            jdbcTemplate.update(
                """
                update users
                set google_subject_id = ?,
                    profile_image_url = ?,
                    auth_provider = 'GOOGLE',
                    updated_at = utc_timestamp(6)
                where id = ?
                  and (
                    google_subject_id is null
                    or google_subject_id = ?
                    or google_subject_id like 'readmates-dev-google-%'
                  )
                """.trimIndent(),
                normalizedSubject,
                normalizedProfileImageUrl,
                userId.dbString(),
                normalizedSubject,
            ) == 1
        } catch (_: DuplicateKeyException) {
            false
        }
    }

    override fun createGoogleUser(
        googleSubjectId: String,
        email: String,
        displayName: String?,
        profileImageUrl: String?,
    ): UUID {
        val normalizedSubject =
            googleSubjectId.trim().takeIf { it.isNotEmpty() }
                ?: throw IllegalArgumentException("Google subject is required")
        val normalizedEmail =
            email.trim().lowercase(Locale.ROOT).takeIf { it.isNotEmpty() }
                ?: throw IllegalArgumentException("Google email is required")
        val normalizedName =
            displayName
                ?.trim()
                ?.takeIf { it.isNotEmpty() }
                ?: normalizedEmail.substringBefore("@").takeIf { it.isNotEmpty() }
                ?: "Google User"
        val normalizedProfileImageUrl = profileImageUrl?.trim()?.takeIf { it.isNotEmpty() }
        val userId = UUID.randomUUID()

        try {
            jdbcTemplate.update(
                """
                insert into users (id, google_subject_id, email, name, short_name, profile_image_url, auth_provider)
                values (?, ?, ?, ?, ?, ?, 'GOOGLE')
                """.trimIndent(),
                userId.dbString(),
                normalizedSubject,
                normalizedEmail,
                normalizedName,
                defaultDisplayNameFor(normalizedName),
                normalizedProfileImageUrl,
            )
        } catch (exception: DuplicateKeyException) {
            throw MemberAccountDuplicateException(exception)
        }

        return userId
    }

    override fun findActivePublicClubIdBySlug(clubSlug: String): UUID? =
        jdbcTemplate
            .query(
                "select id from clubs where slug = ? and status = 'ACTIVE' and public_visibility = 'PUBLIC' limit 1",
                { resultSet, _ -> resultSet.uuid("id") },
                clubSlug,
            ).firstOrNull()

    override fun createViewerMembershipForExistingUser(
        userId: UUID,
        clubSlug: String,
        avatarKey: BookClubAvatarKey,
    ): CurrentMember? {
        val user = findUserById(userId)
        val clubId = findActivePublicClubIdBySlug(clubSlug)
        if (user == null || clubId == null) return null

        val displayName = neutralViewerDisplayName()
        val inserted =
            try {
                insertViewerMembership(userId, clubSlug, displayName, avatarKey)
            } catch (exception: DuplicateKeyException) {
                if (findMembershipStatusByUserIdAndClubId(userId, clubId) != null) {
                    throw MembershipDuplicateException(exception)
                }
                val collisionSafeName = neutralViewerDisplayName()
                try {
                    insertViewerMembership(userId, clubSlug, collisionSafeName, avatarKey)
                } catch (retryException: DuplicateKeyException) {
                    throw MembershipDuplicateException(retryException)
                }
            }
        return if (inserted == 1) findMemberByUserIdAndClubId(userId, clubId) else null
    }

    private fun insertViewerMembership(
        userId: UUID,
        clubSlug: String,
        displayName: String,
        avatarKey: BookClubAvatarKey,
    ): Int =
        jdbcTemplate.update(
            """
            insert into memberships (id, club_id, user_id, role, status, joined_at, short_name, avatar_key)
            select uuid(), clubs.id, ?, 'MEMBER', 'VIEWER', null, ?, ?
            from clubs
            where clubs.slug = ?
              and clubs.status = 'ACTIVE'
              and clubs.public_visibility = 'PUBLIC'
            """.trimIndent(),
            userId.dbString(),
            displayName,
            avatarKey.wireValue,
            clubSlug,
        )

    private fun neutralViewerDisplayName(): String {
        val suffix = UUID.randomUUID().toString().take(VIEWER_ALIAS_SUFFIX_LENGTH)
        return "둘러보기-$suffix"
    }

    override fun findMemberByUserIdIncludingViewer(userId: UUID): CurrentMember? =
        jdbcTemplate
            .query(
                """
                select
                  users.id as user_id,
                  memberships.id as membership_id,
                  clubs.id as club_id,
                  clubs.slug as club_slug,
                  clubs.name as club_name,
                  users.email,
                  users.name as account_name,
                  coalesce(memberships.short_name, users.name) as display_name,
                  memberships.role,
                  memberships.status as membership_status,
                  memberships.avatar_key
                from users
                join memberships on memberships.user_id = users.id
                join clubs on clubs.id = memberships.club_id and clubs.status in ('ACTIVE','SETUP_REQUIRED')
                where users.id = ?
                  and memberships.status in ('ACTIVE', 'SUSPENDED', 'VIEWER')
                order by memberships.joined_at is null, memberships.joined_at desc, memberships.created_at desc
                limit 1
                """.trimIndent(),
                { resultSet, _ -> resultSet.toCurrentMember() },
                userId.dbString(),
            ).firstOrNull()

    override fun googleSubjectOwnerEmail(googleSubjectId: String): String? {
        val normalizedSubject = googleSubjectId.trim().takeIf { it.isNotEmpty() } ?: return null
        return jdbcTemplate
            .query(
                """
                select email
                from users
                where google_subject_id = ?
                limit 1
                """.trimIndent(),
                { resultSet, _ -> resultSet.getString("email").lowercase(Locale.ROOT) },
                normalizedSubject,
            ).firstOrNull()
    }

    override fun recordLastLogin(userId: UUID) {
        jdbcTemplate.update(
            """
            update users
            set last_login_at = utc_timestamp(6),
                updated_at = utc_timestamp(6)
            where id = ?
            """.trimIndent(),
            userId.dbString(),
        )
    }

    private fun queryActiveMemberByEmail(email: String): CurrentMember? {
        val normalizedEmail = email.trim().lowercase(Locale.ROOT)
        if (normalizedEmail.isEmpty()) {
            return null
        }

        return jdbcTemplate
            .query(
                """
                select
                  users.id as user_id,
                  memberships.id as membership_id,
                  clubs.id as club_id,
                  clubs.slug as club_slug,
                  clubs.name as club_name,
                  users.email,
                  users.name as account_name,
                  coalesce(memberships.short_name, users.name) as display_name,
                  memberships.role,
                  memberships.status as membership_status,
                  memberships.avatar_key
                from users
                join memberships on memberships.user_id = users.id
                join clubs on clubs.id = memberships.club_id and clubs.status in ('ACTIVE','SETUP_REQUIRED')
                where lower(users.email) = ?
                  and memberships.status in ('ACTIVE', 'SUSPENDED', 'VIEWER')
                order by memberships.joined_at is null, memberships.joined_at desc, memberships.created_at desc
                limit 1
                """.trimIndent(),
                { resultSet, _ -> resultSet.toCurrentMember() },
                normalizedEmail,
            ).firstOrNull()
    }

    private fun queryUserByEmail(email: String): CurrentUser? {
        val normalizedEmail = email.trim().lowercase(Locale.ROOT)
        if (normalizedEmail.isEmpty()) {
            return null
        }

        return jdbcTemplate
            .query(
                """
                select id, email
                from users
                where lower(email) = ?
                limit 1
                """.trimIndent(),
                { resultSet, _ ->
                    CurrentUser(
                        userId = resultSet.uuid("id"),
                        email = resultSet.getString("email").lowercase(Locale.ROOT),
                    )
                },
                normalizedEmail,
            ).firstOrNull()
    }

    private fun java.sql.ResultSet.toCurrentMember(): CurrentMember {
        val displayName = getString("display_name")
        return CurrentMember(
            userId = uuid("user_id"),
            membershipId = uuid("membership_id"),
            clubId = uuid("club_id"),
            clubSlug = getString("club_slug"),
            email = getString("email").lowercase(Locale.ROOT),
            displayName = displayName,
            accountName = getString("account_name"),
            role = MembershipRole.valueOf(getString("role")),
            membershipStatus = MembershipStatus.valueOf(getString("membership_status")),
            clubName = getStringOrNull("club_name") ?: getString("club_slug"),
            avatarKey = getString("avatar_key"),
        )
    }

    private fun java.sql.ResultSet.getStringOrNull(columnLabel: String): String? = runCatching { getString(columnLabel) }.getOrNull()

    private fun defaultDisplayNameFor(accountName: String): String =
        when (accountName) {
            "김호스트" -> "호스트"
            "안멤버1" -> "멤버1"
            "최멤버2" -> "멤버2"
            "김멤버3" -> "멤버3"
            "송멤버4" -> "멤버4"
            "이멤버5" -> "멤버5"
            else -> accountName
        }
}
