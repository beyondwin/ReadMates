import { createLoaderArgs } from "@/tests/unit/helpers/router-test-args";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, useLocation } from "react-router";
import { RouterProvider } from "react-router/dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MemberArchiveSessionDetailResponse } from "@/features/archive/api/archive-contracts";
import {
  guestSessionDetailReadView,
  memberSessionDetailReadView,
  type GuestSessionDetailReadSource,
  type SessionDetailReadView,
} from "@/features/archive/model/session-detail-read-view";
import {
  enrichSessionDetailHighlightAuthors,
  memberSessionDetailLoaderFactory,
} from "@/features/archive/route/member-session-detail-data";
import MemberSessionDetailPage from "@/features/archive/ui/member-session-detail-page";
import MemberSessionDetailRoutePage, { GuestSessionDetailContent } from "@/src/pages/member-session";
import { archiveSessionDetailContractFixture } from "./api-contract-fixtures";
import {
  GUEST_READ_SURFACE_CAPABILITIES,
  MEMBER_READ_SURFACE_CAPABILITIES,
  VIEWER_READ_SURFACE_CAPABILITIES,
} from "@/shared/model/read-surface-capabilities";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const readableSession: MemberArchiveSessionDetailResponse = archiveSessionDetailContractFixture;

const anonymousAuth = {
  authenticated: false,
  userId: null,
  membershipId: null,
  clubId: null,
  email: null,
  displayName: null,
  accountName: null,
  role: null,
  membershipStatus: null,
  approvalState: "ANONYMOUS",
};

function installRouterRequestShim() {
  const NativeRequest = globalThis.Request;

  vi.stubGlobal(
    "Request",
    class RouterTestRequest extends NativeRequest {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        super(input, init === undefined ? init : { ...init, signal: undefined });
      }
    },
  );
}

function memberDetailView(
  session: MemberArchiveSessionDetailResponse = readableSession,
): SessionDetailReadView {
  return memberSessionDetailReadView(
    session,
    MEMBER_READ_SURFACE_CAPABILITIES,
  );
}

function renderDetail(session: MemberArchiveSessionDetailResponse = readableSession) {
  return render(<MemberSessionDetailPage session={memberDetailView(session)} />);
}

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });
}

