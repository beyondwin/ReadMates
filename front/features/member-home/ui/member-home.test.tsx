import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MemberHomeReadView, MemberHomeWidgetErrors } from "@/features/member-home/model/member-home-read-view";
import {
  GUEST_READ_SURFACE_CAPABILITIES,
  MEMBER_READ_SURFACE_CAPABILITIES,
} from "@/shared/model/read-surface-capabilities";
import MemberHome from "./member-home";

afterEach(cleanup);

const between: MemberHomeReadView = {
  displayName: "독자",
  isHost: false,
  current: { currentSession: null },
  noteFeedItems: [],
  recentRecords: [],
  upcomingSessions: [],
  capabilities: MEMBER_READ_SURFACE_CAPABILITIES,
};

const open: MemberHomeReadView = {
  ...between,
  current: {
    currentSession: {
      sessionId: "session-7",
      sessionNumber: 7,
      title: "7회차 모임",
      bookTitle: "테스트 책",
      bookAuthor: "테스트 저자",
      bookLink: null,
      bookImageUrl: null,
      date: "2026-05-20",
      startTime: "20:00",
      endTime: "22:00",
      locationLabel: null,
      meetingUrl: null,
      meetingPasscode: null,
      questionDeadlineAt: "2026-05-19T14:59:00Z",
      myRsvpStatus: "NO_RESPONSE",
      myCheckin: null,
      myQuestions: [],
      myOneLineReview: null,
      myLongReview: null,
      board: { questions: [], longReviews: [] },
      attendees: [],
      capabilities: MEMBER_READ_SURFACE_CAPABILITIES,
    },
  },
};

describe("member home failures", () => {
  it.each([
    ["member", between],
    ["guest", { ...between, displayName: null, capabilities: GUEST_READ_SURFACE_CAPABILITIES }],
  ])("does not tell a %s that no meeting is planned when the schedule failed to load", (_audience, view) => {
    const { rerender } = render(<MemberHome view={view} widgetErrors={{ upcoming: { status: 503 } }} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/^다음 모임$/);
    expect(screen.getByText("다음 모임을 불러오지 못했어요.")).toBeVisible();
    rerender(<MemberHome view={view} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("다음 모임을 기다리고 있어요.");
  });

  it("names what failed when the server asks the member to wait", () => {
    render(<MemberHome view={between} widgetErrors={{
      recentRecords: { status: 429, retryAfterSeconds: 12 },
      recentNotes: { status: 429 },
    }} />);
    const [records, notes] = screen.getAllByRole("status");
    expect(within(records).getByText("지난 기록을 불러오지 못했어요.")).toBeVisible();
    expect(within(records).getByText("12초 뒤에 다시 시도해 주세요.")).toBeVisible();
    expect(within(notes).getByText("최근 글을 불러오지 못했어요.")).toBeVisible();
    expect(within(notes).getByText("요청이 많습니다. 잠시 뒤에 다시 시도해 주세요.")).toBeVisible();
  });

  it("marks the folded section only while something inside failed to load", () => {
    const home = (widgetErrors?: MemberHomeWidgetErrors) => (
      <MemberHome view={open} onRespond={vi.fn()} widgetErrors={widgetErrors} />
    );
    const { container, rerender } = render(home({ upcoming: { status: 503 } }));
    const summary = () => container.querySelector("details > summary");
    expect(summary()).toHaveTextContent("클럽 노트와 다음 모임 일부를 불러오지 못했어요");
    rerender(home({ recentNotes: { status: 503 } }));
    expect(summary()).toHaveTextContent("일부를 불러오지 못했어요");
    rerender(home({ recentRecords: { status: 503 } }));
    expect(summary()).toHaveTextContent(/^클럽 노트와 다음 모임$/);
    rerender(home());
    expect(summary()).toHaveTextContent(/^클럽 노트와 다음 모임$/);
  });
});
