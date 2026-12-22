package com.readmates.sessionimport.application.service

import com.readmates.feedback.application.FeedbackDocumentParser
import com.readmates.session.application.HostSessionNotFoundException
import com.readmates.sessionimport.application.model.SESSION_IMPORT_FORMAT
import com.readmates.sessionimport.application.model.SessionImportCommand
import com.readmates.sessionimport.application.model.SessionImportFeedbackDocumentCommand
import com.readmates.sessionimport.application.model.SessionImportFeedbackDocumentPreview
import com.readmates.sessionimport.application.model.SessionImportIssue
import com.readmates.sessionimport.application.model.SessionImportPreviewResult
import com.readmates.sessionimport.application.model.SessionImportPublicationCommand
import com.readmates.sessionimport.application.model.SessionImportPublicationPreview
import com.readmates.sessionimport.application.model.SessionImportRecordCommand
import com.readmates.sessionimport.application.model.SessionImportRecordPreview
import com.readmates.sessionimport.application.model.SessionImportSessionCommand
import com.readmates.sessionimport.application.model.SessionImportSessionPreview
import com.readmates.sessionimport.application.model.SessionImportTarget
import com.readmates.sessionimport.application.port.`in`.PreviewSessionImportUseCase
import com.readmates.sessionimport.application.port.`in`.ValidateSessionImportUseCase
import com.readmates.sessionimport.application.port.out.SessionImportRecordReplacement
import com.readmates.sessionimport.application.port.out.SessionImportWritePort
import com.readmates.sessionrecord.application.model.SessionRecordDraftSource
import com.readmates.sessionrecord.application.model.SessionRecordVisibility
import com.readmates.sessionrecord.application.port.out.ReplaceSessionRecordContentPort
import com.readmates.sessionrecord.application.port.out.SessionRecordContentReplacement
import com.readmates.sessionrecord.application.port.out.SessionRecordContentReplacementResult
import com.readmates.shared.cache.ReadCacheInvalidationPort
import com.readmates.shared.security.AccessDeniedException
import com.readmates.shared.security.AuthenticatedClubActor
import org.springframework.stereotype.Service

private fun isSafeFeedbackFileName(fileName: String): Boolean {
    val trimmed = fileName.trim()
    return trimmed.isNotBlank() &&
        !trimmed.contains('/') &&
        !trimmed.contains('\\') &&
        (trimmed.endsWith(".md") || trimmed.endsWith(".txt"))
}

private fun requireHost(host: AuthenticatedClubActor) {
    if (!host.isHost) {
        throw AccessDeniedException("Host role required")
    }
}