function renderRouterWithQueryClient(router: ReturnType<typeof createMemoryRouter>, queryClient: QueryClient) {
  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

function LocationStateEcho() {
  const location = useLocation();
  const state = location.state as {
    readmatesReturnTo?: string;
    readmatesReturnLabel?: string;
    readmatesReturnState?: {
      readmatesReturnTo?: string;
      readmatesReturnLabel?: string;
    };
  } | null;

  return (
    <main>
      <div data-testid="return-to">{state?.readmatesReturnTo ?? ""}</div>
      <div data-testid="return-label">{state?.readmatesReturnLabel ?? ""}</div>
      <div data-testid="nested-return-to">{state?.readmatesReturnState?.readmatesReturnTo ?? ""}</div>
      <div data-testid="nested-return-label">{state?.readmatesReturnState?.readmatesReturnLabel ?? ""}</div>
    </main>
  );
}

describe("MemberSessionDetailPage", () => {
  it("keeps member and guest public section heading order identical", () => {
    const member = memberSessionDetailReadView(
      readableSession,
      MEMBER_READ_SURFACE_CAPABILITIES,
      [{ authorName: "서평 작성자", authorShortName: "서평", avatarKey: "book", body: "공개 서평" }],
    );
    const guest = guestSessionDetailReadView({
      sessionId: "guest-session-7",
      sessionNumber: 7,
      title: "지난 모임",
      bookTitle: "기록 책",
      bookAuthor: "기록 작가",
      bookImageUrl: null,
      date: "2026-07-01",
      attendance: 4,
      total: 5,
      state: "CLOSED",
      summary: "공개 요약",
      highlights: [],
      questions: [],
      oneLiners: [{ text: "한 줄 감상", authorName: "전체 이름", authorShortName: "전체", avatarKey: "book" }],
      longReviews: [{ title: "공개 서평 제목", content: "공개 서평", authorName: "서평 작성자", authorShortName: "서평", avatarKey: "book" }],
    } satisfies GuestSessionDetailReadSource);
    expect(guest).not.toBeNull();

    const memberRender = render(<MemberSessionDetailPage session={member} />);
    const sections = (root: HTMLElement) => Array.from(root.querySelectorAll(".nr-record-text section[id]"), el => el.id);
    expect(sections(memberRender.container)).toEqual(["summary", "questions", "my-line", "highlights", "long-reviews"]);
    expect(memberRender.container.querySelector("#my-line")).toHaveTextContent("나의 한줄평");
    screen.getByText("모임 정보와 함께 남긴 글").click();
    expect(screen.getByText("공개 서평", { selector: "p" })).toBeVisible();
    memberRender.unmount();
    const guestRender = render(
      <MemberSessionDetailPage session={guest as SessionDetailReadView}
        feedbackLockedAction={<button type="button">피드백 보기</button>} />,
    );
    expect(sections(guestRender.container)).toEqual(["summary", "questions", "highlights", "long-reviews"]);
    screen.getByText("모임 정보와 함께 남긴 글").click();
    expect(screen.getByText("전체 이름")).toBeVisible();
    for (const text of ["한 줄 감상", "공개 서평"]) {
      const row = screen.getByText(text, { selector: "p" }).closest("article");
      expect(row?.querySelector(".rm-avatar-chip img")).toHaveAttribute("aria-hidden", "true");
    }
    expect(screen.queryByText("나의 한줄평")).not.toBeInTheDocument();
    expect(screen.queryByText(/나의 참석 상태/)).not.toBeInTheDocument();
    expect(guest?.capabilities).toBe(GUEST_READ_SURFACE_CAPABILITIES);
  });

  it("renders generic locked feedback for viewers without reading feedback metadata", () => {
    const viewer = memberSessionDetailReadView(
      readableSession,
      VIEWER_READ_SURFACE_CAPABILITIES,
    );
    Object.defineProperty(viewer, "feedbackDocument", {
      configurable: true,
      get() {
        throw new Error("feedback metadata must stay unread");
      },
    });

    const { container } = render(
      <MemberSessionDetailPage
        session={viewer}
        feedbackLockedAction={<button type="button">피드백 보기</button>}
      />,
    );

    const scope = within(container);
    expect(scope.getByRole("button", { name: "피드백 보기" })).toBeVisible();
    expect(scope.queryByText("내부 피드백")).not.toBeInTheDocument();
    expect(scope.queryByText(/등록$|피드백 있음|피드백 잠김|피드백 없음/)).not.toBeInTheDocument();
  });

  it("renders the existing unavailable boundary for an invalid guest session state", () => {
    render(
      <GuestSessionDetailContent
        data={{
          sessionId: "guest-invalid",
          sessionNumber: 7,
          title: "지난 모임",
          bookTitle: "기록 책",
          bookAuthor: "기록 작가",
          bookImageUrl: null,
          date: "2026-07-01",
          attendance: 4,
          total: 5,
          state: "ARCHIVED",
          summary: "공개 요약",
          highlights: [],
          questions: [],
          oneLiners: [],
          longReviews: [],
        }}
        appBasePath="/clubs/reading-sai/app"
        feedbackLockedAction={<button type="button">피드백 보기</button>}
      />,
    );

    expect(screen.getByText("지난 모임을 찾을 수 없습니다.")).toBeVisible();
  });

  it("redirects anonymous direct session-detail navigation to login with returnTo", async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      if (input.toString() === "/api/bff/api/auth/me?clubSlug=reading-sai") {
        return Promise.resolve(
          new Response(JSON.stringify(anonymousAuth), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        );
      }

      return Promise.reject(new Error(`Unexpected BFF path: ${input.toString()}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      await memberSessionDetailLoaderFactory(createTestQueryClient())(createLoaderArgs({
        pattern: "/clubs/:clubSlug/app/sessions/:sessionId",
        params: { clubSlug: "reading-sai", sessionId: "session-6" },
        request: new Request("https://app.readmates.example/clubs/reading-sai/app/sessions/session-6?from=email"),
      }));
      throw new Error("Expected redirect");
    } catch (error) {
      expect(error).toBeInstanceOf(Response);
      expect((error as Response).status).toBe(302);
      expect((error as Response).headers.get("Location")).toBe(
        "/login?returnTo=%2Fclubs%2Freading-sai%2Fapp%2Fsessions%2Fsession-6%3Ffrom%3Demail",
      );
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("enriches legacy session detail highlights from the notes feed authors", () => {
    const enriched = enrichSessionDetailHighlightAuthors(
      {
        ...readableSession,
        publicHighlights: [
          {
            text: "작성자 보강이 필요한 하이라이트",
            sortOrder: 0,
            authorName: null,
            authorShortName: null,
            avatarKey: "cloud-green-book",
          },
        ],
      },
      [
        {
          sessionId: readableSession.sessionId,
          sessionNumber: readableSession.sessionNumber,
          bookTitle: readableSession.bookTitle,
          date: readableSession.date,
          kind: "HIGHLIGHT",
          text: "작성자 보강이 필요한 하이라이트",
          authorName: "이멤버5",
          authorShortName: "수",
          avatarKey: "cloud-green-book",
        },
      ],
    );

    expect(enriched.publicHighlights[0]).toMatchObject({
      authorName: "이멤버5",
      authorShortName: "수",
    });
  });

  it("renders readable feedback actions without the public guest CTA", () => {
    const { container } = renderDetail();
    expect(screen.getByRole("heading", { level: 1, name:"팩트풀니스" })).toBeVisible();
    expect(screen.getByText(/한스 로슬링/)).toBeVisible();
    expect(screen.getByText("11월 26일", { selector: "time" })).toHaveAttribute("datetime", "2025-11-26");
    expect(screen.getByText("참석 5/6")).not.toBeVisible();
    expect(screen.getByRole("link", { name: "피드백 보기" })).toBeVisible();
    screen.getByText("모임 정보와 함께 남긴 글").click();
    expect(screen.getByText("참석 5/6")).toBeVisible();
    expect(screen.getByRole("link", { name: "모임 기록으로 돌아가기" })).toHaveAttribute("href", "/app/archive?view=sessions");
    expect(screen.getByRole("link", { name: "피드백 보기" })).toHaveAttribute("href", "/app/feedback/00000000-0000-0000-0000-000000000301");
    expect(screen.queryByRole("link", { name: "PDF 저장" })).not.toBeInTheDocument();
    expect(container.querySelector(".badge, .m-card, .desktop-only, .mobile-only")).toBeNull();
    for (const item of [readableSession.publicHighlights[0], readableSession.clubQuestions[0], readableSession.clubOneLiners[0]]) {
      const row = screen.getByText(item.text).closest("article")!;
      expect(within(row).getByText(item.authorName!)).toBeVisible();
      expect(row.querySelector(".rm-avatar-chip img")).toHaveAttribute("aria-hidden", "true");
    }
    expect(screen.getByText("데이터 기반 사고가 일상 판단과 멀어지는 순간을 묻는다.")).toBeVisible();
    expect(screen.queryByText(/^Q1 · /)).not.toBeInTheDocument();
  });

  it("keeps the full story, own line and all questions without repeating the first question", async () => {
    const user = userEvent.setup();
    const question = readableSession.clubQuestions[0];
    const { container } = renderDetail({ ...readableSession,
      publicSummary: "첫 문장입니다. 두 번째 문장입니다.",
      myOneLineReview: { text: "나의 기록" },
      clubQuestions: [question, { ...question, text: "다른 질문입니다.", priority: 2 }],
    });
    expect(screen.getByRole("heading", {name:"첫 문장입니다."})).toBeVisible();
    expect(screen.getByText("두 번째 문장입니다.")).toBeVisible();
    expect(screen.getByText("나의 기록")).toBeVisible();
    expect(screen.getByText(question.text)).toBeVisible();
    expect(screen.getByText("다른 질문입니다.")).not.toBeVisible();
    await user.click(screen.getByText("다른 질문 1개"));
    expect(screen.getByText("다른 질문입니다.")).toBeVisible();
    expect(container.querySelectorAll("#questions .rm-avatar-chip")).toHaveLength(2);
  });

  it("does not label closed sessions with saved summaries as published", () => {
    const { container } = renderDetail({
      ...readableSession,
      state: "CLOSED",
      publicSummary: "멤버에게 보일 요약은 있지만 아직 공개 완료 전입니다.",
    });

    expect(within(container).getByText("1회 · 모임 마감")).toBeInTheDocument();
    expect(container).not.toHaveTextContent("공개됨");
  });

  it("labels published member sessions with saved summaries as published", () => {
    const { container } = renderDetail({
      ...readableSession,
      state: "PUBLISHED",
      publicSummary: "멤버에게 공개된 최종 기록입니다.",
    });

    expect(within(container).getByText("1회 · 기록 발행")).toBeInTheDocument();
  });

  it("preserves the active archive filter in the return link", async () => {
    installRouterRequestShim();
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url = input.toString();

        if (url === "/api/bff/api/auth/me") {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                authenticated: true,
                userId: "member-user",
                membershipId: "member-membership",
                clubId: "club-id",
                email: "member@example.com",
                displayName: "이멤버5",
                accountName: "멤버",
                role: "MEMBER",
                membershipStatus: "ACTIVE",
                approvalState: "ACTIVE",
              }),
              {
                status: 200,
                headers: { "Content-Type": "application/json" },
              },
            ),
          );
        }

        return Promise.resolve(
          new Response(JSON.stringify(readableSession), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        );
      }),
    );

    const queryClient = createTestQueryClient();
    const router = createMemoryRouter(
      [
        {
          path: "/app/sessions/:sessionId",
          element: <MemberSessionDetailRoutePage />,
          loader: memberSessionDetailLoaderFactory(queryClient),
          hydrateFallbackElement: <div>지난 모임 기록을 불러오는 중</div>,
        },
      ],
      {
        initialEntries: [
          {
            pathname: "/app/sessions/session-1",
            state: {
              readmatesReturnTo: "/app/archive?view=reviews",
              readmatesReturnLabel: "모임 기록으로",
            },
          },
        ],
      },
    );
    const { container } = renderRouterWithQueryClient(router, queryClient);

    expect((await screen.findAllByText("팩트풀니스")).length).toBeGreaterThan(0);
    expect(within(container).getByRole("link", { name: "모임 기록으로 돌아가기" })).toHaveAttribute("href", "/app/archive?view=reviews");
  });

  it("passes session-detail return state to feedback actions while preserving archive return state", async () => {
    const user = userEvent.setup();
    installRouterRequestShim();
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url = input.toString();

        if (url === "/api/bff/api/auth/me") {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                authenticated: true,
                userId: "member-user",
                membershipId: "member-membership",
                clubId: "club-id",
                email: "member@example.com",
                displayName: "이멤버5",
                accountName: "멤버",
                role: "MEMBER",
                membershipStatus: "ACTIVE",
                approvalState: "ACTIVE",
              }),
              {
                status: 200,
                headers: { "Content-Type": "application/json" },
              },
            ),
          );
        }

        return Promise.resolve(
          new Response(JSON.stringify(readableSession), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        );
      }),
    );

    const queryClient = createTestQueryClient();
    const router = createMemoryRouter(
      [
        {
          path: "/app/sessions/:sessionId",
          element: <MemberSessionDetailRoutePage />,
          loader: memberSessionDetailLoaderFactory(queryClient),
          hydrateFallbackElement: <div>지난 모임 기록을 불러오는 중</div>,
        },
        { path: "/app/feedback/:sessionId", element: <LocationStateEcho /> },
      ],
      {
        initialEntries: [
          {
            pathname: "/app/sessions/session-1",
            state: {
              readmatesReturnTo: "/app/archive?view=reviews",
              readmatesReturnLabel: "모임 기록으로",
            },
          },
        ],
      },
    );
    const { container } = renderRouterWithQueryClient(router, queryClient);

    expect((await screen.findAllByText("팩트풀니스")).length).toBeGreaterThan(0);

    await user.click(within(container).getByRole("link", { name: "피드백 보기" }));

    expect(screen.getByTestId("return-to")).toHaveTextContent(
      "/app/sessions/00000000-0000-0000-0000-000000000301",
    );
    expect(screen.getByTestId("return-label")).toHaveTextContent("모임으로 돌아가기");
    expect(screen.getByTestId("nested-return-to")).toHaveTextContent("/app/archive?view=reviews");
    expect(screen.getByTestId("nested-return-label")).toHaveTextContent("모임 기록으로");
  });

  it("encodes feedback document links from session details", () => {
    const { container } = renderDetail({
      ...readableSession,
      sessionId: "session 1/slash",
    });
    const record = within(container);

    expect(record.getByRole("link", { name: "피드백 보기" })).toHaveAttribute(
      "href",
      "/app/feedback/session%201%2Fslash",
    );
    expect(record.queryByRole("link", { name: "PDF 저장" })).not.toBeInTheDocument();
  });

  it("shows locked feedback copy for non-active members without feedback document links", () => {
    const { container } = renderDetail({
      ...readableSession,
      myAttendanceStatus: "ABSENT",
      feedbackDocument: {
        available: true,
        readable: false,
        lockedReason: "ACTIVE_MEMBERSHIP_REQUIRED",
        title: "독서모임 1차 피드백",
        uploadedAt: "2026-04-20T09:00:00Z",
      },
    });

    expect(screen.getByText("피드백 문서는 정식 멤버에게만 열립니다.")).toBeVisible();
    expect(screen.queryByRole("link", { name: "피드백 보기" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "PDF 저장" })).not.toBeInTheDocument();
    expect(container.querySelector('a[href="/app/feedback/00000000-0000-0000-0000-000000000301"]')).toBeNull();
    expect(container.querySelector('a[href="/app/feedback/00000000-0000-0000-0000-000000000301/print"]')).toBeNull();

    expect(container).not.toHaveTextContent("독서모임 1차 피드백");
    expect(container).not.toHaveTextContent("2026.04.20");
  });

  it("shows missing feedback copy when no feedback document is available", () => {
    const { container } = renderDetail({
      ...readableSession,
      feedbackDocument: {
        available: false,
        readable: false,
        lockedReason: "NOT_AVAILABLE",
        title: null,
        uploadedAt: null,
      },
    });

    expect(screen.getAllByText("호스트가 피드백 문서를 등록하면 이 회차에서 확인할 수 있습니다.").length).toBeGreaterThan(0);
    expect(screen.queryByRole("link", { name: "피드백 보기" })).not.toBeInTheDocument();

    expect(container.querySelector(".nr-record-feedback")).toBeNull();
  });

  it("does not render personal question records on the session detail", () => {
    renderDetail({
      ...readableSession,
      myQuestions: [
        {
          priority: 1,
          text: "내 질문은 상세 화면에서 숨긴다.",
          draftThought: null,
          authorName: "이멤버5",
          authorShortName: "수",
          avatarKey: "cloud-green-book",
        },
      ],
    });

    expect(screen.queryByText("내 질문은 상세 화면에서 숨긴다.")).not.toBeInTheDocument();
    expect(screen.queryByText("내 질문")).not.toBeInTheDocument();
  });

  it("opens all questions on a legacy mobile bookmark", async () => {
    const original = window.location.href;
    try {
      history.replaceState(null, "", "#mobile-questions");
      const question = readableSession.clubQuestions[0];
      renderDetail({ ...readableSession, clubQuestions: [question, { ...question, text: "두 번째 질문" }] });
      await vi.waitFor(() => expect(screen.getByText("두 번째 질문")).toBeVisible());
    } finally {
      history.replaceState(null, "", original);
    }
  });

  it("removes club checkins and shows club one-line records", () => {
    renderDetail({
      ...readableSession,
      clubOneLiners: [
        {
          authorName: "김호스트",
          authorShortName: "호스트",
          avatarKey: "cloud-green-book",
          text: "낙관이 아니라 정확함의 문제였다.",
        },
      ],
      publicOneLiners: [
        {
          authorName: "김호스트",
          authorShortName: "호스트",
          avatarKey: "cloud-green-book",
          text: "정확함의 문제였다.",
        },
      ],
    });

    expect(screen.queryByText("읽기 진행률")).not.toBeInTheDocument();
    expect(screen.getAllByText("낙관이 아니라 정확함의 문제였다.").length).toBeGreaterThan(0);
    screen.getByText("모임 정보와 함께 남긴 글").click();
    const row = screen.getByText("낙관이 아니라 정확함의 문제였다.").closest("article")!;
    expect(within(row).getByText("김호스트")).toBeVisible();
    expect(row.querySelector(".rm-avatar-chip img")).toHaveAttribute("src", "/assets/reader/letters.webp#14");
  });

  it("shows a host edit link in the record footer for hosts", () => {
    const { container } = renderDetail({
      ...readableSession,
      isHost: true,
    });

    const record = within(container);
    expect(record.getByRole("link", { name: "모임 편집" })).toHaveAttribute(
      "href",
      "/app/host/sessions/00000000-0000-0000-0000-000000000301/edit",
    );
  });
});
