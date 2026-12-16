package com.readmates.auth.adapter.`in`.web

import com.readmates.auth.adapter.`in`.security.AuthClubContextHeader
import com.readmates.auth.adapter.`in`.security.AuthClubContextSource
import com.readmates.auth.adapter.`in`.security.resolveAuthClubContext
import com.readmates.auth.application.AuthApplicationError
import com.readmates.auth.application.AuthApplicationException
import com.readmates.auth.application.port.`in`.ListClubSessionsUseCase
import com.readmates.auth.application.port.`in`.ResolveCurrentMemberUseCase
import com.readmates.auth.domain.MembershipStatus
import com.readmates.club.application.port.`in`.ResolveClubContextUseCase
import com.readmates.shared.security.CurrentMember
import com.readmates.shared.security.CurrentUser
import com.readmates.shared.security.emailOrNull
import jakarta.servlet.http.HttpServletRequest
import org.springframework.security.core.Authentication
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController
import java.util.UUID

@RestController
@RequestMapping("/api/auth/me")
class AuthMeController(
    private val resolveCurrentMemberUseCase: ResolveCurrentMemberUseCase,
    private val resolveClubContextUseCase: ResolveClubContextUseCase,
    private val listClubSessionsUseCase: ListClubSessionsUseCase,
) {
    @GetMapping(params = ["view=club-selection"], headers = ["!${AuthClubContextHeader.CLUB_SLUG}"])
    fun clubSelection(
        authentication: Authentication?,
        request: HttpServletRequest,
    ): AuthMemberResponse {
        val profile = me(authentication, request)
        val userId = profile.userId ?: return profile
        if (profile.joinedClubs.none { it.status == MembershipStatus.ACTIVE }) return profile
        val sessions = listClubSessionsUseCase.listClubSessions(userId)
        return profile.copy(
            joinedClubs =
                profile.joinedClubs.map { club ->
                    if (club.status == MembershipStatus.ACTIVE) club.copy(currentSession = sessions[club.membershipId]) else club
                },
        )
    }

    @GetMapping
    fun me(
        authentication: Authentication?,
        request: HttpServletRequest,
    ): AuthMemberResponse {
        val sessionProfileMember = authentication?.principal as? CurrentMember
        val sessionUser = authentication?.principal as? CurrentUser
        val requestedClubContext = request.resolveAuthClubContext(resolveClubContextUseCase)
        if (sessionProfileMember != null) {
            val joinedClubs = resolveCurrentMemberUseCase.listJoinedClubs(sessionProfileMember.userId)
            val platformAdmin = resolveCurrentMemberUseCase.findPlatformAdmin(sessionProfileMember.userId)

            // Explicit slug supplied but the club is not registered → 404.
            if (
                requestedClubContext.source ==
                AuthClubContextSource.SLUG &&
                requestedClubContext.context == null
            ) {
                throw AuthApplicationException(
                    error = AuthApplicationError.CLUB_NOT_FOUND,
                    message = "Requested club slug is not registered",
                )
            }

            // BFF host header supplied but the host is not a registered club domain.
            // Treat as unscoped (matches dev where the host header is stripped).
            if (
                requestedClubContext.source ==
                AuthClubContextSource.HOST_FALLBACK &&
                requestedClubContext.context == null
            ) {
                return AuthMemberResponse.from(
                    sessionProfileMember,
                    joinedClubs = joinedClubs,
                    platformAdmin = platformAdmin,
                )
            }

            val requestedMember =
                requestedClubContext.context
                    ?.let { context -> resolveCurrentMemberUseCase.resolveByUserAndClub(sessionProfileMember.userId, context.clubId) }
            if (requestedClubContext.supplied && requestedMember == null) {
                return AuthMemberResponse.authenticatedUser(
                    userId = sessionProfileMember.userId,
                    email = sessionProfileMember.email,
                    joinedClubs = joinedClubs,
                    platformAdmin = platformAdmin,
                )
            }
            return AuthMemberResponse.from(
                requestedMember ?: sessionProfileMember,
                joinedClubs = joinedClubs,
                platformAdmin = platformAdmin,
            )
        }
        if (sessionUser != null) {
            return AuthMemberResponse.authenticatedUser(
                userId = sessionUser.userId,
                email = sessionUser.email,
                joinedClubs = resolveCurrentMemberUseCase.listJoinedClubs(sessionUser.userId),
                platformAdmin = resolveCurrentMemberUseCase.findPlatformAdmin(sessionUser.userId),
            )
        }

        val email = authentication.emailOrNull()
        if (email != null && requestedClubContext.supplied) {
            val userId =
                resolveCurrentMemberUseCase.findUserIdByEmail(email)
                    ?: return AuthMemberResponse.anonymous(email)
            val requestedMember =
                requestedClubContext.context
                    ?.let { context -> resolveCurrentMemberUseCase.resolveByEmailAndClub(email, context.clubId) }
            if (requestedMember == null) {
                return authenticatedWithoutMembership(email, userId)
            }
            return AuthMemberResponse.from(
                requestedMember,
                joinedClubs = resolveCurrentMemberUseCase.listJoinedClubs(userId),
                platformAdmin = resolveCurrentMemberUseCase.findPlatformAdmin(userId),
            )
        }

        val member =
            email?.let(resolveCurrentMemberUseCase::resolveByEmail)
                ?: return authenticatedWithoutMembership(email)
        return AuthMemberResponse.from(
            member,
            joinedClubs = resolveCurrentMemberUseCase.listJoinedClubs(member.userId),
            platformAdmin = resolveCurrentMemberUseCase.findPlatformAdmin(member.userId),
        )
    }

    private fun authenticatedWithoutMembership(
        email: String?,
        knownUserId: UUID? = null,
    ): AuthMemberResponse {
        val resolvedEmail = email ?: return AuthMemberResponse.anonymous(null)
        val userId =
            knownUserId ?: resolveCurrentMemberUseCase.findUserIdByEmail(resolvedEmail)
                ?: return AuthMemberResponse.anonymous(email)
        return AuthMemberResponse.authenticatedUser(
            userId = userId,
            email = resolvedEmail,
            joinedClubs = resolveCurrentMemberUseCase.listJoinedClubs(userId),
            platformAdmin = resolveCurrentMemberUseCase.findPlatformAdmin(userId),
        )
    }
}
