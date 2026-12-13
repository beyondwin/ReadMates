package com.readmates.club.adapter.out.persistence

import com.readmates.auth.application.port.`in`.AcceptGoogleInvitationUseCase
import com.readmates.club.application.PlatformAdminException
import com.readmates.club.application.model.FirstHostAction
import com.readmates.club.application.model.FirstHostCommand
import com.readmates.club.application.model.FirstHostOnboardingState
import com.readmates.club.application.model.FirstHostState
import com.readmates.club.application.model.PlatformAdminEmailDeliveryStatus
import com.readmates.club.application.port.`in`.FirstHostUseCase
import com.readmates.club.application.port.out.SendPlatformAdminHostInvitationEmailPort
import com.readmates.club.domain.ClubStatus
import com.readmates.club.domain.PlatformAdminRole
import com.readmates.shared.security.AccessDeniedException
import com.readmates.shared.security.CurrentPlatformAdmin
import com.readmates.shared.security.toPlatformActor
import com.readmates.support.ReadmatesDbIntegrationTest
import com.readmates.support.ReadmatesMySqlIntegrationTestSupport
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.mockito.ArgumentMatchers.anyString
import org.mockito.Mockito.`when`
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.test.context.bean.override.mockito.MockitoBean
import java.util.UUID
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.CyclicBarrier
import java.util.concurrent.Executors

