import { apiErrorFromResponse } from "@/shared/api/errors";
import {
  archiveSessionPageContractFixture,
  myArchiveQuestionPageContractFixture,
  myArchiveReviewPageContractFixture,
  feedbackDocumentListPageContractFixture,
} from "@/tests/unit/api-contract-fixtures";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MemberArchiveSessionDetailResponse } from "@/features/archive/api/archive-contracts";

const archiveApi = vi.hoisted(() => ({
  fetchArchiveSessions: vi.fn(),
  fetchMemberArchiveSession: vi.fn(),
  fetchMyArchiveQuestions: vi.fn(),
  fetchMyArchiveReviews: vi.fn(),
  fetchMyFeedbackDocuments: vi.fn(),
  fetchNotesFeed: vi.fn(),
}));

vi.mock("@/features/archive/api/archive-api", () => archiveApi);

import { fetchArchiveListQueryData, appendArchiveSurface, nextArchivePage, combineArchiveListPages, fetchMemberArchiveSessionQueryData, type ArchiveListQueryData } from "./archive-queries";

const session: MemberArchiveSessionDetailResponse = {
  sessionId: "session-7",
  sessionNumber: 7,
  title: "지난 모임",
  bookTitle: "기록 책",
  bookAuthor: "기록 작가",
  bookImageUrl: null,
  date: "2026-07-01",
  state: "CLOSED",
  locationLabel: "Room 7",
  attendance: 4,
  total: 5,
  myAttendanceStatus: "ATTENDED",
  isHost: false,
  publicSummary: "공개 요약",
  publicHighlights: [{ text: "작성자가 있는 문장", sortOrder: 1, authorName: "기존 작성자", authorShortName: "기존", avatarKey: "book" }],
  clubQuestions: [],
  clubOneLiners: [],
  publicOneLiners: [],
  myQuestions: [],
  myCheckin: null,
  myOneLineReview: null,
  myLongReview: null,
  feedbackDocument: { available: false, readable: false, lockedReason: "NOT_AVAILABLE", title: null, uploadedAt: null },
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("combineArchiveListPages", () => {
  it("keeps the other cursors while loading one tab and ignores repeated responses", async () => {
    const current = {
      sessions: { ...archiveSessionPageContractFixture, nextCursor: "sessions-next" },
      questions: { ...myArchiveQuestionPageContractFixture, nextCursor: "questions-next" },
      reviews: myArchiveReviewPageContractFixture,
      reports: feedbackDocumentListPageContractFixture,
    };
    const item = { ...current.questions.items[0], sessionId: "extra" };
    archiveApi.fetchMyArchiveQuestions.mockResolvedValue({ items: [item, item], nextCursor: "questions-next" });
    const next = await nextArchivePage({ clubSlug: "alpha" }, "questions", "questions-next");
    expect(archiveApi.fetchArchiveSessions).not.toHaveBeenCalled();
    expect(archiveApi.fetchMyFeedbackDocuments).not.toHaveBeenCalled();
    expect(archiveApi.fetchMyArchiveReviews).not.toHaveBeenCalled();
    const merged = appendArchiveSurface(current, "questions", "questions-next", next);
    expect(merged.questions.nextCursor).toBeNull();
    expect(merged.questions.items).toEqual([...current.questions.items, item]);
    expect(merged.sessions).toBe(current.sessions);
    expect(appendArchiveSurface(merged, "questions", "questions-next", next)).toBe(merged);
  });

  it("renders a repeated session once and stops pagination when the server repeats a cursor", () => {
    const page = {
      sessions: { items: [archiveSessionPageContractFixture.items[0]], nextCursor: "same" },
      questions: myArchiveQuestionPageContractFixture,
      reviews: myArchiveReviewPageContractFixture,
      reports: feedbackDocumentListPageContractFixture,
    };
    const combined = combineArchiveListPages([page, page]);
    expect(combined.sessions.items).toEqual(page.sessions.items);
    expect(combined.sessions.nextCursor).toBeNull();
  });

  it("appends next-page items per archive surface and keeps the trailing cursor", () => {
    const current: ArchiveListQueryData = {
      sessions: { items: [{ ...archiveSessionPageContractFixture.items[0], sessionId: "s1" }], nextCursor: "s2" },
      questions: myArchiveQuestionPageContractFixture,
      reviews: myArchiveReviewPageContractFixture,
      reports: feedbackDocumentListPageContractFixture,
    };
    const next: ArchiveListQueryData = {
      sessions: { items: [{ ...archiveSessionPageContractFixture.items[0], sessionId: "s2" }], nextCursor: null },
      questions: { items: [], nextCursor: null },
      reviews: { items: [], nextCursor: null },
      reports: { items: [], nextCursor: null },
    };

    const combined = combineArchiveListPages([current, next]);

    expect(combined.sessions.items.map((item) => item.sessionId)).toEqual(["s1", "s2"]);
    expect(combined.sessions.nextCursor).toBeNull();
    expect(combined.questions).toEqual(current.questions);
    expect(combined.reviews).toEqual(current.reviews);
    expect(combined.reports).toEqual(current.reports);
  });
});

describe("fetchMemberArchiveSessionQueryData", () => {
  it("does not derive public long reviews from one protected notes page", async () => {
    archiveApi.fetchMemberArchiveSession.mockResolvedValue(session);
    archiveApi.fetchNotesFeed.mockResolvedValue({
      items: Array.from({ length: 60 }, (_, index) => ({
          sessionId: "session-7",
          sessionNumber: 7,
          bookTitle: "기록 책",
          date: "2026-07-01",
          authorName: `서평 작성자 ${index + 1}`,
          authorShortName: `서평 ${index + 1}`,
          avatarKey: "turtle",
          kind: "LONG_REVIEW",
          text: `보호 피드의 서평 ${index + 1}`,
      })),
      nextCursor: "protected-notes-page-2",
    });

    const result = await fetchMemberArchiveSessionQueryData("session-7", { clubSlug: "reading-sai" });

    expect(result).not.toHaveProperty("clubLongReviews");
  });

  it("keeps protected session detail available when optional notes enrichment fails", async () => {
    archiveApi.fetchMemberArchiveSession.mockResolvedValue({
      ...session,
      publicHighlights: [{ ...session.publicHighlights[0], authorName: null, authorShortName: null }],
    });
    archiveApi.fetchNotesFeed.mockRejectedValue(new Error("notes unavailable"));

    await expect(fetchMemberArchiveSessionQueryData("session-7")).resolves.toMatchObject({
      sessionId: "session-7",
    });
  });
});

it.each([[403, "forbidden"], [503, "temporary"]] as const)("isolates feedback %i from the other archive tabs", async (status, unavailable) => {
  archiveApi.fetchArchiveSessions.mockResolvedValue(archiveSessionPageContractFixture);
  archiveApi.fetchMyArchiveQuestions.mockResolvedValue(myArchiveQuestionPageContractFixture);
  archiveApi.fetchMyArchiveReviews.mockResolvedValue(myArchiveReviewPageContractFixture);
  archiveApi.fetchMyFeedbackDocuments.mockRejectedValue(await apiErrorFromResponse(new Response(null, {status})));
  const data = await fetchArchiveListQueryData();
  expect(data.reports).toEqual({ items: [], nextCursor: null, unavailable });
  expect(data.sessions).toEqual(archiveSessionPageContractFixture);
});

it("discards earlier document titles when access is withdrawn during pagination", async () => {
  const current = {
    sessions: archiveSessionPageContractFixture, questions: myArchiveQuestionPageContractFixture,
    reviews: myArchiveReviewPageContractFixture, reports: {...feedbackDocumentListPageContractFixture, nextCursor:"more"},
  };
  archiveApi.fetchMyFeedbackDocuments.mockRejectedValueOnce(await apiErrorFromResponse(new Response(null, { status: 403 })));
  const next = await nextArchivePage({}, "reports", "more");
  const data = appendArchiveSurface(current, "reports", "more", next);
  expect(data.reports).toEqual({items: [], nextCursor: null, unavailable:"forbidden"});
});
