package com.readmates.session.application

import com.readmates.shared.security.AccessDeniedException
import com.readmates.shared.security.CurrentMember

internal fun requireHost(member: CurrentMember) {
    if (!member.isHost) {
        throw AccessDeniedException("Host role required")
    }
}

class PreparationConflictException : RuntimeException("Preparation has changed")

class CurrentSessionNotOpenException : RuntimeException("No open current session")

class OpenSessionAlreadyExistsException : RuntimeException("Open session already exists")

class HostSessionNotFoundException : RuntimeException("Host session not found")

class HostSessionParticipantNotFoundException : RuntimeException("Host session participant not found")

class HostSessionDeletionNotAllowedException : RuntimeException("Only open sessions can be deleted")

class HostSessionDeletionHistoryExistsException :
    RuntimeException("Sessions with immutable record or notification decision history cannot be deleted")

class HostSessionRecordStagingRequiredException :
    RuntimeException("Closed and published session records must be changed through a staged draft")

class HostSessionOpenNotAllowedException : RuntimeException("Only draft sessions can be opened")

class HostSessionCloseNotAllowedException : RuntimeException("Only open sessions can be closed")

class HostSessionPublishNotAllowedException :
    RuntimeException(
        "Only closed sessions with member-visible publication can be published",
    )

class InvalidMembershipIdException : RuntimeException("Invalid membership id")

class InvalidSessionScheduleException : RuntimeException("Session end time must be after start time")

class InvalidQuestionSetException : RuntimeException("Questions must include up to 5 non-empty items")

class InvalidSessionExposureException : RuntimeException("Session exposure is invalid for its lifecycle state")

class InvalidHostSessionCursorException : RuntimeException("Invalid host session cursor")
