package com.readmates.club.application.service

import com.readmates.club.application.PlatformAdminError
import com.readmates.club.application.PlatformAdminException
import com.readmates.club.application.model.FirstHostOnboardingState
import com.readmates.club.application.model.HostOnboardingResultKind
import com.readmates.club.application.model.PlatformAdminClubDomain
import com.readmates.club.application.model.PlatformAdminClubListItem
import com.readmates.club.application.model.PlatformAdminEmailDeliveryStatus
import com.readmates.club.application.model.PlatformAdminOnboardingClubInput
import com.readmates.club.application.model.PlatformAdminOnboardingCommand
import com.readmates.club.application.model.PlatformAdminOnboardingDomainInput
import com.readmates.club.application.model.PlatformAdminOnboardingHostInput
import com.readmates.club.application.port.`in`.ClubLifecycleUseCase
import com.readmates.club.application.port.out.CreateClubDomainPort
import com.readmates.club.application.port.out.CreateClubDomainResult
import com.readmates.club.application.port.out.CreatePlatformAdminClubCommand
import com.readmates.club.application.port.out.CreatePlatformAdminHostInvitationCommand
import com.readmates.club.application.port.out.GeneratePlatformAdminInvitationTokenPort
import com.readmates.club.application.port.out.GeneratedPlatformAdminInvitationToken
import com.readmates.club.application.port.out.LoadPlatformAdminClubsPort
import com.readmates.club.application.port.out.PlatformAdminExistingUser
import com.readmates.club.application.port.out.PlatformAdminOnboardingPort
import com.readmates.club.application.port.out.SendPlatformAdminHostInvitationEmailPort
import com.readmates.club.domain.ClubDomainKind
import com.readmates.club.domain.ClubDomainStatus
import com.readmates.club.domain.ClubPublicVisibility
import com.readmates.club.domain.ClubStatus
import com.readmates.shared.security.AccessDeniedException
import com.readmates.shared.security.PlatformActor
import com.readmates.shared.security.PlatformCapability
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Tag
import org.junit.jupiter.api.Test
import org.springframework.transaction.TransactionDefinition
import org.springframework.transaction.support.AbstractPlatformTransactionManager
import org.springframework.transaction.support.DefaultTransactionStatus
import org.springframework.transaction.support.TransactionTemplate
import java.time.OffsetDateTime
import java.util.UUID

@Tag("unit")
class PlatformAdminOnboardingServiceTest {
    @Test
    fun `commit does not send invitation email when domain creation fails`() {
        val ports = FakePlatformAdminOnboardingPorts()
        ports.createDomainResult = CreateClubDomainResult.DuplicateHostname
        val mail = FakePlatformAdminInvitationMail()
        val service = service(ports, mail)

        assertThatThrownBy {
            service.commit(operatorActor(), commandWithNewHostAndDomain())
        }.isInstanceOfSatisfying(PlatformAdminException::class.java) {
            assertThat(it.error).isEqualTo(PlatformAdminError.CLUB_DOMAIN_CONFLICT)
        }

        assertThat(mail.sent).isEmpty()
    }

    @Test
    fun `commit sends one invitation email after successful persistence`() {
        val ports = FakePlatformAdminOnboardingPorts()
        val mail = FakePlatformAdminInvitationMail()
        val transactionManager = RecordingTransactionManager()
        mail.transactionState = { transactionManager.transactionActive }
        val service = service(ports, mail, transactionManager = transactionManager)

        val result = service.commit(operatorActor(), commandWithNewHostAndDomain())

        assertThat(result.hostOnboarding.kind).isEqualTo(HostOnboardingResultKind.INVITATION_CREATED)
        assertThat(result.hostOnboarding.emailDelivery.status).isEqualTo(PlatformAdminEmailDeliveryStatus.SENT)
        assertThat(mail.sent).hasSize(1)
        assertThat(mail.sent.single().email).isEqualTo("host@example.com")
        assertThat(mail.sent.single().acceptUrl)
            .isEqualTo("https://app.example.com/clubs/new-club/invite/platform-admin-raw-token")
        assertThat(ports.createdInvitations.single().tokenHash)
            .isEqualTo("platform-admin-token-hash")
        assertThat(mail.transactionStates).containsExactly(false)
    }

