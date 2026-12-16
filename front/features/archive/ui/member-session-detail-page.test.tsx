import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, useLocation } from "react-router";
import { RouterProvider } from "react-router/dom";
import { describe, expect, it } from "vitest";
import type { MemberArchiveSessionDetailResponse } from "@/features/archive/model/archive-model";
import { memberSessionDetailReadView } from "@/features/archive/model/session-detail-read-view";
import MemberSessionDetailPage, { MemberSessionDetailUnavailablePage } from "@/features/archive/ui/member-session-detail-page";
import { MEMBER_READ_SURFACE_CAPABILITIES } from "@/shared/model/read-surface-capabilities";

const session: MemberArchiveSessionDetailResponse = {
  sessionId: "session-1",
  sessionNumber: 1,
  title: "1회차 모임 · 테스트 책",
  bookTitle: "테스트 책",
  bookAuthor: "테스트 저자",
  bookImageUrl: null,
  date: "2026-06-18",
  state: "CLOSED",
  locationLabel: "온라인",
  attendance: 2,
  total: 2,
  myAttendanceStatus: "ATTENDED",
  isHost: false,
  publicSummary: "공개 가능한 요약입니다.",
  publicHighlights: [],
  clubQuestions: [],
  clubOneLiners: [],
  publicOneLiners: [],
  myQuestions: [],
  myCheckin: { readingProgress: 100 },
  myOneLineReview: null,
  myLongReview: null,
  feedbackDocument: {
    available: true,
    readable: true,
    lockedReason: null,
    title: "독서모임 1차 피드백",
    uploadedAt: "2026-06-18T10:00:00Z",
  },
};

const sessionView = memberSessionDetailReadView(
  session,
  MEMBER_READ_SURFACE_CAPABILITIES,
);

function ReturnStateProbe() {
  const location = useLocation();
  const state = location.state as { readmatesReturnTo?: string; readmatesReturnLabel?: string } | null;

  return (
    <div>
      <div data-testid="return-to">{state?.readmatesReturnTo}</div>
      <div data-testid="return-label">{state?.readmatesReturnLabel}</div>
    </div>
  );
}

describe("MemberSessionDetailUnavailablePage return context", () => {
  it("uses natural month and day labels while retaining the full date", () => {
    render(<MemberSessionDetailPage session={{ ...sessionView, date: "2026-03-08" }} />);
    expect(screen.getByText("3월 8일")).toHaveAttribute("datetime", "2026-03-08");
  });

  it("keeps unavailable copy generic for reflection return targets", () => {
    render(
      <MemberSessionDetailUnavailablePage
        returnTarget={{
          href: "/app",
          label: "지난 모임 회고",
        }}
      />,
    );

    expect(screen.getAllByText("모임 없음").length).toBeGreaterThan(0);
    expect(screen.getAllByText("지난 모임을 찾을 수 없습니다.").length).toBeGreaterThan(0);
  });

  it("opens feedback with the reflection return target directly", async () => {
    const user = userEvent.setup();
    const router = createMemoryRouter(
      [
        {
          path: "/app/sessions/session-1",
          element: (
            <MemberSessionDetailPage
              session={sessionView}
              returnTarget={{
                href: "/app/notifications",
                label: "지난 모임 회고",
              }}
            />
          ),
        },
        {
          path: "/app/feedback/session-1",
          element: <ReturnStateProbe />,
        },
      ],
      { initialEntries: ["/app/sessions/session-1"] },
    );

    render(<RouterProvider router={router} />);

    await user.click(screen.getAllByRole("link", { name: "피드백 보기" })[0]);

    expect(screen.getByTestId("return-to")).toHaveTextContent("/app/notifications");
    expect(screen.getByTestId("return-label")).toHaveTextContent("지난 모임 회고");
  });
});

it("keeps page references with the author and the question in its own heading", () => {
  const question = {
    authorName: "은별", authorShortName: "은별", avatarKey: null, priority: 1,
    text: "주인공은 왜 돌아갔을까요? (84쪽)", draftThought: null,
  };
  render(<MemberSessionDetailPage session={{ ...sessionView, clubQuestions: [question] }} />);
  expect(screen.getByText("은별 · 84쪽")).toBeVisible();
  expect(screen.getByRole("heading", { name: "주인공은 왜 돌아갔을까요?" })).toBeVisible();
});

const question = { priority: 1, text: "같은 질문", draftThought: null, authorName: "독자", authorShortName: "독자", avatarKey: null };
const own = { ...question, questionId: "q2" };

it("opens and focuses the exact original among identical questions", async () => {
  render(<MemberSessionDetailPage session={{ ...sessionView, clubQuestions: [question, own], myQuestions: [own] }}
    requestedId="q2" />);
  const headings = screen.getAllByRole("heading", { name: "같은 질문", hidden: true });
  await waitFor(() => expect(headings[1]).toHaveFocus());
  expect(headings[1].closest("details")).toHaveAttribute("open");
});

it.each(["", "removed"])("does not replace a missing personal question %s", (requestedId) => {
  render(<MemberSessionDetailPage session={{ ...sessionView, clubQuestions: [question, own], myQuestions: [own] }}
    requestedId={requestedId} />);
  expect(screen.getByRole("status")).toHaveTextContent("이 질문의 원문을 찾을 수 없어요.");
  expect(screen.getByText("다른 질문 1개").closest("details")).not.toHaveAttribute("open");
});

it("does not focus another member's or an ambiguous question even if the URL carries its ID", () => {
  const { rerender } = render(<MemberSessionDetailPage
    session={{ ...sessionView, clubQuestions: [question, own], myQuestions: [] }} requestedId="q2" />);
  expect(screen.getByRole("status")).toHaveTextContent("원문을 찾을 수 없어요.");
  rerender(<MemberSessionDetailPage
    session={{ ...sessionView, clubQuestions: [own, own], myQuestions: [own] }} requestedId="q2" />);
  expect(screen.getByRole("status")).toHaveTextContent("원문을 찾을 수 없어요.");
  rerender(<MemberSessionDetailPage
    session={{ ...sessionView, clubQuestions: [question, own], myQuestions: [own],
      capabilities: { canWrite: false, canReadFeedback: false, canViewPersonalState: false } }} requestedId="q2" />);
  expect(screen.queryByRole("status")).toBeNull();
  expect(screen.getByText("다른 질문 1개").closest("details")).not.toHaveAttribute("open");
});
