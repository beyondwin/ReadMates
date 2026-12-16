package com.readmates.session.adapter.out.persistence

import com.readmates.auth.domain.BookClubAvatarKey
import com.readmates.session.application.BoardHighlight
import com.readmates.session.application.BoardLongReview
import com.readmates.session.application.BoardOneLineReview
import com.readmates.session.application.CurrentSessionBoard
import com.readmates.session.application.CurrentSessionCheckin
import com.readmates.session.application.CurrentSessionDetail
import com.readmates.session.application.CurrentSessionLongReview
import com.readmates.session.application.CurrentSessionNotOpenException
import com.readmates.session.application.CurrentSessionOneLineReview
import com.readmates.session.application.CurrentSessionPayload
import com.readmates.session.application.CurrentSessionQuestion
import com.readmates.session.application.SessionAttendee
import com.readmates.session.application.port.out.LoadCurrentSessionPort
import com.readmates.shared.db.dbString
import com.readmates.shared.db.utcOffsetDateTime
import com.readmates.shared.db.uuid
import com.readmates.shared.security.CurrentMember
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository
import java.sql.ResultSet
import java.time.LocalDate
import java.time.LocalTime
import java.util.UUID

@Repository
class JdbcCurrentSessionAdapter(
    private val jdbcTemplate: JdbcTemplate,
) : LoadCurrentSessionPort {
    override fun loadCurrentSession(member: CurrentMember): CurrentSessionPayload {
        val session =
            jdbcTemplate
                .query(
                    """
                    select
                      id,
                      number,
                      title,
                      book_title,
                      book_author,
                      book_link,
                      book_image_url,
                      session_date,
                      start_time,
                      end_time,
                      location_label,
                      meeting_url,
                      meeting_passcode,
                      question_deadline_at
                    from sessions
                    where club_id = ?
                      and state = 'OPEN'
                    order by number desc
                    limit 1
                    """.trimIndent(),
                    { resultSet, _ -> resultSet.toCurrentSessionDetail(member, jdbcTemplate) },
                    member.clubId.dbString(),
                ).firstOrNull() ?: return CurrentSessionPayload(null)

        val sessionId = UUID.fromString(session.sessionId)
        return CurrentSessionPayload(
            currentSession = session.copy(attendees = findAttendees(jdbcTemplate, sessionId, member.clubId)),
        )
    }

    fun findOpenSessionId(clubId: UUID): UUID =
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
            ).firstOrNull() ?: throw CurrentSessionNotOpenException()

    private fun findAttendees(
        jdbcTemplate: JdbcTemplate,
        sessionId: UUID,
        clubId: UUID,
    ): List<SessionAttendee> =
        jdbcTemplate.query(
            """
            select
              memberships.id as membership_id,
              case when memberships.status = 'LEFT' then '탈퇴한 멤버' else coalesce(memberships.short_name, users.name) end as display_name,
              case when memberships.status = 'LEFT' then '탈퇴한 멤버' else users.name end as account_name,
              memberships.avatar_key as attendee_avatar_key,
              memberships.status as attendee_membership_status,
              memberships.role,
              session_participants.rsvp_status,
              session_participants.attendance_status,
              session_participants.participation_status
            from session_participants
            join memberships on memberships.id = session_participants.membership_id
            join users on users.id = memberships.user_id
            where session_participants.session_id = ?
              and session_participants.club_id = ?
              and session_participants.participation_status = 'ACTIVE'
            order by
              case when memberships.role = 'HOST' then 0 else 1 end,
              users.name
            """.trimIndent(),
            { resultSet, _ ->
                SessionAttendee(
                    membershipId = resultSet.uuid("membership_id").toString(),
                    displayName = resultSet.getString("display_name"),
                    accountName = resultSet.getString("account_name"),
                    avatarKey = resultSet.presentationAvatarKey("attendee_avatar_key", "attendee_membership_status"),
                    role = resultSet.getString("role"),
                    rsvpStatus = resultSet.getString("rsvp_status"),
                    attendanceStatus = resultSet.getString("attendance_status"),
                    participationStatus = resultSet.getString("participation_status"),
                )
            },
            sessionId.dbString(),
            clubId.dbString(),
        )

    private fun findMyCheckin(
        jdbcTemplate: JdbcTemplate,
        sessionId: UUID,
        member: CurrentMember,
    ): CurrentSessionCheckin? =
        jdbcTemplate
            .query(
                """
                select reading_progress
                from reading_checkins
                where reading_checkins.session_id = ?
                  and reading_checkins.club_id = ?
                  and membership_id = ?
                  and exists (
                    select 1
                    from session_participants
                    where session_participants.session_id = reading_checkins.session_id
                      and session_participants.club_id = reading_checkins.club_id
                      and session_participants.membership_id = reading_checkins.membership_id
                      and session_participants.participation_status = 'ACTIVE'
                  )
                """.trimIndent(),
                { resultSet, _ ->
                    CurrentSessionCheckin(
                        readingProgress = resultSet.getInt("reading_progress"),
                    )
                },
                sessionId.dbString(),
                member.clubId.dbString(),
                member.membershipId.dbString(),
            ).firstOrNull()

    private fun findQuestions(
        jdbcTemplate: JdbcTemplate,
        sessionId: UUID,
        clubId: UUID,
        membershipId: UUID? = null,
        includeIdentity: Boolean,
    ): List<CurrentSessionQuestion> {
        val membershipFilter = if (membershipId == null) "" else "and questions.membership_id = ?"
        val args = mutableListOf<Any>(sessionId.dbString(), clubId.dbString())
        if (membershipId != null) {
            args.add(membershipId.dbString())
        }

        return jdbcTemplate.query(
            """
            select
              questions.id,
              questions.question_version,
              questions.priority,
              questions.text,
              questions.draft_thought,
              case when memberships.status = 'LEFT' then '탈퇴한 멤버' else coalesce(memberships.short_name, users.name) end as author_name,
              case when memberships.status = 'LEFT' then '탈퇴한 멤버' else coalesce(memberships.short_name, users.name) end as author_short_name,
              memberships.avatar_key as question_author_avatar_key,
              memberships.status as question_author_membership_status
            from questions
            join memberships on memberships.id = questions.membership_id
              and memberships.club_id = questions.club_id
            join users on users.id = memberships.user_id
            join session_participants on session_participants.session_id = questions.session_id
              and session_participants.club_id = questions.club_id
              and session_participants.membership_id = questions.membership_id
              and session_participants.participation_status = 'ACTIVE'
            where questions.session_id = ?
              and questions.club_id = ?
              $membershipFilter
            order by questions.priority, questions.created_at, users.name
            """.trimIndent(),
            { resultSet, _ ->
                CurrentSessionQuestion(
                    questionId = if (includeIdentity) resultSet.getString("id") else null,
                    questionVersion = if (includeIdentity) resultSet.getLong("question_version") else null,
                    priority = resultSet.getInt("priority"),
                    text = resultSet.getString("text"),
                    draftThought = resultSet.getString("draft_thought"),
                    authorName = resultSet.getString("author_name"),
                    authorShortName = resultSet.getString("author_short_name"),
                    avatarKey =
                        resultSet.presentationAvatarKey(
                            "question_author_avatar_key",
                            "question_author_membership_status",
                        ),
                )
            },
            *args.toTypedArray(),
        )
    }

    private fun findMyOneLineReview(
        jdbcTemplate: JdbcTemplate,
        sessionId: UUID,
        member: CurrentMember,
    ): CurrentSessionOneLineReview? =
        jdbcTemplate
            .query(
                """
                select
                  one_line_reviews.text,
                  memberships.avatar_key as one_line_review_author_avatar_key
                from one_line_reviews
                left join memberships on memberships.id = one_line_reviews.membership_id
                  and memberships.club_id = one_line_reviews.club_id
                where one_line_reviews.session_id = ?
                  and one_line_reviews.club_id = ?
                  and membership_id = ?
                  and exists (
                    select 1
                    from session_participants
                    where session_participants.session_id = one_line_reviews.session_id
                      and session_participants.club_id = one_line_reviews.club_id
                      and session_participants.membership_id = one_line_reviews.membership_id
                      and session_participants.participation_status = 'ACTIVE'
                  )
                """.trimIndent(),
                { resultSet, _ ->
                    CurrentSessionOneLineReview(
                        text = resultSet.getString("text"),
                        avatarKey =
                            resultSet.getString("one_line_review_author_avatar_key")
                                ?: BookClubAvatarKey.fallback.wireValue,
                    )
                },
                sessionId.dbString(),
                member.clubId.dbString(),
                member.membershipId.dbString(),
            ).firstOrNull()

    private fun findMyLongReview(
        jdbcTemplate: JdbcTemplate,
        sessionId: UUID,
        member: CurrentMember,
    ): CurrentSessionLongReview? =
        jdbcTemplate
            .query(
                """
                select
                  long_reviews.body,
                  memberships.avatar_key as long_review_author_avatar_key
                from long_reviews
                left join memberships on memberships.id = long_reviews.membership_id
                  and memberships.club_id = long_reviews.club_id
                where long_reviews.session_id = ?
                  and long_reviews.club_id = ?
                  and membership_id = ?
                  and exists (
                    select 1
                    from session_participants
                    where session_participants.session_id = long_reviews.session_id
                      and session_participants.club_id = long_reviews.club_id
                      and session_participants.membership_id = long_reviews.membership_id
                      and session_participants.participation_status = 'ACTIVE'
                  )
                """.trimIndent(),
                { resultSet, _ ->
                    CurrentSessionLongReview(
                        body = resultSet.getString("body"),
                        avatarKey =
                            resultSet.getString("long_review_author_avatar_key")
                                ?: BookClubAvatarKey.fallback.wireValue,
                    )
                },
                sessionId.dbString(),
                member.clubId.dbString(),
                member.membershipId.dbString(),
            ).firstOrNull()

    override fun loadOneLineReviews(
        member: CurrentMember,
        sessionId: UUID,
    ): List<BoardOneLineReview>? {
        // A permitted empty board has a requester row with no matching review.
        val rows =
            jdbcTemplate.query(
                """
                select shared_lines.text, shared_lines.author_name, shared_lines.avatar_key, shared_lines.membership_id = reader.id as mine
                from sessions s
                join session_participants participant on participant.session_id = s.id and participant.club_id = s.club_id
                  and participant.participation_status = 'ACTIVE'
                join memberships reader on reader.id = participant.membership_id and reader.club_id = s.club_id
                  and reader.status = 'ACTIVE'
                left join (
                  select r.club_id, r.session_id, r.membership_id, r.id, r.created_at, r.text,
                         coalesce(m.short_name, u.name) as author_name, m.avatar_key
                  from one_line_reviews r
                  join memberships m on m.id = r.membership_id and m.club_id = r.club_id and m.status = 'ACTIVE'
                  join users u on u.id = m.user_id
                  join session_participants author on author.membership_id = r.membership_id
                    and author.club_id = r.club_id and author.session_id = r.session_id
                    and author.participation_status = 'ACTIVE'
                  where r.visibility in ('SESSION', 'PUBLIC')
                ) shared_lines on shared_lines.club_id = s.club_id and shared_lines.session_id = s.id
                where s.id = ? and s.club_id = ? and s.state = 'OPEN' and reader.id = ?
                order by mine desc, shared_lines.created_at, shared_lines.id
                """.trimIndent(),
                { rs, _ ->
                    rs.getString("text")?.let { text ->
                        BoardOneLineReview(
                            authorName = rs.getString("author_name"),
                            avatarKey =
                                BookClubAvatarKey.fromWireValue(rs.getString("avatar_key"))?.wireValue
                                    ?: BookClubAvatarKey.fallback.wireValue,
                            mine = rs.getBoolean("mine"),
                            text = text,
                        )
                    }
                },
                sessionId.dbString(),
                member.clubId.dbString(),
                member.membershipId.dbString(),
            )
        return rows.takeIf { it.isNotEmpty() }?.filterNotNull()
    }

    private fun findBoardLongReviews(
        jdbcTemplate: JdbcTemplate,
        sessionId: UUID,
        member: CurrentMember,
    ): List<BoardLongReview> =
        jdbcTemplate.query(
            """
            select
              case when memberships.status = 'LEFT' then '탈퇴한 멤버' else coalesce(memberships.short_name, users.name) end as author_name,
              case when memberships.status = 'LEFT' then '탈퇴한 멤버' else coalesce(memberships.short_name, users.name) end as author_short_name,
              memberships.avatar_key as long_review_author_avatar_key,
              memberships.status as long_review_author_membership_status,
              long_reviews.body
            from long_reviews
            join memberships on memberships.id = long_reviews.membership_id
              and memberships.club_id = long_reviews.club_id
            join users on users.id = memberships.user_id
            join session_participants on session_participants.session_id = long_reviews.session_id
              and session_participants.club_id = long_reviews.club_id
              and session_participants.membership_id = long_reviews.membership_id
              and session_participants.participation_status = 'ACTIVE'
            where long_reviews.session_id = ?
              and long_reviews.club_id = ?
              and exists (
                select 1
                from session_participants requester_participants
                where requester_participants.session_id = long_reviews.session_id
                  and requester_participants.club_id = long_reviews.club_id
                  and requester_participants.membership_id = ?
                  and requester_participants.participation_status = 'ACTIVE'
              )
            order by long_reviews.created_at, users.name
            """.trimIndent(),
            { resultSet, _ ->
                BoardLongReview(
                    authorName = resultSet.getString("author_name"),
                    authorShortName = resultSet.getString("author_short_name"),
                    avatarKey =
                        resultSet.presentationAvatarKey(
                            "long_review_author_avatar_key",
                            "long_review_author_membership_status",
                        ),
                    body = resultSet.getString("body"),
                )
            },
            sessionId.dbString(),
            member.clubId.dbString(),
            member.membershipId.dbString(),
        )

    private fun findBoardHighlights(
        jdbcTemplate: JdbcTemplate,
        sessionId: UUID,
        clubId: UUID,
    ): List<BoardHighlight> =
        jdbcTemplate.query(
            """
            select highlights.text, highlights.sort_order
            from highlights
            left join session_participants on session_participants.session_id = highlights.session_id
              and session_participants.club_id = highlights.club_id
              and session_participants.membership_id = highlights.membership_id
            where highlights.session_id = ?
              and highlights.club_id = ?
              and (
                highlights.membership_id is null
                or session_participants.participation_status = 'ACTIVE'
              )
            order by highlights.sort_order, highlights.created_at
            """.trimIndent(),
            { resultSet, _ ->
                BoardHighlight(
                    text = resultSet.getString("text"),
                    sortOrder = resultSet.getInt("sort_order"),
                )
            },
            sessionId.dbString(),
            clubId.dbString(),
        )

    private fun ResultSet.toCurrentSessionDetail(
        member: CurrentMember,
        jdbcTemplate: JdbcTemplate,
    ): CurrentSessionDetail {
        val sessionId = uuid("id")
        val participation =
            jdbcTemplate
                .query(
                    """
                    select rsvp_status, question_submission_version
                    from session_participants
                    where session_id = ?
                      and membership_id = ?
                      and club_id = ?
                      and participation_status = 'ACTIVE'
                    """.trimIndent(),
                    { resultSet, _ -> resultSet.getString("rsvp_status") to resultSet.getLong("question_submission_version") },
                    sessionId.dbString(),
                    member.membershipId.dbString(),
                    member.clubId.dbString(),
                ).firstOrNull()

        return CurrentSessionDetail(
            sessionId = sessionId.toString(),
            sessionNumber = getInt("number"),
            title = getString("title"),
            bookTitle = getString("book_title"),
            bookAuthor = getString("book_author"),
            bookLink = getString("book_link"),
            bookImageUrl = getString("book_image_url"),
            date = getObject("session_date", LocalDate::class.java).toString(),
            startTime = getObject("start_time", LocalTime::class.java).toString(),
            endTime = getObject("end_time", LocalTime::class.java).toString(),
            locationLabel = getString("location_label"),
            meetingUrl = getString("meeting_url"),
            meetingPasscode = getString("meeting_passcode"),
            questionDeadlineAt = utcOffsetDateTime("question_deadline_at").toString(),
            myRsvpStatus = participation?.first ?: "NO_RESPONSE",
            questionSubmissionVersion = participation?.second?.takeIf { member.isActive },
            attendees = emptyList(),
            myCheckin = findMyCheckin(jdbcTemplate, sessionId, member),
            myQuestions = findQuestions(jdbcTemplate, sessionId, member.clubId, member.membershipId, member.isActive),
            myOneLineReview = findMyOneLineReview(jdbcTemplate, sessionId, member),
            myLongReview = findMyLongReview(jdbcTemplate, sessionId, member),
            board =
                CurrentSessionBoard(
                    questions = findQuestions(jdbcTemplate, sessionId, member.clubId, includeIdentity = member.isActive),
                    longReviews = findBoardLongReviews(jdbcTemplate, sessionId, member),
                ),
        )
    }
}

private fun ResultSet.presentationAvatarKey(
    avatarKeyColumn: String,
    membershipStatusColumn: String,
): String =
    if (getString(membershipStatusColumn) == "LEFT") {
        BookClubAvatarKey.fallback.wireValue
    } else {
        BookClubAvatarKey.fromWireValue(getString(avatarKeyColumn))?.wireValue
            ?: BookClubAvatarKey.fallback.wireValue
    }