    @Test
    fun `support actor is denied before onboarding ports are touched`() {
        val ports = FakePlatformAdminOnboardingPorts()
        val service = service(ports, FakePlatformAdminInvitationMail())

        assertThatThrownBy {
            service.preview(supportActor(), commandWithNewHostAndDomain())
        }.isInstanceOf(AccessDeniedException::class.java)

        assertThat(ports.onboardingReads).isZero()
    }
}

private class NoOpTransactionManager : AbstractPlatformTransactionManager() {
    override fun doGetTransaction(): Any = Any()

    override fun doBegin(
        transaction: Any,
        definition: TransactionDefinition,
    ) = Unit

    override fun doCommit(status: DefaultTransactionStatus) = Unit

    override fun doRollback(status: DefaultTransactionStatus) = Unit
}

private class RecordingTransactionManager : AbstractPlatformTransactionManager() {
    var transactionActive = false
        private set

    override fun doGetTransaction(): Any = Any()

    override fun doBegin(
        transaction: Any,
        definition: TransactionDefinition,
    ) {
        transactionActive = true
    }

    override fun doCommit(status: DefaultTransactionStatus) {
        transactionActive = false
    }

    override fun doRollback(status: DefaultTransactionStatus) {
        transactionActive = false
    }
}

private fun service(
    ports: FakePlatformAdminOnboardingPorts,
    mail: FakePlatformAdminInvitationMail,
    tokenGenerator: GeneratePlatformAdminInvitationTokenPort = fixedTokenGenerator(),
    transactionManager: AbstractPlatformTransactionManager = NoOpTransactionManager(),
): PlatformAdminOnboardingService =
    PlatformAdminOnboardingService(
        onboardingPort = ports,
        lifecycle = org.mockito.Mockito.mock(ClubLifecycleUseCase::class.java),
        loadClubsPort = ports,
        createClubDomainPort = ports,
        sendHostInvitationEmailPort = mail,
        generateInvitationTokenPort = tokenGenerator,
        transactionTemplate = TransactionTemplate(transactionManager),
        appBaseUrl = "https://app.example.com",
    )

private fun fixedTokenGenerator(): GeneratePlatformAdminInvitationTokenPort =
    GeneratePlatformAdminInvitationTokenPort {
        GeneratedPlatformAdminInvitationToken(
            rawToken = "platform-admin-raw-token",
            tokenHash = "platform-admin-token-hash",
        )
    }

private fun operatorActor(): PlatformActor =
    actorWith(
        PlatformCapability.VIEW_CLUBS,
        PlatformCapability.VIEW_CLUB_OPERATIONS,
        PlatformCapability.CREATE_CLUB,
        PlatformCapability.MANAGE_CLUBS,
        PlatformCapability.MANAGE_CLUB_DOMAINS,
    )

private fun actorWith(vararg capabilities: PlatformCapability): PlatformActor =
    PlatformActor(
        adminId = UUID.fromString("00000000-0000-0000-0000-0000000000aa"),
        capabilities = capabilities.toSet(),
    )

private fun supportActor(): PlatformActor =
    actorWith(
        PlatformCapability.VIEW_CLUBS,
        PlatformCapability.VIEW_CLUB_OPERATIONS,
    )

private fun commandWithNewHostAndDomain(): PlatformAdminOnboardingCommand =
    PlatformAdminOnboardingCommand(
        club =
            PlatformAdminOnboardingClubInput(
                name = "New Club",
                slug = "new-club",
                tagline = "A club tagline",
                about = "About this club",
            ),
        firstHost =
            PlatformAdminOnboardingHostInput(
                email = "host@example.com",
                name = "Host User",
            ),
        domain =
            PlatformAdminOnboardingDomainInput(
                hostname = "club.example.com",
                kind = ClubDomainKind.CUSTOM_DOMAIN,
            ),
        existingUserConfirmation = null,
    )

