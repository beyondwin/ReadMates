package com.readmates.club.adapter.out.persistence

import com.readmates.auth.application.port.out.MemberLifecycleStorePort
import com.readmates.auth.domain.MembershipRole
import com.readmates.club.application.PlatformAdminException
import com.readmates.club.application.model.ClubAction
import com.readmates.club.application.model.ClubActionReason
import com.readmates.club.application.model.DirectoryChange
import com.readmates.club.application.model.StewardshipCommand
import com.readmates.club.application.port.`in`.ClubStewardshipUseCase
import com.readmates.club.application.port.out.UpdatePlatformAdminClubPatch
import com.readmates.club.domain.PlatformAdminRole
import com.readmates.session.application.model.InvalidPassage
import com.readmates.session.application.model.PassageConflict
import com.readmates.session.application.model.PassageInput
import com.readmates.session.application.port.`in`.PersonalReadingUseCase
import com.readmates.shared.security.AccessDeniedException
import com.readmates.shared.security.CurrentMember
import com.readmates.shared.security.CurrentPlatformAdmin
import com.readmates.support.ReadmatesDbIntegrationTest
import com.readmates.support.ReadmatesMySqlIntegrationTestSupport
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.assertThrows
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.transaction.annotation.Transactional
import java.util.UUID

@ReadmatesDbIntegrationTest
@Transactional
class ReadingContinuityDbTest(
    @param:Autowired private val db: JdbcTemplate,
    @param:Autowired private val clubs: ClubStewardshipUseCase,
    @param:Autowired private val memberships: MemberLifecycleStorePort,
    @param:Autowired private val registry: JdbcPlatformAdminClubAdapter,
    @param:Autowired private val reading: PersonalReadingUseCase,
) : ReadmatesMySqlIntegrationTestSupport() {
    private val club = id(1)
    private val host = member(1, "김호스트", MembershipRole.HOST)
    private val reader = member(2, "안멤버1", MembershipRole.MEMBER)
    private val owner = CurrentPlatformAdmin(id(103), "owner@example.com", PlatformAdminRole.OWNER)

    @BeforeEach
    fun setup() {
        db.update("update clubs set status='ACTIVE', public_visibility='PUBLIC', directory_consent=false where id=?", club.toString())
        for (who in listOf(host, reader)) {
            db.update(
                "update memberships set short_name=?,status='ACTIVE',role=? where id=?",
                who.displayName,
                who.role.name,
                who.membershipId.toString(),
            )
        }
    }

    @Test
    fun `directory opt in and withdrawal are separate from publication`() {
        assertThat(listed()).isFalse()
        val first = clubs.preference(host)
        val next = clubs.change(host, DirectoryChange(true, first.version))
        assertThat(listed()).isTrue()
        clubs.change(host, DirectoryChange(false, next.version))
        assertThat(listed()).isFalse()
        assertThat(clubs.preference(host).eligible).isTrue()
        assertThrows<PlatformAdminException> { clubs.change(host, DirectoryChange(true, first.version)) }
        assertThrows<AccessDeniedException> { clubs.preference(reader) }
    }

    @Test
    fun `only owner can suspend and restore and old approvals expire`() {
        clubs.change(host, DirectoryChange(true, clubs.preference(host).version))
        val suspend = reviewed(ClubAction.SUSPEND, ClubActionReason.POLICY)
        assertThrows<AccessDeniedException> { clubs.confirm(owner.copy(role = PlatformAdminRole.OPERATOR), club, suspend) }
        clubs.confirm(owner, club, suspend)
        assertThat(listed()).isFalse()
        assertThrows<AccessDeniedException> { reading.books(reader) }
        clubs.confirm(owner, club, reviewed(ClubAction.RESTORE, ClubActionReason.RESOLVED))
        assertThat(listed()).isTrue()
        assertThrows<PlatformAdminException> { clubs.confirm(owner, club, suspend) }
    }

    @Test
    fun `transfer checks roles again and swaps only reviewed memberships`() {
        val transfer = reviewed(ClubAction.TRANSFER, ClubActionReason.SUCCESSION)
        assertThrows<AccessDeniedException> { clubs.review(owner.copy(userId = reader.userId), club, transfer) }
        clubs.confirm(owner, club, transfer)
        assertThat(clubs.preference(reader.copy(role = MembershipRole.HOST)).eligible).isTrue()
        assertThrows<AccessDeniedException> { clubs.preference(host) }
        assertThrows<PlatformAdminException> { clubs.confirm(owner, club, transfer) }
    }

    @Test
    fun `passages belong to one membership and cannot overwrite a newer revision`() {
        val book = reading.books(reader).first { it.participating }
        val input = PassageInput(book.sessionId, 31, " private passage ")
        reading.save(reader, null, input)
        val result =
            reading
                .books(reader)
                .single { it.sessionId == book.sessionId }
                .passages
                .single()
        assertThat(result.text).isEqualTo("private passage")
        assertThat(reading.books(host).flatMap { it.passages }).isEmpty()
        assertThrows<PassageConflict> { reading.remove(host, result.id, result.revision) }
        assertThrows<AccessDeniedException> { reading.books(reader.copy(clubId = id(2))) }
        assertThrows<InvalidPassage> { reading.save(reader, null, input.copy(page = 0)) }
        reading.save(reader, result.id, input.copy(revision = 1, page = 41))
        assertThrows<PassageConflict> { reading.remove(reader, result.id, 1) }
        reading.remove(reader, result.id, 2)
        assertThat(reading.books(reader).flatMap { it.passages }).isEmpty()
    }

    @Test
    fun `editing a listed introduction requires new consent and hiding the club does not publish it`() {
        clubs.change(host, DirectoryChange(true, clubs.preference(host).version))
        registry.updateClub(club, UpdatePlatformAdminClubPatch(null, "Changed", null, null, null))
        assertThat(listed()).isFalse()
        assertThat(clubs.preference(host).listed).isFalse()
        db.update("update clubs set public_visibility='PRIVATE' where id=?", club.toString())
        val current = clubs.preference(host)
        assertThrows<PlatformAdminException> { clubs.change(host, DirectoryChange(true, current.version)) }
    }

    @Test
    fun `leaving deletes only the departing readers passages and preserves shared questions`() {
        val book = reading.books(reader).first { it.participating && it.questions.isNotEmpty() }
        reading.save(reader, null, PassageInput(book.sessionId, 11, "Private passage"))
        assertThat(memberships.markMembershipLeft(club, reader.membershipId)).isTrue()
        val owner = reader.membershipId.toString()
        assertThat(db.queryForList("select id from reading_passages where membership_id=?", owner)).isEmpty()
        assertThat(db.queryForList("select id from questions where membership_id=?", owner)).isNotEmpty()
        assertThrows<AccessDeniedException> { reading.books(reader) }
    }

    private fun listed() = clubs.directory().any { it.slug == "reading-sai" }

    private fun reviewed(
        action: ClubAction,
        reason: ClubActionReason,
    ): StewardshipCommand {
        val command = StewardshipCommand(action, reason, host.displayName, reader.displayName)
        return command.copy(confirmation = clubs.review(owner, club, command).confirmation)
    }

    private fun member(
        n: Int,
        name: String,
        role: MembershipRole,
    ) = CurrentMember(id(100 + n), id(200 + n), club, "reading-sai", "user$n@example.com", name, name, role)

    private fun id(n: Int) = UUID.fromString("00000000-0000-0000-0000-" + n.toString().padStart(12, '0'))
}