@ReadmatesDbIntegrationTest
class FirstHostRecoveryDbTest(
    @param:Autowired private val db: JdbcTemplate,
    @param:Autowired private val recovery: FirstHostUseCase,
    @param:Autowired private val invitations: AcceptGoogleInvitationUseCase,
    @param:Autowired private val clubs: JdbcPlatformAdminClubAdapter,
) : ReadmatesMySqlIntegrationTestSupport() {
    @MockitoBean
    private lateinit var mail: SendPlatformAdminHostInvitationEmailPort
    private val club = UUID.randomUUID()
    private val owner = UUID.randomUUID()

    private val email = "$club@example.com"
    private val actor = CurrentPlatformAdmin(owner, "$owner@example.com", PlatformAdminRole.OWNER).toPlatformActor()
    private val links = CopyOnWriteArrayList<String>()

    @BeforeEach
    fun seed() {
        db.update(
            "insert into clubs (id, slug, name, tagline, about, status, public_visibility) " +
                "values (?, ?, 'Recovery', 'Read', 'Books', 'SETUP_REQUIRED', 'PRIVATE')",
            club.toString(),
            club.toString(),
        )
        db.update(
            "insert into users (id, email, name, short_name) values (?, ?, 'Owner', 'Owner')",
            owner.toString(),
            "$owner@example.com",
        )
    }

    @AfterEach
    fun cleanup() {
        listOf("club_audit_events", "invitations", "memberships").forEach {
            db.update("delete from $it where club_id = ?", club.toString())
        }
        db.update("delete from clubs where id = ?", club.toString())
        db.update("delete from users where id = ? or email = ?", owner.toString(), email)
    }

    @Test
    fun `expired host invitation is missing in the coarse registry until another valid invitation exists`() {
        assertThat(clubs.loadClub(club)!!.firstHostOnboardingState).isEqualTo(FirstHostOnboardingState.MISSING)
        assertThat(recovery.status(actor, club).state).isEqualTo(FirstHostState.MISSING)
        expired()
        assertThat(clubs.loadClub(club)!!.firstHostIssue).isEqualTo(FirstHostState.EXPIRED)
        assertThat(recovery.status(actor, club).state).isEqualTo(FirstHostState.EXPIRED)
        assertThat(clubs.loadClub(club)!!.firstHostOnboardingState).isEqualTo(FirstHostOnboardingState.MISSING)
        db.update("update invitations set expires_at = utc_timestamp(6) + interval 1 day where club_id = ?", club.toString())
        assertThat(clubs.loadClub(club)!!.firstHostOnboardingState).isEqualTo(FirstHostOnboardingState.INVITED)
    }

    @Test
    fun `only owner can confirm the reviewed reader and activation keeps the club private`() {
        expired()
        db.update("insert into users (id, email, name, short_name) values (uuid(), ?, 'Reader', 'Reader')", email)
        val command = reviewed(FirstHostAction.ASSIGN)
        listOf(PlatformAdminRole.SUPPORT, PlatformAdminRole.OPERATOR).forEach {
            val reader = CurrentPlatformAdmin(owner, "$owner@example.com", it).toPlatformActor()
            assertThat(recovery.status(reader, club).actions).isEmpty()
            assertThatThrownBy { recovery.preview(reader, club, command) }.isInstanceOf(AccessDeniedException::class.java)
            assertThatThrownBy { recovery.commit(reader, club, command) }.isInstanceOf(AccessDeniedException::class.java)
        }
        assertThatThrownBy { recovery.commit(actor, club, command.copy(email = "$owner@example.com")) }
            .isInstanceOf(PlatformAdminException::class.java)
        assertThatThrownBy { recovery.commit(actor, club, command.copy(reason = FirstHostState.MISSING)) }
            .isInstanceOf(PlatformAdminException::class.java)
        val result = recovery.commit(actor, club, command)
        assertThat(recovery.commit(actor, club, command)).isEqualTo(result)
        assertThat(clubs.loadClub(club)!!.status).isEqualTo(ClubStatus.ACTIVE)
        assertThat(clubs.loadClub(club)!!.publicVisibility.name).isEqualTo("PRIVATE")
        assertThat(recovery.status(actor, club).actions).isEmpty()
        assertThat(count("club_audit_events", "event_type='FIRST_HOST_ASSIGN'")).isOne()
        assertThat(count("memberships", "role='HOST'")).isOne()
    }

    @Test
    fun `a new membership or a suspended club invalidates the preview`() {
        val user = UUID.randomUUID().toString()
        db.update("insert into users (id, email, name, short_name) values (?, ?, 'Reader', 'Reader')", user, email)
        val command = reviewed(FirstHostAction.ASSIGN)
        db.update(
            "insert into memberships (id, club_id, user_id, role, status, short_name, avatar_key) " +
                "values (uuid(), ?, ?, 'MEMBER', 'INACTIVE', 'Reader', 'globe-notebook')",
            club.toString(),
            user,
        )
        assertThatThrownBy { recovery.commit(actor, club, command) }.isInstanceOf(PlatformAdminException::class.java)
        assertThat(count("memberships", "role='MEMBER'")).isOne()
        db.update("update clubs set status='SUSPENDED' where id=?", club.toString())
        assertThat(recovery.status(actor, club).actions).isEmpty()
        assertThatThrownBy { recovery.commit(actor, club, command) }.isInstanceOf(PlatformAdminException::class.java)
        assertThat(count("club_audit_events", "true")).isZero()
    }

    @Test
    fun `confirmation cannot move to a different reader or a different club version`() {
        val original = reviewed(FirstHostAction.INVITE)
        assertThatThrownBy { recovery.commit(actor, club, original.copy(email = "different@example.com")) }
            .isInstanceOf(PlatformAdminException::class.java)
        db.update("update clubs set name = 'Renamed' where id = ?", club.toString())
        assertThatThrownBy { recovery.commit(actor, club, original) }.isInstanceOf(PlatformAdminException::class.java)
        assertThat(count("invitations", "true")).isZero()
        assertThat(count("club_audit_events", "true")).isZero()
    }

    @Test
    fun `an issued link with unknown delivery evidence cannot be replaced`() {
        expired()
        db.update("update invitations set expires_at = utc_timestamp(6) + interval 1 day where club_id = ?", club.toString())
        val current = recovery.status(actor, club)
        assertThat(current.state).isEqualTo(FirstHostState.INVITED)
        assertThat(current.delivery).isNull()
        assertThat(current.actions).isEmpty()
        assertThatThrownBy { reviewed(FirstHostAction.RESEND) }.isInstanceOf(PlatformAdminException::class.java)
    }

    @Test
    fun `competing invitations produce a single delivery and one stale result`() {
        expired()
        stubMail()
        val first = reviewed(FirstHostAction.INVITE)
        val second = reviewed(FirstHostAction.INVITE, "Second")
        race({ recovery.commit(actor, club, first) }, { recovery.commit(actor, club, second) })
        assertThat(links).hasSize(1)
        assertThat(count("invitations", "status='PENDING' and expires_at >= utc_timestamp(6)")).isOne()
        assertThat(recovery.status(actor, club).actions).isEmpty()
    }

    @Test
    fun `failure rotates only the failed link and simultaneous acceptance activates exactly once`() {
        expired()
        stubMail(failFirst = true)
        val invite = reviewed(FirstHostAction.INVITE)
        recovery.commit(actor, club, invite)
        recovery.commit(actor, club, invite)
        assertThat(links).hasSize(1)
        assertThat(clubs.loadClub(club)!!.firstHostIssue).isEqualTo(FirstHostState.FAILED)
        val retry = reviewed(FirstHostAction.RESEND)
        recovery.commit(actor, club, retry)
        assertThat(links).hasSize(2)
        assertThat(count("invitations", "expires_at >= utc_timestamp(6)")).isOne()
        assertThatThrownBy { accept(links.first()) }.isInstanceOf(com.readmates.auth.application.InvitationDomainException::class.java)
        race({ accept(links.last()) }, { accept(links.last()) })
        assertThat(count("memberships", "role='HOST'")).isOne()
        assertThat(clubs.loadClub(club)!!.status).isEqualTo(ClubStatus.ACTIVE)
        assertThat(count("club_audit_events", "cast(metadata_json as char) like '%@%'")).isZero()
    }

    @Test
    fun `acceptance and retry of a failed delivery serialize on the same club`() {
        stubMail(failFirst = true)
        recovery.commit(actor, club, reviewed(FirstHostAction.INVITE))
        val retry = reviewed(FirstHostAction.RESEND)
        race({ accept(links.first()) }, { recovery.commit(actor, club, retry) })
        assertThat(count("invitations", "true")).isOne()
        if (links.size == 2) accept(links.last())
        assertThat(count("memberships", "role='HOST'")).isOne()
    }

    private fun race(
        first: () -> Any,
        second: () -> Any,
    ) {
        val start = CyclicBarrier(2)
        Executors.newFixedThreadPool(2).use { pool ->
            val results =
                listOf(first, second)
                    .map { action ->
                        pool.submit<Throwable?> {
                            start.await()
                            runCatching { action() }.exceptionOrNull()
                        }
                    }.mapNotNull { it.get() }
            assertThat(results).hasSize(1)
            assertThat(results.single()).isInstanceOfAny(
                PlatformAdminException::class.java,
                com.readmates.auth.application.InvitationDomainException::class.java,
            )
        }
    }

    private fun accept(link: String) =
        invitations.acceptGoogleInvitation(link.substringAfterLast('/'), club.toString(), email, "Reader", null, club.toString())

    private fun stubMail(failFirst: Boolean = false) {
        `when`(mail.send(anyString(), anyString(), anyString())).thenAnswer {
            links.add(it.getArgument<String>(2))
            if (failFirst && links.size == 1) error("Delivery failed")
            PlatformAdminEmailDeliveryStatus.SENT
        }
    }

    private fun count(
        table: String,
        condition: String,
    ) = db.queryForObject("select count(*) from $table where club_id = ? and $condition", Int::class.java, club.toString())

    private fun reviewed(
        action: FirstHostAction,
        name: String = "Reader",
    ): FirstHostCommand {
        val state = recovery.status(actor, club)
        val command = FirstHostCommand(state.version, action, state.state, email, name)
        return command.copy(confirmation = recovery.preview(actor, club, command).confirmation)
    }

    private fun expired() {
        db.update(
            """
            insert into invitations (id, club_id, invited_by_platform_admin_user_id, invited_email, invited_name,
              role, token_hash, status, expires_at)
            values (uuid(), ?, ?, 'reader@example.com', 'Reader', 'HOST', sha2(uuid(), 256), 'PENDING',
              utc_timestamp(6) - interval 1 day)
            """.trimIndent(),
            club.toString(),
            owner.toString(),
        )
    }
}