private class FakePlatformAdminInvitationMail : SendPlatformAdminHostInvitationEmailPort {
    data class Sent(
        val email: String,
        val clubName: String,
        val acceptUrl: String,
    )

    val sent = mutableListOf<Sent>()
    val transactionStates = mutableListOf<Boolean>()
    var transactionState: () -> Boolean = { false }

    override fun send(
        to: String,
        clubName: String,
        acceptUrl: String,
    ): PlatformAdminEmailDeliveryStatus {
        transactionStates += transactionState()
        sent += Sent(to, clubName, acceptUrl)
        return PlatformAdminEmailDeliveryStatus.SENT
    }
}

private class FakePlatformAdminOnboardingPorts :
    PlatformAdminOnboardingPort,
    LoadPlatformAdminClubsPort,
    CreateClubDomainPort {
    var existingUserByEmail: PlatformAdminExistingUser? = null
    var existingSlugs: MutableSet<String> = mutableSetOf()
    var existingDomainHostnames: MutableSet<String> = mutableSetOf()
    var createDomainResult: CreateClubDomainResult? = null
    var onboardingReads: Int = 0

    val createdClubs = mutableListOf<CreatePlatformAdminClubCommand>()
    val createdInvitations = mutableListOf<CreatePlatformAdminHostInvitationCommand>()
    val upsertedMemberships = mutableListOf<Triple<UUID, UUID, String>>()

    override fun recordDelivery(
        invitationId: UUID,
        status: PlatformAdminEmailDeliveryStatus,
    ) = Unit

    override fun slugExists(slug: String): Boolean {
        onboardingReads += 1
        return slug in existingSlugs
    }

    override fun domainHostnameExists(hostname: String): Boolean = hostname in existingDomainHostnames

    override fun findUserByEmail(email: String): PlatformAdminExistingUser? {
        onboardingReads += 1
        return existingUserByEmail
    }

    override fun createClub(command: CreatePlatformAdminClubCommand): UUID {
        createdClubs += command
        return command.clubId
    }

    override fun upsertHostMembership(
        clubId: UUID,
        userId: UUID,
        displayName: String,
    ): UUID {
        upsertedMemberships += Triple(clubId, userId, displayName)
        return UUID.randomUUID()
    }

    override fun createHostInvitation(command: CreatePlatformAdminHostInvitationCommand) {
        createdInvitations += command
    }

    override fun listClubs(limit: Int): List<PlatformAdminClubListItem> = createdClubs.map { toListItem(it) }

    override fun loadClub(clubId: UUID): PlatformAdminClubListItem? =
        createdClubs
            .firstOrNull { it.clubId == clubId }
            ?.let(::toListItem)

    override fun activeHostCount(clubId: UUID): Int = 0

    override fun createClubDomain(
        clubId: UUID,
        hostname: String,
        kind: ClubDomainKind,
        isPrimary: Boolean,
    ): CreateClubDomainResult =
        createDomainResult ?: CreateClubDomainResult.Created(
            domain =
                PlatformAdminClubDomain(
                    id = UUID.randomUUID(),
                    clubId = clubId,
                    hostname = hostname,
                    kind = kind,
                    status = ClubDomainStatus.REQUESTED,
                    isPrimary = isPrimary,
                    verifiedAt = null,
                    lastCheckedAt = OffsetDateTime.now(),
                    errorCode = null,
                ),
        )

    private fun toListItem(command: CreatePlatformAdminClubCommand): PlatformAdminClubListItem =
        PlatformAdminClubListItem(
            clubId = command.clubId,
            slug = command.slug,
            name = command.name,
            tagline = command.tagline,
            about = command.about,
            status = ClubStatus.SETUP_REQUIRED,
            publicVisibility = ClubPublicVisibility.PRIVATE,
            domainCount = 0,
            domainActionRequiredCount = 0,
            notificationFailureCount = 0,
            aiFailureCount = 0,
            firstHostOnboardingState = FirstHostOnboardingState.MISSING,
        )
}
