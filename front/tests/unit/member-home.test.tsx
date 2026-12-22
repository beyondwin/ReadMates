import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import MemberHomeReadSurface from "@/features/member-home/ui/member-home";
import {
  guestMemberHomeReadView,
  memberHomeReadViewFromRouteData,
  type MemberHomeReadView,
} from "@/features/member-home/model/member-home-read-view";
import { memberHomeLoader } from "@/features/member-home/route/member-home-data";
import type {
  MemberHomeAuth as AuthMeResponse,
  MemberHomeCurrentSessionView as CurrentSessionResponse,
  MemberHomeNoteFeedItemView as NoteFeedItem,
  MemberHomeUpcomingSessionView as MemberHomeUpcomingSession,
  MemberHomeView,
} from "@/features/member-home/model/member-home-view-model";
import type { MemberHomeLinkComponent } from "@/features/member-home/ui/member-home-link";
import type { PagedResponse } from "@/shared/model/paging";

afterEach(cleanup);
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const auth: AuthMeResponse = {
  authenticated: true,
  userId: "user-1",
  membershipId: "membership-1",
  clubId: "club-1",
  email: "member5@example.com",
  displayName: "수",
  accountName: "이멤버5",
  role: "MEMBER",
  membershipStatus: "ACTIVE",
  approvalState: "ACTIVE",
  avatarKey: "banana-green-book",
};

const current: CurrentSessionResponse = {
  currentSession: {
    sessionId: "session-7",
    sessionNumber: 7,
    title: "7회차 모임 · 테스트 책",
    bookTitle: "테스트 책",
    bookAuthor: "테스트 저자",
    bookLink: "https://example.com/books/test-book",
    bookImageUrl: "https://example.com/covers/test-book.jpg",
    date: "2026-05-20",
    startTime: "20:00",
    endTime: "22:00",
    locationLabel: "온라인",
    meetingUrl: "https://meet.google.com/readmates-member",
    meetingPasscode: "memberpass",
    questionDeadlineAt: "2026-05-19T14:59:00Z",
    myRsvpStatus: "GOING",
    myCheckin: null,
    myQuestions: [],
    myOneLineReview: null,
    myLongReview: null,
    board: {
      questions: [],
      longReviews: [],
    },
    attendees: [
      {
        membershipId: "member-1",
        avatarKey: "banana-green-book",
        displayName: "수",
        accountName: "이멤버5",
        role: "MEMBER",
        rsvpStatus: "GOING",
        attendanceStatus: "UNKNOWN",
      },
    ],
  },
};

const noteFeedItems: NoteFeedItem[] = [
  {
    sessionId: "session-7",
    sessionNumber: 7,
    bookTitle: "테스트 책",
    date: "2026-05-20",
    authorName: "이멤버5",
    authorShortName: "수",
    avatarKey: "banana-green-book",
    kind: "QUESTION",
    text: "내가 직접 넣은 질문만 최근 클럽 흐름에 보여야 합니다.",
  },
  {
    sessionId: "session-6",
    sessionNumber: 6,
    bookTitle: "가난한 찰리의 연감",
    date: "2026-04-15",
    authorName: "김호스트",
    authorShortName: "호스트",
    avatarKey: "cloud-green-book",
    kind: "ONE_LINE_REVIEW",
    text: "실제 피드의 두 번째 기록입니다.",
  },
];

const upcomingSessions = [
  {
    sessionId: "session-8",
    sessionNumber: 8,
    title: "8회차 · 다음 달 책",
    bookTitle: "다음 달 책",
    bookAuthor: "다음 저자",
    bookImageUrl: null,
    date: "2026-06-17",
    startTime: "20:00",
    endTime: "22:00",
    locationLabel: "온라인",
    visibility: "MEMBER",
  },
] satisfies MemberHomeUpcomingSession[];

function getDesktopView(container: HTMLElement) {
  const desktop = container.querySelector(".rm-member-home-desktop");
  expect(desktop).not.toBeNull();
  return within(desktop as HTMLElement);
}

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

function pageOf<T>(items: T[], nextCursor: string | null = null): PagedResponse<T> {
  return { items, nextCursor };
}

const TrackingLink: MemberHomeLinkComponent = ({ to, children, ...props }) => (
  <a {...props} href={`/tracked${to}`} data-link-to={to}>
    {children}
  </a>
);

type MemberHomeTestProps =
  | { view: MemberHomeReadView; LinkComponent?: MemberHomeLinkComponent }
  | (MemberHomeView & { LinkComponent?: MemberHomeLinkComponent });

function MemberHome(props: MemberHomeTestProps) {
  if ("view" in props) {
    return <MemberHomeReadSurface {...props} />;
  }

  const { LinkComponent, ...routeData } = props;
  return (
    <MemberHomeReadSurface
      view={memberHomeReadViewFromRouteData(routeData)}
      LinkComponent={LinkComponent}
    />
  );
}

