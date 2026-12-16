package com.readmates.browse.application.service

import com.readmates.browse.application.GuestBrowseInvalidCursorException
import com.readmates.browse.application.model.GuestArchiveDetailResult
import com.readmates.browse.application.model.GuestArchiveSessionResult
import com.readmates.browse.application.model.GuestBrowseNavigationResult
import com.readmates.browse.application.model.GuestBrowseShellResult
import com.readmates.browse.application.model.GuestCurrentSessionResult
import com.readmates.browse.application.model.GuestNoteFeedCursor
import com.readmates.browse.application.model.GuestNoteFeedResult
import com.readmates.browse.application.model.GuestNoteSessionResult
import com.readmates.browse.application.model.GuestRecordCursor
import com.readmates.browse.application.model.GuestUpcomingSessionCursor
import com.readmates.browse.application.model.GuestUpcomingSessionResult
import com.readmates.browse.application.port.out.LoadGuestRecordBrowsePort
import com.readmates.browse.application.port.out.LoadGuestSessionBrowsePort
import com.readmates.shared.paging.CursorCodec
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test

class GuestBrowseQueryServiceTest {
    @Test
    fun `upcoming defaults to twenty items and emits a club scoped cursor`() {
        val port = FakeGuestSessionBrowsePort(upcoming = upcomingRows(21))
        val service = GuestBrowseQueryService(port, FakeGuestRecordBrowsePort())

        val page = requireNotNull(service.listUpcomingSessions("guest-test", requestedLimit = null, rawCursor = null))

        assertThat(page.items).hasSize(20)
        assertThat(page.items.first().sessionNumber).isEqualTo(1)
        assertThat(page.items.last().sessionNumber).isEqualTo(20)
        assertThat(CursorCodec.decodeStrict(page.nextCursor))
            .containsExactlyInAnyOrderEntriesOf(
                mapOf(
                    "clubSlug" to "guest-test",
                    "date" to "2026-08-20",
                    "startTime" to "19:30:00",
                    "sessionId" to sessionId(20),
                ),
            )
    }

    @Test
    fun `upcoming accepts the maximum limit of fifty`() {
        val port = FakeGuestSessionBrowsePort(upcoming = upcomingRows(51))
        val service = GuestBrowseQueryService(port, FakeGuestRecordBrowsePort())

        val page = requireNotNull(service.listUpcomingSessions("guest-test", requestedLimit = 50, rawCursor = null))

        assertThat(page.items).hasSize(50)
        assertThat(page.nextCursor).isNotNull()
    }

    @Test
    fun `upcoming rejects a requested limit above fifty`() {
        val service = GuestBrowseQueryService(FakeGuestSessionBrowsePort(), FakeGuestRecordBrowsePort())

        assertThatThrownBy {
            service.listUpcomingSessions("guest-test", requestedLimit = 51, rawCursor = null)
        }.isInstanceOf(IllegalArgumentException::class.java)
    }

    @Test
    fun `upcoming rejects malformed and cross club cursors`() {
        val service = GuestBrowseQueryService(FakeGuestSessionBrowsePort(), FakeGuestRecordBrowsePort())
        val crossClubCursor =
            CursorCodec.encode(
                mapOf(
                    "clubSlug" to "other-club",
                    "date" to "2026-08-20",
                    "startTime" to "19:30:00",
                    "sessionId" to sessionId(20),
                ),
            )

        assertThatThrownBy {
            service.listUpcomingSessions("guest-test", requestedLimit = null, rawCursor = "not-a-cursor")
        }.isInstanceOf(GuestBrowseInvalidCursorException::class.java)
        assertThatThrownBy {
            service.listUpcomingSessions("guest-test", requestedLimit = null, rawCursor = crossClubCursor)
        }.isInstanceOf(GuestBrowseInvalidCursorException::class.java)
    }

    @Test
    fun `hidden club short circuits current and upcoming reads`() {
        val port = FakeGuestSessionBrowsePort(shell = null)
        val service = GuestBrowseQueryService(port, FakeGuestRecordBrowsePort())

        assertThat(service.getCurrentSession("hidden-club")).isNull()
        assertThat(service.listUpcomingSessions("hidden-club", null, null)).isNull()
    }

    @Test
    fun `archive uses the shared max limit and emits a club scoped record cursor`() {
        val rows =
            (1..21).map { number ->
                GuestArchiveSessionResult(
                    sessionId = sessionId(number),
                    sessionNumber = number,
                    title = "$number 회차",
                    bookTitle = "$number 번째 책",
                    bookAuthor = "테스트 저자",
                    bookImageUrl = null,
                    date = "2026-08-20",
                    attendance = 1,
                    total = 2,
                    state = "PUBLISHED",
                    summaryExcerpt = null,
                )
            }
        val service =
            GuestBrowseQueryService(
                FakeGuestSessionBrowsePort(),
                FakeGuestRecordBrowsePort(archive = rows),
            )

        val page = requireNotNull(service.listArchiveSessions("guest-test", null, null))

        assertThat(page.items).hasSize(20)
        assertThat(CursorCodec.decodeStrict(page.nextCursor))
            .containsExactlyInAnyOrderEntriesOf(
                mapOf(
                    "clubSlug" to "guest-test",
                    "sessionNumber" to "20",
                    "sessionId" to sessionId(20),
                ),
            )
    }