@Service
@Suppress("TooManyFunctions")
class SessionImportService(
    private val writePort: SessionImportWritePort,
    private val cacheInvalidation: ReadCacheInvalidationPort = ReadCacheInvalidationPort.Noop(),
) : PreviewSessionImportUseCase,
    ValidateSessionImportUseCase,
    ReplaceSessionRecordContentPort {
    private val parser = FeedbackDocumentParser()

    override fun preview(command: SessionImportCommand): SessionImportPreviewResult {
        requireHost(command.host)
        val target = writePort.loadTarget(command.host, command.sessionId) ?: throw HostSessionNotFoundException()
        return validateAgainstTarget(command, target)
    }

    override fun validate(
        command: SessionImportCommand,
        trustedAuthorBindings: Map<String, java.util.UUID>,
        historicalAuthorBindings: Map<String, java.util.UUID>,
        trustAuthorDisplayNames: Boolean,
    ): SessionImportPreviewResult {
        requireHost(command.host)
        val target = writePort.loadTarget(command.host, command.sessionId) ?: throw HostSessionNotFoundException()
        return validateAgainstTarget(
            command,
            target,
            trustedAuthorBindings,
            historicalAuthorBindings,
            trustAuthorDisplayNames,
        )
    }

    override fun replace(input: SessionRecordContentReplacement): SessionRecordContentReplacementResult {
        val command = input.toImportCommand()
        requireHost(command.host)
        val target = writePort.loadTarget(command.host, command.sessionId) ?: throw HostSessionNotFoundException()
        val preview =
            validateAgainstTarget(
                command,
                target,
                input.trustedAuthorBindings,
                input.historicalAuthorBindings,
                trustAuthorDisplayNames = input.source == SessionRecordDraftSource.AI_GENERATED,
            )
        val feedbackTitle = preview.feedbackDocument.title
        if (!preview.valid || feedbackTitle == null) return SessionRecordContentReplacementResult.Invalid
        val canonicalSnapshot = command.toCanonicalSnapshot(preview)

        writePort.replaceRecords(
            SessionImportRecordReplacement(
                host = command.host,
                sessionId = command.sessionId,
                visibility = command.recordVisibility,
                publicationSummary = preview.publication.summary,
                highlights = preview.highlights,
                oneLineReviews = preview.oneLineReviews,
                feedbackDocument = command.feedbackDocument,
                feedbackTitle = feedbackTitle,
            ),
        )
        cacheInvalidation.evictClubContentAfterCommit(command.host.clubId)

        return SessionRecordContentReplacementResult.Applied(canonicalSnapshot)
    }

    private fun validateAgainstTarget(
        command: SessionImportCommand,
        target: SessionImportTarget,
        trustedAuthorBindings: Map<String, java.util.UUID> = emptyMap(),
        historicalAuthorBindings: Map<String, java.util.UUID> = emptyMap(),
        trustAuthorDisplayNames: Boolean = false,
    ): SessionImportPreviewResult {
        val issues = mutableListOf<SessionImportIssue>()
        validateSessionMetadata(command, target, issues)
        validateImportContent(command, issues)

        val highlights =
            command.highlights.map {
                matchRecord(
                    it.authorName,
                    it.text,
                    target,
                    issues,
                    "HIGHLIGHT_AUTHOR_NOT_FOUND",
                    trustedAuthorBindings,
                    historicalAuthorBindings,
                    trustAuthorDisplayNames,
                )
            }
        val oneLineReviews =
            command.oneLineReviews.map {
                matchRecord(
                    it.authorName,
                    it.text,
                    target,
                    issues,
                    "ONE_LINE_AUTHOR_NOT_FOUND",
                    trustedAuthorBindings,
                    historicalAuthorBindings,
                    trustAuthorDisplayNames,
                )
            }
        validateOneLineReviewAuthors(command, issues)

        val parsedFeedback =
            parseFeedbackDocument(command.feedbackDocument.markdown, issues)

        return SessionImportPreviewResult(
            valid = issues.isEmpty(),
            session =
                SessionImportSessionPreview(
                    command.session.number,
                    command.session.bookTitle,
                    command.session.meetingDate.toString(),
                ),
            publication = SessionImportPublicationPreview(command.publication.summary.trim()),
            highlights = highlights,
            oneLineReviews = oneLineReviews,
            feedbackDocument =
                SessionImportFeedbackDocumentPreview(
                    command.feedbackDocument.fileName.trim(),
                    parsedFeedback?.title,
                    parsedFeedback != null,
                ),
            issues = issues,
        )
    }

    private fun validateSessionMetadata(
        command: SessionImportCommand,
        target: SessionImportTarget,
        issues: MutableList<SessionImportIssue>,
    ) {
        if (command.format != SESSION_IMPORT_FORMAT) {
            issues += SessionImportIssue("INVALID_FORMAT", "이 파일은 readmates-session-import:v1 형식이 아닙니다.")
        }
        if (command.recordVisibility == SessionRecordVisibility.MEMBER_ONLY && target.state !in setOf("CLOSED", "PUBLISHED")) {
            issues += SessionImportIssue("SESSION_NOT_CLOSED", "정식 멤버 전용 기록은 모임을 마친 뒤 반영할 수 있습니다.")
        }
        if (command.recordVisibility == SessionRecordVisibility.HOST_ONLY) {
            issues += SessionImportIssue("HOST_ONLY_VISIBILITY", "호스트 전용에서는 기록을 가져올 수 없습니다. 정식 멤버만 또는 게스트 공개를 선택하세요.")
        }
        if (command.session.number != target.sessionNumber) {
            issues +=
                SessionImportIssue(
                    "SESSION_NUMBER_MISMATCH",
                    "${command.session.number}회차 파일인데 현재 화면은 ${target.sessionNumber}회차입니다.",
                )
        }
        if (command.session.bookTitle.trim() != target.bookTitle) {
            issues += SessionImportIssue("BOOK_TITLE_MISMATCH", "책 제목이 현재 세션과 일치하지 않습니다.")
        }
        if (!command.session.meetingDate.isEqual(target.meetingDate)) {
            issues += SessionImportIssue("MEETING_DATE_MISMATCH", "모임 날짜가 현재 세션과 일치하지 않습니다.")
        }
    }

    private fun validateImportContent(
        command: SessionImportCommand,
        issues: MutableList<SessionImportIssue>,
    ) {
        if (command.publication.summary.isBlank()) {
            issues += SessionImportIssue("SUMMARY_REQUIRED", "공개 요약을 입력해 주세요.")
        }
        if (command.highlights.isEmpty() || command.highlights.size > MAX_HIGHLIGHT_COUNT) {
            issues += SessionImportIssue("HIGHLIGHT_COUNT_INVALID", "하이라이트는 1개 이상 6개 이하로 입력해 주세요.")
        }
        if (command.oneLineReviews.isEmpty()) {
            issues += SessionImportIssue("ONE_LINE_REVIEW_REQUIRED", "한줄평을 1개 이상 입력해 주세요.")
        }
        if (!isSafeFeedbackFileName(command.feedbackDocument.fileName)) {
            issues += SessionImportIssue("INVALID_FEEDBACK_FILE_NAME", "피드백 문서 파일 이름은 .md 또는 .txt 파일이어야 합니다.")
        }
    }

    private fun validateOneLineReviewAuthors(
        command: SessionImportCommand,
        issues: MutableList<SessionImportIssue>,
    ) {
        command.oneLineReviews
            .groupBy { it.authorName.trim() }
            .filterValues { it.size > 1 }
            .keys
            .forEach { authorName ->
                issues += SessionImportIssue("DUPLICATE_ONE_LINE_AUTHOR", "한줄평 작성자 '$authorName'가 중복되었습니다.")
            }
    }

    private fun parseFeedbackDocument(
        markdown: String,
        issues: MutableList<SessionImportIssue>,
    ) = runCatching { parser.parse(markdown) }
        .getOrElse {
            issues += SessionImportIssue("INVALID_FEEDBACK_DOCUMENT", "피드백 문서가 ReadMates 피드백 템플릿 형식이 아닙니다.")
            null
        }

    private fun matchRecord(
        authorName: String,
        text: String,
        target: SessionImportTarget,
        issues: MutableList<SessionImportIssue>,
        issueCode: String,
        trustedAuthorBindings: Map<String, java.util.UUID>,
        historicalAuthorBindings: Map<String, java.util.UUID>,
        trustAuthorDisplayNames: Boolean,
    ): SessionImportRecordPreview {
        val trimmedAuthorName = authorName.trim()
        val trimmedText = text.trim()
        val trustedMembershipId = trustedAuthorBindings[trimmedAuthorName]
        val attendee =
            if (trustedAuthorBindings.isEmpty()) {
                target.attendees.firstOrNull { it.active && it.displayName == trimmedAuthorName }
            } else {
                target.attendees.firstOrNull {
                    it.membershipId == trustedMembershipId &&
                        (
                            historicalAuthorBindings[trimmedAuthorName] == trustedMembershipId ||
                                (
                                    it.active &&
                                        (trustAuthorDisplayNames || it.displayName == trimmedAuthorName)
                                )
                        )
                }
            }
        if (trimmedText.isBlank()) {
            issues += SessionImportIssue("RECORD_TEXT_REQUIRED", "기록 문구가 비어 있습니다.")
        }
        if (attendee == null) {
            issues += SessionImportIssue(issueCode, "작성자 '$trimmedAuthorName'를 이 회차 참석자에서 찾을 수 없습니다.")
        }
        return SessionImportRecordPreview(
            trimmedAuthorName,
            trimmedText,
            attendee != null,
            attendee?.membershipId?.toString(),
        )
    }

    private companion object {
        private const val MAX_HIGHLIGHT_COUNT = 6
    }
}

private fun SessionRecordContentReplacement.toImportCommand() =
    SessionImportCommand(
        host = host,
        sessionId = sessionId,
        recordVisibility = snapshot.visibility,
        format = SESSION_IMPORT_FORMAT,
        session = SessionImportSessionCommand(sessionNumber, bookTitle, meetingDate),
        publication = SessionImportPublicationCommand(snapshot.publicationSummary),
        highlights = snapshot.highlights.map { SessionImportRecordCommand(it.authorDisplayName, it.text) },
        oneLineReviews = snapshot.oneLineReviews.map { SessionImportRecordCommand(it.authorDisplayName, it.text) },
        feedbackDocument =
            SessionImportFeedbackDocumentCommand(
                snapshot.feedbackDocument.fileName,
                snapshot.feedbackDocument.markdown,
            ),
    )