describe("MemberHome", () => {
  it.each([
    [
      "member",
      memberHomeReadViewFromRouteData({ auth, current, noteFeedItems, upcomingSessions }),
    ],
    [
      "guest",
      guestMemberHomeReadView({
        current: { currentSession: null },
        upcoming: { items: [], nextCursor: null },
        recentRecords: [],
      }),
    ],
  ])("keeps the regular home section structure for a %s read view", (_audience, view) => {
    render(<MemberHome view={view} />);

    if (_audience === "guest") {
      expect(screen.getByText("게스트")).toBeVisible();
      expect(screen.queryByRole("link", { name: "승인 상태" })).toBeNull();
      expect(screen.getByRole("link", {name: "모임 기록 보기"})).toHaveAttribute("href", "/app/archive");
      expect(screen.queryByText("참석 의사")).not.toBeInTheDocument();
      return;
    }
    for (const sectionName of ["홈 요약", "이번 모임", "최근 기록", "예정 모임"]) {
      expect(screen.getAllByRole("region", { name: sectionName }).length).toBeGreaterThan(0);
    }
  });

  it("keeps the archive meeting when the notes fail and honors denied feedback", async () => {
    const record = { sessionId: "private-book", bookTitle: "서로의 책", sessionNumber: 8,
      date: "2026-03-03", feedbackDocument: { available: true, readable: false } };
    vi.stubGlobal("fetch", vi.fn((url: string) => {
      if (url === "/api/bff/api/auth/me") return Promise.resolve(jsonResponse(auth));
      if (url === "/api/bff/api/sessions/current") return Promise.resolve(jsonResponse({ currentSession: null }));
      if (url === "/api/bff/api/notes/feed?limit=60") return Promise.resolve(new Response(null, { status: 503 }));
      if (url === "/api/bff/api/sessions/upcoming") return Promise.resolve(jsonResponse([]));
      if (url === "/api/bff/api/archive/sessions?limit=2") return Promise.resolve(jsonResponse(pageOf([record])));
      throw new Error("Unexpected request");
    }));
    const data = await memberHomeLoader();
    expect(data.widgetErrors).toEqual({ recentNotes: { status: 503 } });
    const view = memberHomeReadViewFromRouteData({ auth, ...data });
    const { rerender } = render(<MemberHomeReadSurface view={view} widgetErrors={data.widgetErrors}
      readableFeedbackSession="private-book" />);
    expect(screen.getByText(/지난 모임에서 · 8회/)).toBeVisible();
    expect(screen.getByRole("link", { name: "모임 기록 보기" })).toHaveAttribute("href", "/app/sessions/private-book");
    expect(screen.queryByRole("link", { name: "피드백 문서 보기" })).toBeNull();
    rerender(<MemberHomeReadSurface view={{ ...view, noteFeedItems }} widgetErrors={{ recentRecords: { status: 503 } }} />);
    expect(screen.queryByRole("region", { name: "지난 모임 회고" })).toBeNull();
  });

  it("keeps the current question first and offers only readable archive material in the recent record", () => {
    const previous = { sessionId: "older", sessionNumber: 4, bookTitle: "지난 책", feedbackReadable: false };
    const view = memberHomeReadViewFromRouteData({
      auth, current, upcomingSessions, noteFeedItems,
      recentRecords: [{ ...previous, sessionId: "session-7" }, previous],
    });
    const onRespond = vi.fn();
    const { rerender } = render(<MemberHomeReadSurface view={view} onRespond={onRespond} readableFeedbackSession="older" />);
    const region = () => within(screen.getByRole("region", { name: "최근 모임 기록" }));
    expect(region().getByRole("link", { name: "모임 기록 보기" })).toHaveAttribute("href", "/app/sessions/older");
    expect(region().queryByRole("link", { name: "피드백 문서 보기" })).toBeNull();
    rerender(<MemberHomeReadSurface view={{ ...view, recentRecords: [{ ...previous, feedbackReadable: true }] }}
      onRespond={onRespond} />);
    expect(region().getByRole("link", { name: "피드백 문서 보기" })).toHaveAttribute("href", "/app/feedback/older");
    rerender(<MemberHomeReadSurface view={view} onRespond={onRespond} widgetErrors={{ recentRecords: { status: 503 } }} />);
    expect(region().getByText(/지난 기록을 불러오지 못했어요/)).toBeVisible();
    expect(region().queryByRole("link")).toBeNull();
    expect(screen.getByRole("region", { name: "이번 모임 질문과 한줄평" })).toBeVisible();
    rerender(<MemberHomeReadSurface view={{ ...view, recentRecords: [] }} onRespond={onRespond} />);
    expect(screen.queryByRole("region", { name: "최근 모임 기록" })).toBeNull();
  });

  it("uses the viewer's readable meetings even if no one wrote a note", async () => {
    const records = [{ sessionId: "latest", bookTitle: "다시 읽는 책" }, { sessionId: "prior", bookTitle: "이전 책" }];
    const viewer = { ...auth, membershipStatus: "VIEWER", approvalState: "VIEWER" } as const;
    const fetchMock = vi.fn((url: string) => {
      if (url === "/api/bff/api/auth/me") return Promise.resolve(jsonResponse(viewer));
      if (url === "/api/bff/api/sessions/current") return Promise.resolve(jsonResponse(current));
      if (url === "/api/bff/api/archive/sessions?limit=2") return Promise.resolve(jsonResponse(pageOf(records)));
      if (url === "/api/bff/api/sessions/upcoming") return Promise.resolve(jsonResponse([]));
      return Promise.reject(new Error("Unexpected URL " + url));
    });
    vi.stubGlobal("fetch", fetchMock);
    const data = await memberHomeLoader();
    render(<MemberHomeReadSurface view={memberHomeReadViewFromRouteData({ auth: viewer, ...data })} />);
    expect(screen.getByRole("link", { name: /다시 읽는 책/ })).toHaveAttribute("href", "/app/sessions/latest");
    expect(screen.getByRole("link", { name: /이전 책/ })).toHaveAttribute("href", "/app/sessions/prior");
    expect(screen.queryByText("게스트 열람 허용")).not.toBeInTheDocument();
  });

  it("keeps the home usable on a partial failure and retries only the failed section", async () => {
    let recovering = false;
    const fetchMock = vi.fn((url: string) => {
      if (url === "/api/bff/api/auth/me") return Promise.resolve(jsonResponse(auth));
      if (url === "/api/bff/api/sessions/current") return Promise.resolve(jsonResponse(current));
      if (url === "/api/bff/api/archive/sessions?limit=2") return Promise.resolve(jsonResponse(pageOf([])));
      if (url === "/api/bff/api/notes/feed?limit=60") return Promise.resolve(jsonResponse(pageOf(noteFeedItems)));
      if (url === "/api/bff/api/sessions/upcoming") {
        return Promise.resolve(recovering ? jsonResponse(upcomingSessions)
          : new Response(null, { status: 429, headers: { "Retry-After": "12" } }));
      }
      return Promise.reject(new Error("Unexpected URL " + url));
    });
    vi.stubGlobal("fetch", fetchMock);
    const data = await memberHomeLoader();
    expect(data.current).toEqual(current);
    expect(data.noteFeedItems).toEqual(noteFeedItems);
    expect(data.widgetErrors).toEqual({ upcoming: { status: 429, retryAfterSeconds: 12 } });
    recovering = true;
    fetchMock.mockClear();
    const { loadHomeWidget } = await import("@/features/member-home/route/member-home-data");
    expect(await loadHomeWidget("upcoming")).toEqual({ upcomingSessions });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not degrade an authorization error into an empty meeting", async () => {
    vi.stubGlobal("fetch", vi.fn((url: string) => Promise.resolve(
      url === "/api/bff/api/auth/me" ? jsonResponse(auth) : new Response(null, { status: 403 }),
    )));
    await expect(memberHomeLoader()).rejects.toMatchObject({ status: 403 });
  });

  it("loads upcoming sessions for member home", async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url === "/api/bff/api/auth/me") return Promise.resolve(jsonResponse(auth));
      if (url === "/api/bff/api/sessions/current") return Promise.resolve(jsonResponse(current));
      if (url === "/api/bff/api/archive/sessions?limit=2") return Promise.resolve(jsonResponse(pageOf([])));
      if (url === "/api/bff/api/notes/feed?limit=60") return Promise.resolve(jsonResponse(pageOf(noteFeedItems)));
      if (url === "/api/bff/api/sessions/upcoming") return Promise.resolve(jsonResponse([]));
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    const data = await memberHomeLoader();

    expect(data.noteFeedItems).toEqual(noteFeedItems);
    expect(data.upcomingSessions).toEqual([]);
    expect(fetchMock).toHaveBeenCalledWith("/api/bff/api/notes/feed?limit=60", expect.objectContaining({}));
    expect(fetchMock).toHaveBeenCalledWith("/api/bff/api/sessions/upcoming", expect.objectContaining({}));
  });

  it("keeps long reviews out of the member home activity feed", async () => {
    const longReviewItem = {
      sessionId: "session-9",
      sessionNumber: 9,
      bookTitle: "테스트 책",
      date: "2026-07-22",
      authorName: "테스트 멤버",
      authorShortName: "테",
      kind: "LONG_REVIEW",
      text: "홈에는 노출하지 않을 장문 서평입니다.",
    };
    const oneLineReviewItem = {
      sessionId: "session-9",
      sessionNumber: 9,
      bookTitle: "테스트 책",
      date: "2026-07-22",
      authorName: "테스트 멤버",
      authorShortName: "테",
      kind: "ONE_LINE_REVIEW",
      text: "홈에 유지할 공개 한줄평입니다.",
    };
    const fetchMock = vi.fn((url: string) => {
      if (url === "/api/bff/api/auth/me") return Promise.resolve(jsonResponse(auth));
      if (url === "/api/bff/api/sessions/current") return Promise.resolve(jsonResponse(current));
      if (url === "/api/bff/api/archive/sessions?limit=2") return Promise.resolve(jsonResponse(pageOf([])));
      if (url === "/api/bff/api/notes/feed?limit=60") {
        return Promise.resolve(jsonResponse(pageOf([longReviewItem, oneLineReviewItem])));
      }
      if (url === "/api/bff/api/sessions/upcoming") return Promise.resolve(jsonResponse([]));
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    const data = await memberHomeLoader();

    expect(data.noteFeedItems).toEqual([oneLineReviewItem]);
  });

  it("shows member-visible upcoming sessions on desktop and mobile home", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 3, 25, 0, 0, 0));

    const { container } = render(
      <MemberHome auth={auth} current={current} noteFeedItems={noteFeedItems} upcomingSessions={upcomingSessions} />,
    );

    const desktop = getDesktopView(container);
    const mobile = within(container.querySelector(".rm-member-home-mobile") as HTMLElement);

    expect(desktop.getByText("다음 달 선정")).toBeInTheDocument();
    expect(desktop.getByText("다음 달 책")).toBeInTheDocument();
    expect(desktop.getByText(/다음 저자/)).toBeInTheDocument();
    const upcomingIdentity = desktop.getByRole("group", { name: "No.08 · D-53" });
    expect(upcomingIdentity).toBeInTheDocument();
    expect(upcomingIdentity).toHaveClass("rm-session-identity--muted");
    expect(within(upcomingIdentity).getByText("No.08")).toHaveClass("rm-session-identity__chip");
    expect(within(upcomingIdentity).getByText("No.08")).not.toHaveClass("rm-state", "rm-state--pending");
    expect(within(upcomingIdentity).getByText("D-53")).toHaveClass("rm-session-identity__chip");
    expect(within(upcomingIdentity).getByText("D-53")).not.toHaveClass("rm-state", "rm-state--pending");
    expect(within(upcomingIdentity).queryByText("예정")).not.toBeInTheDocument();
    expect(mobile.getByText("예정 모임")).toBeInTheDocument();
    expect(mobile.getByText("다음 달 책")).toBeInTheDocument();
    expect(mobile.queryByRole("link", { name: /참석 의사.*다음 달 책/ })).not.toBeInTheDocument();
  });

  it("keeps upcoming empty state when there are no upcoming sessions", () => {
    const { container } = render(
      <MemberHome
        auth={auth}
        current={{
          currentSession: {
            ...current.currentSession!,
            myRsvpStatus: "NO_RESPONSE",
          },
        }}
        noteFeedItems={noteFeedItems}
        upcomingSessions={[]}
      />,
    );

    const desktop = getDesktopView(container);
    expect(desktop.getByText("아직 등록된 다음 달 후보가 없습니다.")).toBeInTheDocument();
  });

  it("renders the mobile-first member home flow with real action links", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 3, 30));

    const { container } = render(
      <MemberHome
        auth={auth}
        current={{
          currentSession: {
            ...current.currentSession!,
            myRsvpStatus: "NO_RESPONSE",
          },
        }}
        noteFeedItems={noteFeedItems}
        upcomingSessions={[]}
      />,
    );

    const mobile = container.querySelector(".rm-member-home-mobile");
    expect(mobile).not.toBeNull();

    const mobileElement = mobile as HTMLElement;
    const mobileView = within(mobileElement);
    expect(mobileView.getByText("안녕하세요, 수님.")).toBeInTheDocument();
    expect(mobileElement.querySelector(".m-eyebrow-row")).toHaveTextContent("이번 모임");
    expect(mobileView.getByRole("group", { name: /No\.07 · D-\d+ · 이번 모임/ })).toBeInTheDocument();
    expect(mobileView.getByText("오늘 할 일")).toBeInTheDocument();
    expect(mobileView.getByText("참석 여부를 알려 주세요.")).toBeInTheDocument();
    expect(mobileView.getByRole("link", { name: /참석 의사/ })).toHaveAttribute("href", "/app/session/current");
    expect(mobileView.getByText("멤버 활동")).toBeInTheDocument();
    expect(mobileView.queryByText("내 통계")).not.toBeInTheDocument();
    expect(mobileView.getByText("바로가기")).toBeInTheDocument();
    expect(mobileView.getByText("3개")).toBeInTheDocument();
    expect(mobileView.queryByText("누적 통계")).not.toBeInTheDocument();
    expect(mobileView.queryByText(/actions/i)).not.toBeInTheDocument();
    expect(mobileView.queryByText("current")).not.toBeInTheDocument();

    expect(mobileView.getByRole("link", { name: /읽기 진행률/ })).toHaveAttribute("href", "/app/session/current");
    expect(mobileView.getByRole("link", { name: /질문 쓰기/ })).toHaveAttribute("href", "/app/session/current");
    expect(within(mobileView.getByRole("link", { name: "참석 의사 미응답" })).getByText("미응답")).toHaveClass("small");
    expect(within(mobileView.getByRole("link", { name: "읽기 진행률 0%" })).getByText("0%")).toHaveClass("small");
    expect(within(mobileView.getByRole("link", { name: "질문 쓰기 0/5 작성" })).getByText("0/5 작성")).toHaveClass("small");
    expect(mobileView.queryByRole("link", { name: /한줄평/ })).not.toBeInTheDocument();
    expect(mobileView.getByRole("link", { name: /모임 링크 열기/ })).toHaveAttribute(
      "href",
      "https://meet.google.com/readmates-member",
    );
    expect(mobileElement.querySelector(".m-timeline-dot")).not.toBeInTheDocument();
    expect(mobileElement.querySelectorAll(".rm-mobile-shortcuts__icon")).toHaveLength(2);
    expect(
      Array.from(mobileElement.querySelectorAll(".rm-mobile-shortcuts__icon svg")).every(
        (icon) => icon.getAttribute("width") === "22" && icon.getAttribute("height") === "22",
      ),
    ).toBe(true);
    expect(screen.queryByRole("link", { name: "호스트 화면" })).not.toBeInTheDocument();
    expect(mobileView.getByRole("link", { name: "피드백 문서 회차 피드백" })).toHaveAttribute(
      "href",
      "/app/archive?view=report",
    );
    expect(mobileView.getByRole("link", { name: /안내문/ })).toHaveAttribute("href", "/about");
    expect(mobileView.queryByRole("link", { name: "모임 기록" })).not.toBeInTheDocument();
    expect(mobileView.getByRole("link", { name: "전체 보기" })).toHaveAttribute("href", "/app/notes");
  });

  it("renders internal app links through the supplied route link component", () => {
    const { container } = render(
      <MemberHome
        auth={auth}
        current={current}
        noteFeedItems={noteFeedItems}
        upcomingSessions={[]}
        LinkComponent={TrackingLink}
      />,
    );

    expect(screen.getAllByRole("link", { name: "모임 열기" })[0]).toHaveAttribute(
      "data-link-to",
      "/app/session/current",
    );
    expect(screen.getAllByRole("link", { name: "전체 보기" })[0]).toHaveAttribute("data-link-to", "/app/notes");
    expect(
      within(container.querySelector(".rm-member-home-mobile") as HTMLElement).getByRole("link", { name: /참석 의사/ }),
    ).toHaveAttribute("href", "/tracked/app/session/current");
    for (const meetingLink of screen.getAllByRole("link", { name: /모임 링크 열기/ })) {
      expect(meetingLink).not.toHaveAttribute("data-link-to");
    }
  });

  it("returns to the newest readable record even when only an older meeting has notes", () => {
    const view = memberHomeReadViewFromRouteData({
      auth, current: { currentSession: null }, noteFeedItems, upcomingSessions: [],
      recentRecords: [{ sessionId: "newest", bookTitle: "노트가 없는 이번 책" }],
    });
    const { rerender } = render(<MemberHomeReadSurface view={view} readableFeedbackSession="session-7" />);
    expect(screen.getByText("노트가 없는 이번 책")).toBeVisible();
    expect(screen.getByRole("link", { name: "모임 기록 보기" })).toHaveAttribute("href", "/app/sessions/newest");
    expect(screen.queryByText("피드백 문서 보기")).toBeNull();
    rerender(<MemberHomeReadSurface view={{ ...view, noteFeedItems: [] }} readableFeedbackSession="newest" />);
    expect(screen.getByRole("link", { name: "피드백 문서 보기" })).toHaveAttribute("href", "/app/feedback/newest");
    rerender(<MemberHomeReadSurface view={{ ...view, recentRecords: [] }} />);
    expect(screen.queryByRole("region", { name: "지난 모임 회고" })).toBeNull();
  });

  it("shows a recent preserved record entry on desktop and mobile", () => {
    const { container } = render(
      <MemberHome
        auth={auth}
        current={{ currentSession: null }}
        noteFeedItems={[
          {
            sessionId: "session-6",
            sessionNumber: 6,
            bookTitle: "지난 책",
            date: "2026-04-15",
            authorName: "E2E 멤버",
            authorShortName: "멤",
            avatarKey: "cloud-green-book",
            kind: "ONE_LINE_REVIEW",
            text: "지난 모임 기록입니다.",
          },
        ]}
        upcomingSessions={[]}
      />,
    );

    const recent=within(container.querySelector(".nr-between") as HTMLElement)
    expect(recent.getByRole("region",{name:"지난 모임 회고"})).toBeVisible()
    expect(recent.getByText("지난 모임 기록입니다.")).toBeVisible()
    expect(recent.getByRole("link",{name:"모임 기록 보기"})).toHaveAttribute("href","/app/sessions/session-6")
    expect(recent.queryByRole("link", { name: /피드백 문서 보기/ })).toBeNull();
    expect(screen.queryByText("PRIVATE_MEMBER_EMAIL")).not.toBeInTheDocument();
  });

  it.each(["MEMBER", "HOST"] as const)("keeps the %s intermission links in reading order and scoped to the latest record", (role) => {
    const view = memberHomeReadViewFromRouteData({
      auth: { ...auth, role },
      current: { currentSession: null },
      noteFeedItems,
      upcomingSessions: [],
    });
    const { rerender } = render(<MemberHomeReadSurface view={view} readableFeedbackSession="session-7" />);
    const links = screen.getAllByRole("link");
    const host = role === "HOST";
    expect(links.map((link) => link.textContent?.trim())).toEqual([
      ...(host ? ["새 모임 만들기"] : []),
      "모임 기록 보기",
      "피드백 문서 보기",
      "클럽 노트",
      "모든 모임 기록",
    ]);
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      ...(host ? ["/app/host/sessions/new"] : []),
      "/app/sessions/session-7",
      "/app/feedback/session-7",
      "/app/notes",
      "/app/archive",
    ]);
    for (const link of links) {
      expect(link.querySelectorAll("svg")).toHaveLength(1);
      expect(link.querySelector('[data-reader-icon="next"]')).not.toBeNull();
    }
    expect(screen.getByText("테스트 책", { exact: true })).toBeVisible();
    expect(screen.getByRole("heading", { name: noteFeedItems[0].text })).toBeVisible();
    rerender(<MemberHomeReadSurface view={view} readableFeedbackSession="session-6" />);
    expect(screen.queryByRole("link", { name: "피드백 문서 보기" })).toBeNull();
  });

  it("uses role-safe reading loop copy for the desktop next action", () => {
    const { container } = render(
      <MemberHome
        auth={auth}
        current={{
          currentSession: {
            ...current.currentSession!,
            myCheckin: {
              readingProgress: 100,
            },
            myQuestions: [
              {
                priority: 1,
                text: "첫 번째 질문입니다.",
                draftThought: null,
                authorName: "이멤버5",
                authorShortName: "수",
                avatarKey: "cloud-green-book",
              },
              {
                priority: 2,
                text: "두 번째 질문입니다.",
                draftThought: null,
                authorName: "이멤버5",
                authorShortName: "수",
                avatarKey: "cloud-green-book",
              },
            ],
            myOneLineReview: {
              text: "함께 읽은 뒤 남긴 회고입니다.",
            },
          },
        }}
        noteFeedItems={noteFeedItems}
        upcomingSessions={[]}
      />,
    );
    const desktop = getDesktopView(container);
    const nextActionCopy = desktop.getByText("최근 보존된 기록을 이어 읽을 수 있어요.");
    const nextActionCard = nextActionCopy.closest(".rm-home-answer-strip__item");

    expect(nextActionCard).toHaveTextContent("다음 할 일");
    expect(nextActionCard).not.toHaveTextContent("호스트가 모임 정보");
    expect(nextActionCard).not.toHaveTextContent("공개 범위");
    expect(nextActionCard).not.toHaveTextContent("운영 대기");
    expect(desktop.queryByText(/admin/i)).not.toBeInTheDocument();
  });

  it("renders the mobile session number before the days-until label", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 3, 30));

    const { container } = render(
      <MemberHome auth={auth} current={current} noteFeedItems={noteFeedItems} upcomingSessions={[]} />,
    );
    const metaLine = container.querySelector(".rm-member-home-mobile .rm-member-session-card__meta-line");

    expect(metaLine).not.toBeNull();
    expect(within(metaLine as HTMLElement).getByRole("group", { name: "No.07 · D-20 · 이번 모임" })).toBeVisible();
  });

  it("keeps current-session identity to one compact line on member home", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 3, 30));

    const { container } = render(
      <MemberHome auth={auth} current={current} noteFeedItems={noteFeedItems} upcomingSessions={[]} />,
    );
    const desktopMetaLine = container.querySelector(".rm-member-home-desktop .rm-prep-card__meta-line");
    const mobileSectionHeader = container.querySelector(".rm-member-home-mobile .m-eyebrow-row");
    const mobileMetaLine = container.querySelector(".rm-member-home-mobile .rm-member-session-card__meta-line");

    expect(desktopMetaLine).not.toBeNull();
    expect(mobileSectionHeader).not.toBeNull();
    expect(mobileMetaLine).not.toBeNull();
    expect(within(desktopMetaLine as HTMLElement).getByRole("group", { name: "No.07 · D-20 · 이번 모임" })).toBeVisible();
    expect(mobileSectionHeader).toHaveTextContent("이번 모임");
    expect(mobileSectionHeader).not.toHaveTextContent("No.07");
    expect(within(mobileMetaLine as HTMLElement).getByRole("group", { name: "No.07 · D-20 · 이번 모임" })).toBeVisible();
    expect(mobileMetaLine?.querySelector(".badge")).not.toBeInTheDocument();
  });

  it("shows viewer members a read-only notice on member home", () => {
    const viewerAuth: AuthMeResponse = {
      ...auth,
      membershipStatus: "VIEWER",
      approvalState: "VIEWER",
    };

    const { container } = render(
      <MemberHome auth={viewerAuth} current={current} noteFeedItems={noteFeedItems} upcomingSessions={[]} />,
    );
    const home = within(container.querySelector("main") as HTMLElement);
    expect(home.getByText("둘러보기 멤버")).toBeInTheDocument();
    expect(home.getByRole("link", { name: "승인 상태" })).toHaveAttribute("href", "/app/pending");
    expect(home.getByRole("note")).toHaveTextContent("읽기 전용");
    expect(home.getByRole("link", { name: /모임 질문/ })).toHaveAttribute("href", "/app/session/current");
    expect(home.queryByRole("link", { name: /질문 쓰기/ })).not.toBeInTheDocument();
  });

  it("does not prompt suspended members to perform member write actions in the desktop next action", () => {
    const suspendedAuth: AuthMeResponse = {
      ...auth,
      membershipStatus: "SUSPENDED",
      approvalState: "SUSPENDED",
    };

    const { container } = render(
      <MemberHome auth={suspendedAuth} current={current} noteFeedItems={[]} upcomingSessions={[]} />,
    );
    const home = within(container.querySelector("main")!);
    expect(home.getByText("멤버십 정지")).toBeVisible();
    expect(home.getByRole("note")).toHaveTextContent("멤버십이 일시 정지되어 새 기록을 남길 수 없습니다.");
    expect(home.getByRole("link", { name: "이번 모임 질문" })).toHaveAttribute("href", "/app/session/current");
    expect(home.queryByText(/둘러보기 멤버|승인 상태|질문 쓰기|참석 응답|게스트|피드백/)).toBeNull();
    expect(home.queryByRole("link", { name: "새 모임 만들기" })).toBeNull();
  });

  it("shows the next gathering prep card", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 3, 30));

    const { container } = render(
      <MemberHome auth={auth} current={current} noteFeedItems={noteFeedItems} upcomingSessions={[]} />,
    );
    const desktop = getDesktopView(container);

    expect(desktop.getByRole("group", { name: /No\.07 · D-\d+ · 이번 모임/ })).toBeInTheDocument();
    expect(desktop.getAllByText("테스트 책").length).toBeGreaterThan(0);
    expect(desktop.getByText("지금 읽는 책")).toBeInTheDocument();
    expect(desktop.getByText("다음 할 일")).toBeInTheDocument();
    expect(desktop.getByText("이미 보존된 기록")).toBeInTheDocument();
    expect(desktop.getByText("내 준비 현황")).toBeInTheDocument();
    expect(desktop.getAllByText("피드백 문서").length).toBeGreaterThan(0);
    expect(desktop.getByRole("link", { name: "모임 열기" })).toHaveAttribute("href", "/app/session/current");
    expect(desktop.getByRole("img", { name: "테스트 책 표지" })).toHaveAttribute(
      "src",
      "https://example.com/covers/test-book.jpg",
    );
    expect(desktop.getByRole("link", { name: /모임 링크 열기/ })).toHaveAttribute(
      "href",
      "https://meet.google.com/readmates-member",
    );
    expect(desktop.getByText("입장 번호 · memberpass")).toBeInTheDocument();
  });

  it("does not require one-line review before marking home prep as ready", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 4, 19));

    const { container } = render(
      <MemberHome
        auth={auth}
        current={{
          currentSession: {
            ...current.currentSession!,
            myCheckin: {
              readingProgress: 80,
            },
            myQuestions: [
              {
                priority: 1,
                text: "첫 번째 질문입니다.",
                draftThought: null,
                authorName: "이멤버5",
                authorShortName: "수",
                avatarKey: "cloud-green-book",
              },
              {
                priority: 2,
                text: "두 번째 질문입니다.",
                draftThought: null,
                authorName: "이멤버5",
                authorShortName: "수",
                avatarKey: "cloud-green-book",
              },
            ],
            myOneLineReview: null,
          },
        }}
        noteFeedItems={[]}
        upcomingSessions={[]}
      />,
    );
    const desktop = getDesktopView(container);

    expect(desktop.getByText("준비가 정리되었습니다. 모임 전까지 수정할 수 있어요.")).toBeInTheDocument();
    expect(desktop.queryByText("한줄평을 한 문장으로 남겨 주세요.")).not.toBeInTheDocument();
    expect(desktop.queryByText("한줄평")).not.toBeInTheDocument();
  });

  it("aligns the desktop home header with other member tab headers", () => {
    const { container } = render(
      <MemberHome auth={auth} current={current} noteFeedItems={noteFeedItems} upcomingSessions={[]} />,
    );
    const desktop = container.querySelector(".rm-member-home-desktop");
    const header = desktop?.querySelector("section");

    expect(header).toHaveClass("page-header-compact");
    expect(within(header as HTMLElement).getByText("모임 준비")).toBeInTheDocument();
  });

  it("uses the current session RSVP count for next session attendance", () => {
    const { container } = render(
      <MemberHome
        auth={auth}
        current={{
          currentSession: {
            ...current.currentSession!,
            myRsvpStatus: "NO_RESPONSE",
            attendees: [
              {
                membershipId: "member-1",
                avatarKey: "banana-green-book",
                displayName: "수",
                accountName: "이멤버5",
                role: "MEMBER",
                rsvpStatus: "GOING",
                attendanceStatus: "UNKNOWN",
              },
              {
                membershipId: "member-2",
                avatarKey: "cloud-green-book",
                displayName: "호스트",
                accountName: "김호스트",
                role: "HOST",
                rsvpStatus: "GOING",
                attendanceStatus: "UNKNOWN",
              },
              {
                membershipId: "member-3",
                avatarKey: "cloud-green-book",
                displayName: "멤버4",
                accountName: "송멤버4",
                role: "MEMBER",
                rsvpStatus: "NO_RESPONSE",
                attendanceStatus: "UNKNOWN",
              },
              {
                membershipId: "member-4",
                avatarKey: "cloud-green-book",
                displayName: "멤버1",
                accountName: "안멤버1",
                role: "MEMBER",
                rsvpStatus: "NO_RESPONSE",
                attendanceStatus: "UNKNOWN",
              },
              {
                membershipId: "member-5",
                avatarKey: "cloud-green-book",
                displayName: "멤버3",
                accountName: "김멤버3",
                role: "MEMBER",
                rsvpStatus: "NO_RESPONSE",
                attendanceStatus: "UNKNOWN",
              },
              {
                membershipId: "member-6",
                avatarKey: "banana-green-book",
                displayName: "멤버2",
                accountName: "최멤버2",
                role: "MEMBER",
                rsvpStatus: "NO_RESPONSE",
                attendanceStatus: "UNKNOWN",
              },
              {
                membershipId: "member-removed",
                avatarKey: "cloud-green-book",
                displayName: "제외",
                accountName: "제외멤버",
                role: "MEMBER",
                rsvpStatus: "GOING",
                attendanceStatus: "UNKNOWN",
                participationStatus: "REMOVED",
              },
            ],
          },
        }}
        noteFeedItems={noteFeedItems}
        upcomingSessions={[]}
      />,
    );

    const desktop = getDesktopView(container);
    const mobile = within(container.querySelector(".rm-member-home-mobile") as HTMLElement);

    expect(desktop.getByText("참석 2 / 전체 6")).toBeInTheDocument();
    expect(desktop.queryByText("참석 3 / 전체 7")).not.toBeInTheDocument();
    expect(desktop.queryByText("참석 3 / 전체 6")).not.toBeInTheDocument();
    expect(desktop.getByText("현재 참석 의사: 미응답")).toBeInTheDocument();
    expect(mobile.getByText("참석 2/6 · 현재 참석 의사 미응답")).toHaveClass("small");
    expect(mobile.queryByText("참석 3/7 · 현재 참석 의사 미응답")).not.toBeInTheDocument();
    expect(mobile.queryByText("3/6")).not.toBeInTheDocument();
  });

  it("shows the current member's reading check-in progress in the prep card", () => {
    const { container } = render(
      <MemberHome
        auth={auth}
        current={{
          currentSession: {
            ...current.currentSession!,
            myCheckin: {
              readingProgress: 0,
            },
          },
        }}
        noteFeedItems={noteFeedItems}
        upcomingSessions={[]}
      />,
    );
    const desktop = getDesktopView(container);

    expect(desktop.getByText("0%")).toBeInTheDocument();
    expect(desktop.queryByText("62%")).not.toBeInTheDocument();
  });

  it("shows the home dashboard sections below the prep card", () => {
    const { container } = render(
      <MemberHome auth={auth} current={current} noteFeedItems={noteFeedItems} upcomingSessions={[]} />,
    );
    const desktop = getDesktopView(container);

    expect(desktop.getByText("클럽 흐름")).toBeInTheDocument();
    expect(screen.getAllByText("내가 직접 넣은 질문만 최근 클럽 흐름에 보여야 합니다.").length).toBeGreaterThan(0);
    expect(container.querySelector(".rm-member-home-desktop .rm-club-pulse-entry__header")).toBeInTheDocument();
    expect(container.querySelector(".rm-member-home-desktop .rm-club-pulse-entry__author")).toHaveTextContent("이멤버5");
    expect(container.querySelector(".rm-member-home-desktop .rm-club-pulse-entry__meta")).toHaveTextContent("No.07 · 질문");
    expect(screen.queryByText("분류는 세계를 이해하기 위한 도구일까요, 아니면 세계를 좁히는 습관일까요?")).not.toBeInTheDocument();
    expect(desktop.queryByText("최근에 남긴 내 기록")).not.toBeInTheDocument();
    expect(desktop.getByText("참석 의사와 명단")).toBeInTheDocument();
    expect(desktop.getByText("다음 달 선정")).toBeInTheDocument();
    expect(desktop.getByText("바로가기")).toBeInTheDocument();
    const shortcuts = container.querySelector(".rm-member-home-shortcuts");
    expect(shortcuts).toBeInTheDocument();
    const shortcutLinks = shortcuts!.querySelectorAll(".rm-member-home-shortcuts__link");
    expect(shortcutLinks).toHaveLength(2);
    expect(shortcutLinks[0]).toHaveTextContent("피드백 문서회차 피드백");
    expect(shortcutLinks[1]).toHaveTextContent("안내문모임 가이드");
    expect((shortcutLinks[1] as HTMLElement).style.borderTop).toBe("");
    expect(desktop.getByRole("link", { name: "전체 보기" })).toHaveAttribute("href", "/app/notes");
    const feedbackQuickLink = desktop.getByRole("link", { name: "피드백 문서 회차 피드백" });
    expect(feedbackQuickLink).toHaveAttribute(
      "href",
      "/app/archive?view=report",
    );
    const guideQuickLink = desktop.getByRole("link", { name: /안내문/ });
    expect(guideQuickLink).toHaveAttribute("href", "/about");
    expect(feedbackQuickLink.querySelector(".rm-recent-record__destination-chevron"))
      .toContainHTML('data-reader-icon="next"');
    expect(guideQuickLink.querySelector(".rm-recent-record__destination-chevron"))
      .toContainHTML('data-reader-icon="next"');
    expect(desktop.queryByRole("link", { name: "이번 모임" })).not.toBeInTheDocument();
    expect(desktop.queryByRole("link", { name: "모임 기록 →" })).not.toBeInTheDocument();
    expect(desktop.queryByRole("link", { name: "호스트 화면" })).not.toBeInTheDocument();
    expect(desktop.queryByRole("link", { name: "모임 기록 보기" })).not.toBeInTheDocument();
  });

  it("shows practical empty states when there is no current session", () => {
    const { container } = render(
      <MemberHome auth={auth} current={{ currentSession: null }} noteFeedItems={[]} upcomingSessions={[]} />,
    );
    expect(screen.getByRole("heading",{name:"다음 모임을 기다리고 있어요."})).toBeVisible()
    expect(screen.getByRole("link",{name:"모든 모임 기록"})).toHaveAttribute("href","/app/archive")
    expect(screen.queryByText("새 모임 만들기")).toBeNull()
    expect(container.querySelector(".rm-prep-card")).toBeNull()
  });

  it("shows the roster empty state when the current session has no attendees", () => {
    render(
      <MemberHome
        auth={auth}
        current={{ currentSession: { ...current.currentSession!, attendees: [] } }}
        noteFeedItems={noteFeedItems}
        upcomingSessions={[]}
      />,
    );

    expect(screen.getByText("참석 현황 준비 중")).toBeInTheDocument();
    expect(screen.queryByText("참석 0명")).not.toBeInTheDocument();
    expect(screen.queryByText("미응답 0")).not.toBeInTheDocument();
    expect(screen.queryByText("이번 모임 참석 데이터가 없습니다.")).not.toBeInTheDocument();
    expect(screen.queryByText("새 모임이 등록되면 참석 의사와 참석 명단이 표시됩니다.")).not.toBeInTheDocument();
    expect(screen.getByText("참석 명단이 준비되면 참석 의사 현황이 표시됩니다.")).toBeInTheDocument();
  });

  it("links host members to create a session when there is no current session", () => {
    const { container } = render(
      <MemberHome
        auth={{ ...auth, role: "HOST" }}
        current={{ currentSession: null }}
        noteFeedItems={[]}
        upcomingSessions={[]}
      />,
    );
    const desktop = within(container);

    expect(desktop.getByRole("link", { name: "새 모임 만들기" })).toHaveAttribute("href", "/app/host/sessions/new");
  });

  it("visually marks members who RSVP as attending in the roster summary", () => {
    render(
      <MemberHome
        auth={auth}
        current={{
          currentSession: {
            ...current.currentSession!,
            attendees: [
              current.currentSession!.attendees[0],
              {
                membershipId: "member-2",
                avatarKey: "cloud-green-book",
                displayName: "멤버3",
                accountName: "김멤버3",
                role: "MEMBER",
                rsvpStatus: "NO_RESPONSE",
                attendanceStatus: "UNKNOWN",
              },
            ],
          },
        }}
        noteFeedItems={noteFeedItems}
        upcomingSessions={[]}
      />,
    );

    const attendingChip = screen.getByTitle("수 · 참석");
    const pendingChip = screen.getByTitle("멤버3 · 미응답");

    expect(attendingChip).not.toHaveAttribute("data-rsvp-status");
    expect(attendingChip.querySelector("img")).toHaveAttribute("src", "/assets/reader/club.webp#11");
    expect(pendingChip.querySelector("img")).toHaveAttribute("src", "/assets/reader/letters.webp#14");
  });

  it("uses the shared MAYBE RSVP label in roster labels", () => {
    render(
      <MemberHome
        auth={auth}
        current={{
          currentSession: {
            ...current.currentSession!,
            attendees: [
              {
                membershipId: "member-maybe",
                avatarKey: "cloud-green-book",
                displayName: "미",
                accountName: "박미정",
                role: "MEMBER",
                rsvpStatus: "MAYBE",
                attendanceStatus: "UNKNOWN",
              },
            ],
          },
        }}
        noteFeedItems={noteFeedItems}
        upcomingSessions={[]}
      />,
    );

    expect(screen.getByTitle("미 · 미정")).not.toHaveAttribute("data-rsvp-status");
  });

  it("does not show the host session operations shortcut inside member home content", () => {
    render(
      <MemberHome auth={{ ...auth, role: "HOST" }} current={current} noteFeedItems={noteFeedItems} upcomingSessions={[]} />,
    );

    expect(screen.queryByRole("link", { name: "호스트 화면" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "모임 운영으로" })).not.toBeInTheDocument();
  });
});