    @Test
    fun `notes feed binds the selected session into its cursor scope`() {
        val selectedSessionId = sessionId(3)
        val rows = noteFeedRows(21, selectedSessionId, sessionNumber = 3)
        val recordPort = FakeGuestRecordBrowsePort(notesFeed = rows)
        val service = GuestBrowseQueryService(FakeGuestSessionBrowsePort(), recordPort)

        val page = requireNotNull(service.listNotesFeed("guest-test", selectedSessionId, null, null))

        assertThat(page.items).hasSize(20)
        assertThat(recordPort.requestedNoteSessionIds).containsExactly(selectedSessionId)
        assertThat(CursorCodec.decodeStrict(page.nextCursor))
            .containsExactlyInAnyOrderEntriesOf(
                mapOf(
                    "clubSlug" to "guest-test",
                    "feedSessionId" to selectedSessionId,
                    "sessionNumber" to "3",
                    "createdAt" to rows[19].createdAt,
                    "sourceOrder" to rows[19].sourceOrder.toString(),
                    "itemOrder" to rows[19].itemOrder.toString(),
                    "itemId" to rows[19].itemId,
                ),
            )

        assertThatThrownBy {
            service.listNotesFeed("guest-test", sessionId(4), null, page.nextCursor)
        }.isInstanceOf(GuestBrowseInvalidCursorException::class.java)
    }

    @Test
    fun `notes feed rejects a malformed selected session before reading records`() {
        val recordPort = FakeGuestRecordBrowsePort()
        val service = GuestBrowseQueryService(FakeGuestSessionBrowsePort(), recordPort)

        assertThatThrownBy {
            service.listNotesFeed("guest-test", "not-a-uuid", null, null)
        }.isInstanceOf(GuestBrowseInvalidCursorException::class.java)
        assertThat(recordPort.requestedNoteSessionIds).isEmpty()
    }

    private class FakeGuestSessionBrowsePort(
        private val shell: GuestBrowseShellResult? = sampleShell(),
        private val current: GuestCurrentSessionResult? = null,
        private val upcoming: List<GuestUpcomingSessionResult> = emptyList(),
    ) : LoadGuestSessionBrowsePort {
        override fun loadShell(clubSlug: String): GuestBrowseShellResult? = shell

        override fun loadCurrentSession(clubSlug: String): GuestCurrentSessionResult? = current

        override fun loadUpcomingSessions(
            clubSlug: String,
            cursor: GuestUpcomingSessionCursor?,
            limit: Int,
        ): List<GuestUpcomingSessionResult> = upcoming.take(limit)
    }

    private class FakeGuestRecordBrowsePort(
        private val archive: List<GuestArchiveSessionResult> = emptyList(),
        private val notesFeed: List<GuestNoteFeedResult> = emptyList(),
    ) : LoadGuestRecordBrowsePort {
        val requestedNoteSessionIds = mutableListOf<String?>()

        override fun loadNoteSessions(
            clubSlug: String,
            cursor: GuestRecordCursor?,
            limit: Int,
        ): List<GuestNoteSessionResult> = emptyList()

        override fun loadNotesFeed(
            clubSlug: String,
            sessionId: String?,
            cursor: GuestNoteFeedCursor?,
            limit: Int,
        ): List<GuestNoteFeedResult> {
            requestedNoteSessionIds += sessionId
            return notesFeed.take(limit)
        }

        override fun loadArchiveSessions(
            clubSlug: String,
            cursor: GuestRecordCursor?,
            limit: Int,
        ): List<GuestArchiveSessionResult> = archive.take(limit)

        override fun loadArchiveDetail(
            clubSlug: String,
            sessionId: String,
        ): GuestArchiveDetailResult? = null
    }

    private companion object {
        fun sampleShell() =
            GuestBrowseShellResult(
                clubName = "게스트 테스트 클럽",
                tagline = "함께 읽는 테스트",
                navigation = GuestBrowseNavigationResult(),
            )

        fun upcomingRows(count: Int): List<GuestUpcomingSessionResult> =
            (1..count).map { number ->
                GuestUpcomingSessionResult(
                    sessionId = sessionId(number),
                    sessionNumber = number,
                    title = "$number 회차",
                    bookTitle = "$number 번째 책",
                    bookAuthor = "테스트 저자",
                    bookLink = null,
                    bookImageUrl = null,
                    date = "2026-08-20",
                    startTime = "19:30:00",
                    endTime = "21:30:00",
                    questionDeadlineAt = "2026-08-19T18:00:00",
                    state = "DRAFT",
                )
            }

        fun sessionId(number: Int): String = "00000000-0000-0000-0000-${number.toString().padStart(12, '0')}"

        fun noteFeedRows(
            count: Int,
            selectedSessionId: String,
            sessionNumber: Int,
        ): List<GuestNoteFeedResult> =
            (1..count).map { number ->
                GuestNoteFeedResult(
                    itemId = sessionId(100 + number),
                    createdAt = "2026-08-04T10:${number.toString().padStart(2, '0')}:00.000000Z",
                    sourceOrder = 10,
                    itemOrder = number,
                    sessionId = selectedSessionId,
                    sessionNumber = sessionNumber,
                    bookTitle = "선택한 책",
                    date = "2026-08-04",
                    authorName = "게스트 멤버",
                    authorShortName = "게스트",
                    avatarKey = "book",
                    kind = "QUESTION",
                    text = "$number 번째 질문",
                )
            }
    }
}
