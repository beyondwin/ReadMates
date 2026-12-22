import { memberCurrentSessionReadPage } from "@/shared/model/current-session-read-view";
import { readSurfaceCapabilitiesForAuth } from "@/shared/model/read-surface-capabilities";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { saveCheckin } from "@/features/current-session/actions/save-checkin";
import { saveQuestions } from "@/features/current-session/actions/save-question";
import { saveLongReview, saveOneLineReview } from "@/features/current-session/actions/save-review";
import { updateRsvp } from "@/features/current-session/actions/update-rsvp";
import { CurrentSessionPage, type CurrentSessionSaveActions } from "@/features/current-session/ui/current-session-page";
import type {
  CurrentSessionAuth,
  CurrentSessionInternalLinkProps,
} from "@/features/current-session/ui/current-session-types";
import { CurrentSessionRoute, currentSessionLoader, currentSessionLoaderFactory } from "@/features/current-session";
import type { CurrentSessionResponse } from "@/features/current-session/api/current-session-contracts";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import { Link } from "@/src/app/router-link";
import { currentSessionContractFixture } from "./api-contract-fixtures";

afterEach(cleanup);
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const currentSessionData: CurrentSessionResponse = {
  currentSession: currentSessionContractFixture.currentSession
    ? {
        ...currentSessionContractFixture.currentSession,
        attendees: [
          ...currentSessionContractFixture.currentSession.attendees,
          {
            membershipId: "member-removed",
            avatarKey: "cloud-green-book",
            displayName: "제외",
            accountName: "제외",
            role: "MEMBER",
            rsvpStatus: "GOING",
            attendanceStatus: "UNKNOWN",
            participationStatus: "REMOVED",
          },
        ],
      }
    : null,
};

const activeMemberAuthFixture = {
  membershipStatus: "ACTIVE",
  approvalState: "ACTIVE",
} satisfies CurrentSessionAuth;

const viewerAuthFixture = {
  ...activeMemberAuthFixture,
  membershipStatus: "VIEWER",
  approvalState: "VIEWER",
} satisfies CurrentSessionAuth;

const viewerCurrentSessionData: CurrentSessionResponse = {
  currentSession: currentSessionData.currentSession
    ? {
        ...currentSessionData.currentSession,
        myRsvpStatus: "GOING",
      }
    : null,
};

const routeAuthFixture = {
  authenticated: true,
  userId: "user-active-member",
  membershipId: "member-guest",
  clubId: "club-id",
  email: "member@example.com",
  displayName: "멤버",
  accountName: "이멤버5",
  role: "MEMBER",
  membershipStatus: "ACTIVE",
  approvalState: "ACTIVE",
} satisfies AuthMeResponse;

async function requireSuccessfulTestSave(responsePromise: Promise<Response>) {
  const response = await responsePromise;

  if (!response.ok) {
    throw new Error("Current session save failed.");
  }
}

const currentSessionTestActions = {
  updateRsvp: (status) => requireSuccessfulTestSave(updateRsvp(status)),
  saveCheckin: (readingProgress) => requireSuccessfulTestSave(saveCheckin(readingProgress)),
  saveQuestions: (questions) => requireSuccessfulTestSave(saveQuestions(questions)),
  saveLongReview: (body) => requireSuccessfulTestSave(saveLongReview(body)),
  saveOneLineReview: (text) => requireSuccessfulTestSave(saveOneLineReview(text)),
} satisfies CurrentSessionSaveActions;

function TestInternalLink({ href, children, ...props }: CurrentSessionInternalLinkProps) {
  return (
    <a {...props} href={href}>
      {children}
    </a>
  );
}

function CurrentSession({
  auth,
  data,
  onSaveSuccess,
}: {
  auth?: CurrentSessionAuth;
  data: CurrentSessionResponse;
  onSaveSuccess?: () => void;
}) {
  return (
    <CurrentSessionPage
      auth={auth}
      data={memberCurrentSessionReadPage(
        data,
        readSurfaceCapabilitiesForAuth(auth ?? activeMemberAuthFixture),
        routeAuthFixture.membershipId,
      )}
      actions={currentSessionTestActions}
      internalLinkComponent={TestInternalLink}
      onSaveSuccess={onSaveSuccess}
    />
  );
}

function getDesktop(container: HTMLElement) {
  const desktop = container.querySelector(".rm-current-session-desktop");

  if (!(desktop instanceof HTMLElement)) {
    throw new Error("Desktop current session board not found");
  }

  return desktop;
}

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function removedLabel(...parts: string[]) {
  return parts.join("");
}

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

function createCurrentSessionTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0, staleTime: 30_000 },
      mutations: { retry: false },
    },
  });
}

function renderCurrentSessionRouter(
  router: ReturnType<typeof createMemoryRouter>,
  client = createCurrentSessionTestQueryClient(),
) {
  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

describe("CurrentSession", () => {
  it("loads auth and current session data through the route loader", async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = input.toString();

      if (url === "/api/bff/api/auth/me") {
        return Promise.resolve(jsonResponse(routeAuthFixture));
      }

      if (url === "/api/bff/api/sessions/current") {
        return Promise.resolve(jsonResponse(currentSessionData));
      }

      return Promise.resolve(jsonResponse({ message: "unexpected request" }, 404));
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(currentSessionLoader()).resolves.toEqual({
      auth: routeAuthFixture,
      current: currentSessionData,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/bff/api/auth/me",
      expect.objectContaining({ cache: "no-store" }),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/bff/api/sessions/current",
      expect.objectContaining({ cache: "no-store" }),
    );
  });

  it("renders the current session route from loader data", async () => {
    installRouterRequestShim();
    const router = createMemoryRouter(
      [
        {
          path: "/",
          element: <CurrentSessionRoute />,
          loader: () => ({ auth: routeAuthFixture, current: currentSessionData }),
          hydrateFallbackElement: <div>모임을 불러오는 중</div>,
        },
      ],
      { initialEntries: ["/"] },
    );

    renderCurrentSessionRouter(router);

    expect((await screen.findAllByText("테스트 책")).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: "참석" }).length).toBeGreaterThan(0);
  });

  it("keeps current session content visible when a query refetch fails", async () => {
    installRouterRequestShim();
    let currentSessionRequests = 0;
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = input.toString();

      if (url === "/api/bff/api/auth/me") {
        return Promise.resolve(jsonResponse(routeAuthFixture));
      }

      if (url === "/api/bff/api/sessions/current") {
        currentSessionRequests += 1;

        if (currentSessionRequests === 1) {
          return Promise.resolve(jsonResponse(currentSessionData));
        }

        return Promise.resolve(jsonResponse({ message: "current session unavailable" }, 500));
      }

      return Promise.resolve(jsonResponse({ message: "unexpected request" }, 404));
    });
    vi.stubGlobal("fetch", fetchMock);
    const client = createCurrentSessionTestQueryClient();
    const router = createMemoryRouter(
      [
        {
          path: "/",
          element: <CurrentSessionRoute />,
          loader: currentSessionLoaderFactory(client),
          errorElement: <div>route error</div>,
          hydrateFallbackElement: <div>모임을 불러오는 중</div>,
        },
      ],
      { initialEntries: ["/"] },
    );

  renderCurrentSessionRouter(router, client);

  expect((await screen.findAllByText("테스트 책")).length).toBeGreaterThan(0);
  const initialCurrentSessionRequestCount = currentSessionRequests;
  expect(initialCurrentSessionRequestCount).toBeGreaterThan(0);

  await client.invalidateQueries({ queryKey: ["current-session"] });

  await waitFor(() => {
    expect(currentSessionRequests).toBe(initialCurrentSessionRequestCount + 1);
  });
    expect(screen.queryByText("route error")).not.toBeInTheDocument();
    expect(screen.getAllByText("테스트 책").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: "참석" }).length).toBeGreaterThan(0);
  });

  it("carries clubSlug through query refetch on a club-scoped path", async () => {
    installRouterRequestShim();
    const requestedUrls: string[] = [];
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = input.toString();
      requestedUrls.push(url);

      if (url.startsWith("/api/bff/api/auth/me")) {
        return Promise.resolve(jsonResponse(routeAuthFixture));
      }

      if (url.startsWith("/api/bff/api/sessions/current")) {
        return Promise.resolve(jsonResponse(currentSessionData));
      }

      return Promise.resolve(jsonResponse({ message: "unexpected request" }, 404));
    });
    vi.stubGlobal("fetch", fetchMock);
    const client = createCurrentSessionTestQueryClient();

    const router = createMemoryRouter(
      [
        {
          path: "/clubs/:clubSlug/app/session/current",
          element: <CurrentSessionRoute />,
          loader: currentSessionLoaderFactory(client),
          errorElement: <div>route error</div>,
          hydrateFallbackElement: <div>모임을 불러오는 중</div>,
        },
      ],
      { initialEntries: ["/clubs/reading-sai/app/session/current"] },
    );

    renderCurrentSessionRouter(router, client);

    expect((await screen.findAllByText("테스트 책")).length).toBeGreaterThan(0);

    // Initial loader must have used the club slug.
    const initialSessionRequests = requestedUrls.filter((url) =>
      url.startsWith("/api/bff/api/sessions/current"),
    );
    expect(initialSessionRequests.length).toBeGreaterThan(0);
    for (const url of initialSessionRequests) {
      expect(url).toContain("clubSlug=reading-sai");
    }

    const initialSessionRequestCount = initialSessionRequests.length;
    await client.invalidateQueries({ queryKey: ["current-session"] });

    await waitFor(() => {
      const sessionRequests = requestedUrls.filter((url) =>
        url.startsWith("/api/bff/api/sessions/current"),
      );
      expect(sessionRequests.length).toBe(initialSessionRequestCount + 1);
    });

    const sessionRequestsAfterRefetch = requestedUrls.filter((url) =>
      url.startsWith("/api/bff/api/sessions/current"),
    );
    for (const url of sessionRequestsAfterRefetch) {
      expect(url).toContain("clubSlug=reading-sai");
    }
  });

  it("shows the empty state when there is no current session", () => {
    render(<CurrentSession data={{ currentSession: null }} />);

    expect(screen.getByText("아직 열린 모임이 없습니다")).toBeInTheDocument();
    expect(
      screen.getByText("호스트가 모임을 시작하면 참여 멤버는 참석 여부와 읽기 진행률, 질문을 남길 수 있어요."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/등록되면/)).not.toBeInTheDocument();
    expect(screen.queryByText(/6회차는 종료되었습니다/)).not.toBeInTheDocument();
  });

  it.each([
    ["active member", { ...activeMemberAuthFixture, role: "MEMBER" },
      "호스트가 모임을 시작하면 참여 멤버는 참석 여부와 읽기 진행률, 질문을 남길 수 있어요.", false],
    ["active host", { ...activeMemberAuthFixture, role: "HOST" },
      "회차를 등록한 뒤 모임을 시작해야 참여 멤버가 참석 여부와 질문을 남길 수 있어요.", true],
    ["viewer awaiting approval", { ...viewerAuthFixture, role: "MEMBER" },
      "호스트가 모임을 시작하면 이곳에서 읽기 전용으로 볼 수 있어요.", false],
    ["suspended member", { membershipStatus: "SUSPENDED", approvalState: "SUSPENDED", role: "MEMBER" },
      "호스트가 모임을 시작하면 이곳에서 읽기 전용으로 볼 수 있어요.", false],
    ["suspended host", { membershipStatus: "SUSPENDED", approvalState: "SUSPENDED", role: "HOST" },
      "호스트가 모임을 시작하면 이곳에서 읽기 전용으로 볼 수 있어요.", false],
    ["host whose approval is not active", { membershipStatus: "ACTIVE", approvalState: "VIEWER", role: "HOST" },
      "호스트가 모임을 시작하면 이곳에서 읽기 전용으로 볼 수 있어요.", false],
  ] satisfies [string, CurrentSessionAuth, string, boolean][])(
    "matches the no-session guidance to what a %s can do",
    (_, auth, guidance, canCreate) => {
      const { container } = render(<CurrentSession auth={auth} data={{ currentSession: null }} />);

      expect(Array.from(container.querySelectorAll("header p:not(.eyebrow)"), (node) => node.textContent)).toEqual([guidance]);
      expect(screen.queryAllByRole("link", { name: "새 모임 만들기" })).toHaveLength(canCreate ? 1 : 0);
      expect(screen.getByRole("link", { name: "모임 기록 보기" })).toHaveAttribute("href", "/app/archive");
      expect(screen.getByRole("link", { name: "클럽 노트" })).toHaveAttribute("href", "/app/notes");
    },
  );

  it.each([
    ["an active host", "ACTIVE", true],
    ["a suspended host", "SUSPENDED", false],
  ] as const)("passes route auth and club scope to the empty state for %s", async (_, status, canCreate) => {
    installRouterRequestShim();
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL) => {
      const url = input.toString();
      if (url.startsWith("/api/bff/api/auth/me")) {
        return Promise.resolve(jsonResponse({
          ...routeAuthFixture, role: "HOST", membershipStatus: status, approvalState: status,
        }));
      }
      if (url.startsWith("/api/bff/api/sessions/current")) {
        return Promise.resolve(jsonResponse({ currentSession: null }));
      }
      return Promise.resolve(jsonResponse({ message: "unexpected request" }, 404));
    }));
    const client = createCurrentSessionTestQueryClient();
    const router = createMemoryRouter(
      [
        {
          path: "/clubs/:clubSlug/app/session/current",
          element: (
            <CurrentSessionRoute
              internalLinkComponent={({ href, children, ...props }) => <Link {...props} to={href}>{children}</Link>}
            />
          ),
          loader: currentSessionLoaderFactory(client),
          hydrateFallbackElement: <div>모임을 불러오는 중</div>,
        },
      ],
      { initialEntries: ["/clubs/reading-sai/app/session/current"] },
    );

    renderCurrentSessionRouter(router, client);

    expect(await screen.findByRole("heading", { name: "아직 열린 모임이 없습니다" })).toBeVisible();
    expect(screen.queryAllByRole("link", { name: "새 모임 만들기" }).map((link) => link.getAttribute("href")))
      .toEqual(canCreate ? ["/clubs/reading-sai/app/host/sessions/new"] : []);
    expect(screen.getByRole("link", { name: "모임 기록 보기" })).toHaveAttribute("href", "/clubs/reading-sai/app/archive");
    expect(screen.getByRole("link", { name: "클럽 노트" })).toHaveAttribute("href", "/clubs/reading-sai/app/notes");
  });

  it("shows the no-session create action only for hosts", () => {
    const { rerender } = render(<CurrentSession auth={activeMemberAuthFixture} data={{ currentSession: null }} />);

    expect(screen.queryByRole("link", { name: "새 모임 만들기" })).not.toBeInTheDocument();

    rerender(<CurrentSession auth={{ ...activeMemberAuthFixture, role: "HOST" }} data={{ currentSession: null }} />);

    expect(screen.getByRole("link", { name: "새 모임 만들기" })).toHaveAttribute("href", "/app/host/sessions/new");
  });

  it("shows RSVP, check-in, and question sections", () => {
    const { container } = render(<CurrentSession data={currentSessionData} />);
    const desktop = getDesktop(container);
    const rsvpEditWindow = within(desktop).getByText("변경 가능 · 모임 당일까지");

    expect(within(desktop).getAllByText("참석 의사").length).toBeGreaterThan(0);
    expect(rsvpEditWindow).toHaveClass("small");
    expect(rsvpEditWindow).not.toHaveClass("tiny", "mono");
    expect(within(desktop).getByText("참석 여부")).toBeInTheDocument();
    expect(within(desktop).queryByText("읽기 기록")).not.toBeInTheDocument();
    expect(within(desktop).getAllByText("읽기 진행률").length).toBeGreaterThan(0);
    expect(within(desktop).getByText("토론 질문")).toBeInTheDocument();
    expect(within(desktop).getByText("질문 작성")).toBeInTheDocument();
    expect(within(desktop).queryByText("피드백 문서 접근")).not.toBeInTheDocument();
    expect(within(desktop).queryByText("Question")).not.toBeInTheDocument();
    expect(within(desktop).getByText("테스트 책")).toBeInTheDocument();
    expect(within(desktop).getByText(/테스트 저자/)).toBeInTheDocument();
    expect(desktop.querySelector(".nr-occasion .nr-book-fish")).toHaveAttribute("aria-hidden", "true");
    expect(desktop.querySelector(".nr-datebox time")).toHaveAttribute("dateTime", currentSessionData.currentSession!.date);
    expect(within(desktop).getByRole("link", { name: "미팅 입장" })).toHaveAttribute(
      "href",
      "https://meet.google.com/readmates-current",
    );
    expect(within(desktop).getByText("입장 번호 currentpass")).toBeInTheDocument();
    expect(within(desktop).getByText("참석자 · 1/2")).toBeInTheDocument();
    expect(within(desktop).getAllByText("우").length).toBeGreaterThan(0);
    expect(within(desktop).getAllByText("수").length).toBeGreaterThan(0);
    expect(within(desktop).queryByText("제외")).not.toBeInTheDocument();
    expect(within(desktop).getByDisplayValue("72")).toBeInTheDocument();
    expect(within(desktop).queryByLabelText(removedLabel("체크", "인 메모"))).not.toBeInTheDocument();
    expect(within(desktop).getByRole("textbox", { name: "질문 1 내용" })).toHaveValue("API에서 온 내 질문");
    expect(within(desktop).getByRole("textbox", { name: "질문 2 내용" })).toHaveValue("API에서 온 내 질문 2");
    expect(within(desktop).queryByRole("textbox", { name: "새 질문 내용" })).not.toBeInTheDocument();
    expect(within(desktop).queryByText("초안 생각 · 선택")).not.toBeInTheDocument();
    expect(within(desktop).getByDisplayValue("API에서 온 장문 서평")).toBeInTheDocument();
    expect(within(desktop).getByRole("textbox", { name: "한줄평 내용" })).toHaveValue("API에서 온 한줄평");
    expect(within(desktop).getByRole("button", { name: "한줄평 저장" })).toBeEnabled();
  });

  it("shows the reading-loop summary on desktop and mobile current session", async () => {
    const { container } = render(<CurrentSession data={currentSessionData} />);
    const desktopScope = within(getDesktop(container));
    const mobileScope = within(await screen.findByTestId("current-session-mobile"));

    expect(desktopScope.getByText("모임 준비")).toBeVisible();
    expect(desktopScope.getByText("참석 여부를 알려 주세요.")).toBeVisible();
    expect(mobileScope.getByText("모임 준비")).toBeVisible();
    expect(mobileScope.getByText("참석 여부를 알려 주세요.")).toBeVisible();
  });

  it("disables personal save actions for suspended members", () => {
    const { container } = render(
      <CurrentSession
        auth={{ membershipStatus: "SUSPENDED", approvalState: "SUSPENDED" }}
        data={currentSessionData}
      />,
    );
    const desktopScope = within(getDesktop(container));

    expect(desktopScope.getByText("멤버십이 일시 정지되어 새 기록을 남길 수 없습니다.")).toBeInTheDocument();
    expect(desktopScope.getByRole("button", { name: "진행률 저장" })).toBeDisabled();
    expect(desktopScope.getByRole("button", { name: "질문 저장" })).toBeDisabled();
    expect(desktopScope.getByRole("button", { name: "한줄평 저장" })).toBeDisabled();
    expect(desktopScope.getByRole("button", { name: "서평 저장" })).toBeDisabled();
  });

  it.each([
    ["viewer", viewerAuthFixture, false],
    ["member", activeMemberAuthFixture, true],
  ] as const)("links board questions only to a home that reads them for a %s", (_, auth, canOpen) => {
    const data = memberCurrentSessionReadPage(
      currentSessionData,
      readSurfaceCapabilitiesForAuth(auth),
      routeAuthFixture.membershipId,
    );
    const board = data.currentSession!.board;
    data.currentSession!.board = { ...board, questions: [board.questions[0], { ...board.questions[0], text: "다음 질문" }] };
    vi.stubGlobal("scrollTo", vi.fn());
    render(<CurrentSessionPage auth={auth} data={data} panel="board" internalLinkComponent={TestInternalLink} />);
    expect(screen.getByText("다음 질문")).toBeVisible();
    expect(screen.getByRole("link", { name: "이번 모임" })).toHaveAttribute("href", "/app/session/current");
    const link = screen.getByText("다음 질문").closest("a");
    if (canOpen) {
      expect(link?.getAttribute("href")).toContain("&question=2");
      expect(screen.getByRole("link", { name: /한 명씩 읽기/ })).toBeVisible();
    } else {
      expect(link).toBeNull();
      expect(screen.queryByRole("link", { name: /한 명씩 읽기/ })).toBeNull();
    }
  });

  it("keeps saved viewer values in disabled desktop member controls without mutations", async () => {
    const user = userEvent.setup();
    // Production break caught: a viewer-only renderer removes the ordinary member controls,
    // or a control remains enabled and permits a save request.
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const { container } = render(<CurrentSession auth={viewerAuthFixture} data={viewerCurrentSessionData} />);
    const desktopScope = within(getDesktop(container));

    expect(desktopScope.getByRole("link", { name: "승인 상태" })).toHaveAttribute("href", "/app/pending");
    expect(desktopScope.getByRole("link", { name: /모임 질문/ })).toHaveAttribute("href", "/app/session/current?panel=board");
    expect(desktopScope.getByRole("link", { name: /서평/ })).toHaveAttribute("href", "/app/session/current?panel=reviews");
    const records = desktopScope.getByText("내 기록과 참석자");
    expect(records.closest("details")).not.toHaveAttribute("open");
    await user.click(records);
    expect(records.closest("details")).toHaveAttribute("open");
    expect(desktopScope.queryByText(/변경 가능|모임 준비됨/)).not.toBeInTheDocument();
    expect(desktopScope.getByText("읽기 전용")).toBeVisible();

    for (const label of ["참석", "아직 미정", "불참", "진행률 저장", "질문 저장", "한줄평 저장", "서평 저장"]) {
      expect(desktopScope.getByRole("button", { name: label })).toBeDisabled();
    }
    expect(desktopScope.getByRole("slider", { name: "읽기 진행률" })).toBeDisabled();
    expect(desktopScope.getAllByRole("textbox").every((input) => input.hasAttribute("disabled"))).toBe(true);
    expect(desktopScope.getByRole("button", { name: "참석" })).toHaveStyle({ background: "var(--accent-soft)" });
    expect(desktopScope.getByDisplayValue("72")).toBeDisabled();
    expect(desktopScope.getByRole("textbox", { name: "질문 1 내용" })).toHaveValue("API에서 온 내 질문");
    expect(desktopScope.getByRole("textbox", { name: "한줄평 내용" })).toHaveValue("API에서 온 한줄평");
    expect(desktopScope.getByRole("textbox", { name: "서평 내용" })).toHaveValue("API에서 온 장문 서평");
    expect(desktopScope.queryByText("읽기 전용 모임 상세")).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps host member prep controls without the desktop host context shortcut", () => {
    const { container } = render(
      <CurrentSession auth={{ ...activeMemberAuthFixture, role: "HOST" }} data={currentSessionData} />,
    );
    const desktopScope = within(getDesktop(container));

    expect(desktopScope.getByRole("button", { name: "참석" })).toBeInTheDocument();
    expect(desktopScope.getByRole("button", { name: "진행률 저장" })).toBeInTheDocument();
    expect(desktopScope.queryByText("호스트 맥락")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "모임 운영으로" })).not.toBeInTheDocument();
  });

  it("keeps saved viewer values in disabled mobile member controls without mutations", async () => {
    // Production break caught: mobile viewer-only segments omit ordinary controls,
    // or a visible control is enabled and can invoke a save request.
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    render(<CurrentSession auth={viewerAuthFixture} data={viewerCurrentSessionData} />);

    const mobileScope = within(await screen.findByTestId("current-session-mobile"));

    expect(mobileScope.getByRole("link", { name: "승인 상태" })).toHaveAttribute("href", "/app/pending");
    expect(mobileScope.getByRole("link", { name: /모임 질문/ })).toHaveAttribute("href", "/app/session/current?panel=board");
    expect(mobileScope.getByRole("link", { name: /서평/ })).toHaveAttribute("href", "/app/session/current?panel=reviews");
    const records = mobileScope.getByText("내 기록과 참석자");
    expect(records.closest("details")).not.toHaveAttribute("open");
    await user.click(records);
    expect(records.closest("details")).toHaveAttribute("open");
    expect(mobileScope.queryByText(/변경 가능|모임 준비됨/)).not.toBeInTheDocument();
    expect(mobileScope.getByText("읽기 전용")).toBeVisible();

    for (const label of ["참석", "아직 미정", "불참", "진행률 저장", "질문 저장"]) {
      expect(mobileScope.getByRole("button", { name: label })).toBeDisabled();
    }
    expect(mobileScope.getByRole("slider", { name: "읽기 진행률" })).toBeDisabled();
    // Production break caught: replacing the saved progress with a default value hides a viewer's actual check-in.
    expect(mobileScope.getByDisplayValue("72")).toBeDisabled();
    expect(mobileScope.getAllByRole("textbox").every((input) => input.hasAttribute("disabled"))).toBe(true);
    expect(mobileScope.getByRole("button", { name: "참석" })).toHaveStyle({ background: "var(--accent)" });
    expect(mobileScope.getByRole("textbox", { name: "질문 1 내용" })).toHaveValue("API에서 온 내 질문");
    expect(mobileScope.queryByText("읽기 전용 모임 상세")).not.toBeInTheDocument();

    await user.click(mobileScope.getByRole("button", { name: "내 기록" }));

    expect(mobileScope.getByRole("textbox", { name: "한줄평 내용" })).toHaveValue("API에서 온 한줄평");
    expect(mobileScope.getByRole("textbox", { name: "한줄평 내용" })).toBeDisabled();
    expect(mobileScope.getByRole("button", { name: "한줄평 저장" })).toBeDisabled();
    expect(mobileScope.getByRole("textbox", { name: "서평 내용" })).toHaveValue("API에서 온 장문 서평");
    expect(mobileScope.getByRole("textbox", { name: "서평 내용" })).toBeDisabled();
    expect(mobileScope.getByRole("button", { name: "서평 저장" })).toBeDisabled();
    expect(mobileScope.getAllByRole("textbox").every((input) => input.hasAttribute("disabled"))).toBe(true);
    expect(
      mobileScope.getByText("둘러보기 멤버는 이번 모임 내용은 읽을 수 있지만, 참석자 피드백 문서와 작성 기능은 제한됩니다."),
    ).toBeVisible();
    expect(mobileScope.queryByText("모임 후 호스트가 피드백 문서를 업로드하면 정식 멤버에게 열립니다.")).not.toBeInTheDocument();

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("renders mobile session structure on the first render", () => {
    const { container } = render(<CurrentSession data={currentSessionData} />);

    const mobile = screen.getByTestId("current-session-mobile");

    expect(mobile).toBeInTheDocument();
    expect(container.querySelector(".rm-current-session-desktop")).toBeInTheDocument();
    expect(
      within(within(mobile).getByRole("group", { name: "모임 보기" }))
        .getAllByRole("button")
        .map((tab) => tab.textContent),
    ).toEqual(["내 준비", "내 기록", "함께 읽기"]);
    expect(within(mobile).getByRole("button", { name: "내 준비" })).toHaveAttribute("aria-pressed", "true");
    expect(within(mobile).getByRole("button", { name: "함께 읽기" })).toHaveAttribute("aria-pressed", "false");
    expect(within(mobile).getByRole("button", { name: "내 기록" })).toHaveAttribute("aria-pressed", "false");
    for (const label of ["참석", "아직 미정", "불참"]) {
      expect(within(mobile).getByRole("button", { name: label })).toHaveStyle({
        minHeight: "44px",
        padding: "0 6px",
        fontSize: "var(--type-size-control)",
        borderColor: "var(--line)",
        background: "transparent",
        color: "var(--text-2)",
      });
    }
    expect(within(mobile).getByRole("textbox", { name: "질문 1 내용" })).toHaveValue("API에서 온 내 질문");
    expect(within(mobile).getByText("참석자 · 1/2")).toBeInTheDocument();
    expect(within(mobile).getByText(/현재 미응답 · 질문 제출 마감/)).toHaveClass("small");
    expect(within(mobile).getByText("내 준비 상태와 호스트 운영 확인에 사용됩니다.")).toHaveClass("small");
    expect(within(mobile).getByText("녹음을 원하지 않으면 모임 중 언제든 알려 주세요.")).toHaveClass("small");
    expect(within(mobile).queryByText("제외")).not.toBeInTheDocument();

    const ids = Array.from(container.querySelectorAll("[id]"), (element) => element.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("matches the standalone current-session design details", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 3, 20, 0, 0, 0));

    const designedData: CurrentSessionResponse = {
      currentSession: {
        ...currentSessionData.currentSession!,
        sessionNumber: 14,
        date: "2026-04-23",
        meetingUrl: "https://meet.google.com/readmates-test",
        meetingPasscode: "currentpass",
      },
    };

    const { container } = render(<CurrentSession data={designedData} />);
    const desktopScope = within(getDesktop(container));
    const mobileScope = within(screen.getByTestId("current-session-mobile"));

    expect(desktopScope.getByRole("group", { name: "No.14 · D-3 · 이번 모임" })).toBeInTheDocument();
    expect(desktopScope.getByText("D-3")).toHaveClass("rm-session-identity__chip", "rm-state", "rm-state--pending");
    const mobileIdentity = mobileScope.getByRole("group", { name: "No.14 · D-3 · 이번 모임" });
    expect(mobileIdentity).toBeInTheDocument();
    expect(within(mobileIdentity).getByText("D-3")).toHaveClass(
      "rm-session-identity__chip",
      "rm-state",
      "rm-state--pending",
    );
    expect(desktopScope.queryByText(/This session/i)).not.toBeInTheDocument();
    expect(desktopScope.getByText("이번 모임에 참석하시나요?")).toHaveClass("h4", "editorial");
    expect(desktopScope.getByText("어디까지 읽으셨어요?")).toHaveClass("h4", "editorial");
    expect(desktopScope.getByText("질문 작성")).toBeInTheDocument();
    expect(desktopScope.queryByText("Question")).not.toBeInTheDocument();
    expect(desktopScope.getByText("이번 달 내 질문")).toHaveClass("h4", "editorial");
    expect(desktopScope.queryByRole("button", { name: /질문 우선순위/ })).not.toBeInTheDocument();
    expect(desktopScope.getByRole("textbox", { name: "질문 1 내용" })).toBeInTheDocument();
    expect(desktopScope.getByRole("link", { name: "미팅 입장" })).toHaveAttribute(
      "href",
      "https://meet.google.com/readmates-test",
    );
    expect(desktopScope.getByText("입장 번호 currentpass")).toBeInTheDocument();
    expect(desktopScope.getByText("녹음을 원하지 않으면 모임 중 언제든 알려 주세요.")).toHaveClass("small");
    expect(desktopScope.getByText("음성만 · 자동 정리 참고용")).toBeInTheDocument();
    expect([...container.querySelectorAll(".desktop-only .rm-avatar-chip img")].map((image) => image.getAttribute("src"))).toContain(
      "/assets/reader/letters.webp#14",
    );
    expect(container.querySelector(".desktop-only .rm-avatar-chip")).toHaveClass("rm-avatar-chip--artwork");
    expect(container.querySelector(".desktop-only .rm-avatar-chip")).not.toHaveAttribute("data-rsvp-status");
    expect(
      desktopScope.getByText("참석자 · 1/2").closest("section")?.querySelector(".rm-avatar-chip"),
    ).toHaveAttribute("data-avatar-size-role", "member");
    expect(desktopScope.getByText("우")).toBeVisible();
    expect(desktopScope.getByText("수")).toBeVisible();
  });

  it("omits the meeting action when no meeting details are registered", () => {
    render(
      <CurrentSession
        data={{
          currentSession: {
            ...currentSessionData.currentSession!,
            meetingUrl: null,
            meetingPasscode: null,
          },
        }}
      />,
    );

    expect(screen.queryByRole("link", { name: "미팅 입장" })).not.toBeInTheDocument();
    expect(screen.queryByText(/Passcode/)).not.toBeInTheDocument();
  });

  it("updates personal form state when a different current session is rendered", () => {
    const nextSessionData: CurrentSessionResponse = {
      currentSession: {
        ...currentSessionData.currentSession!,
        sessionId: "session-8",
        sessionNumber: 8,
        title: "8회차 모임 · 다음 테스트 책",
        bookTitle: "다음 테스트 책",
        myCheckin: {
          readingProgress: 21,
        },
        myQuestions: [
          {
            priority: 1,
            text: "새 모임 질문",
            draftThought: "새 모임 초안",
            authorName: "이멤버5",
            authorShortName: "수",
            avatarKey: "cloud-green-book",
          },
        ],
        myOneLineReview: {
          text: "새 모임 한줄평",
        },
        myLongReview: {
          body: "새 모임 장문 서평",
        },
      },
    };
    const { container, rerender } = render(<CurrentSession data={currentSessionData} />);
    const desktopScope = () => within(getDesktop(container));

    expect(desktopScope().queryByLabelText(removedLabel("체크", "인 메모"))).not.toBeInTheDocument();

    rerender(<CurrentSession data={nextSessionData} />);

    expect(desktopScope().getByText("다음 테스트 책")).toBeInTheDocument();
    expect(desktopScope().getByDisplayValue("21")).toBeInTheDocument();
    expect(desktopScope().queryByLabelText(removedLabel("체크", "인 메모"))).not.toBeInTheDocument();
    expect(desktopScope().getByText("새 모임 질문")).toBeInTheDocument();
    expect(desktopScope().queryByDisplayValue("새 모임 초안")).not.toBeInTheDocument();
    expect(desktopScope().queryByRole("button", { name: "질문 2 삭제" })).not.toBeInTheDocument();
    expect(desktopScope().getByRole("textbox", { name: "질문 1 내용" })).toHaveValue("새 모임 질문");
    expect(desktopScope().getByRole("textbox", { name: "질문 2 내용" })).toHaveValue("");
    expect(desktopScope().getByDisplayValue("새 모임 장문 서평")).toBeInTheDocument();
    expect(desktopScope().getByRole("textbox", { name: "한줄평 내용" })).toHaveValue("새 모임 한줄평");
  });

  it("shows post-session prep, roster, and shared board layers", async () => {
    const user = userEvent.setup();

    const { container } = render(<CurrentSession data={currentSessionData} />);
    const desktopScope = within(getDesktop(container));

    const longReviewHeading = desktopScope.getByText("이 책에 남기고 싶은 글");
    expect(desktopScope.getByText("서평 작성")).toBeInTheDocument();
    expect(desktopScope.getByText("이 책을 한 문장으로")).toBeInTheDocument();
    expect(longReviewHeading).toBeInTheDocument();
    expect(desktopScope.getByText("참석자 · 1/2")).toBeInTheDocument();
    expect(getDesktop(container).querySelector('[data-reader-icon="talk"]')).toBeInTheDocument();
    expect(desktopScope.getByText("함께 읽기 · 다른 멤버의 기록")).toBeInTheDocument();
    const boardTabs = within(desktopScope.getByLabelText("함께 읽기"));
    expect(boardTabs.getByRole("button", { name: /질문 · 1/ })).toBeInTheDocument();
    expect(desktopScope.queryByText(removedLabel("읽기 ", "흔적"))).not.toBeInTheDocument();
    expect(boardTabs.getByRole("button", { name: /서평 · 1/ })).toBeInTheDocument();
    expect(boardTabs.queryByRole("button", { name: /한줄평/ })).not.toBeInTheDocument();
    expect(boardTabs.queryByRole("button", { name: /하이라이트/ })).not.toBeInTheDocument();
    expect(desktopScope.getByText("API에서 온 질문")).toBeInTheDocument();
    expect(
      desktopScope.getByText("API에서 온 질문").closest("article")?.querySelector(".rm-avatar-chip"),
    ).toHaveAttribute("data-avatar-size-role", "dense");
    expect(desktopScope.queryByText(/분류는 세계를 이해하기 위한 도구일까요/)).not.toBeInTheDocument();

    await user.click(desktopScope.getByRole("button", { name: /서평 · 1/ }));
    expect(desktopScope.getByText("API에서 온 공동 서평")).toBeInTheDocument();
    expect(
      desktopScope.getByText("API에서 온 공동 서평").closest("article")?.querySelector(".rm-avatar-chip"),
    ).toHaveAttribute("data-avatar-size-role", "dense");
  });

  it("moves the shared board tabs with keyboard arrow keys", async () => {
    const user = userEvent.setup();
    const { container } = render(<CurrentSession data={currentSessionData} />);
    const desktopScope = within(getDesktop(container));

    const questionTab = desktopScope.getByRole("button", { name: /질문 · 1/ });
    questionTab.focus();
    expect(questionTab).toHaveFocus();

    await user.keyboard("{ArrowRight}");

    expect(desktopScope.getByRole("button", { name: /서평 · 1/ })).toHaveAttribute("aria-pressed", "true");
    expect(desktopScope.getByRole("button", { name: /서평 · 1/ })).toHaveFocus();
    expect(desktopScope.getByText("API에서 온 공동 서평")).toBeInTheDocument();

    await user.keyboard("{End}");

    expect(desktopScope.getByRole("button", { name: /서평 · 1/ })).toHaveAttribute("aria-pressed", "true");
    expect(desktopScope.getByText("API에서 온 공동 서평")).toBeInTheDocument();
  });

  it("splits the mobile member session into prep, shared board, and records segments", async () => {
    const user = userEvent.setup();

    render(<CurrentSession data={currentSessionData} />);

    const mobile = await screen.findByTestId("current-session-mobile");
    const mobileScope = within(mobile);

    expect(mobileScope.getByRole("button", { name: "내 준비" })).toHaveAttribute("aria-pressed", "true");
    expect(mobileScope.getByRole("button", { name: "함께 읽기" })).toHaveAttribute("aria-pressed", "false");
    expect(mobileScope.getByRole("button", { name: "내 기록" })).toHaveAttribute("aria-pressed", "false");
    expect(mobileScope.getByRole("button", { name: "진행률 저장" })).toBeInTheDocument();
    expect(mobileScope.queryByLabelText(removedLabel("체크", "인 메모"))).not.toBeInTheDocument();
    expect(mobileScope.getByRole("button", { name: "질문 저장" })).toBeInTheDocument();
    expect(mobileScope.queryByRole("textbox", { name: "서평 내용" })).not.toBeInTheDocument();

    await user.click(mobileScope.getByRole("button", { name: "함께 읽기" }));

    expect(mobileScope.getByRole("button", { name: "함께 읽기" })).toHaveAttribute("aria-pressed", "true");
    expect(mobileScope.getAllByText("1개")).toHaveLength(2);
    expect(mobileScope.getByText("API에서 온 질문")).toBeInTheDocument();
    expect(mobileScope.queryByText(removedLabel("읽기 ", "흔적"))).not.toBeInTheDocument();
    expect(mobileScope.getByText("API에서 온 공동 서평")).toBeVisible();
    expect(mobileScope.queryByText("API에서 온 공동 한줄평")).not.toBeInTheDocument();
    expect(mobileScope.queryByText("API에서 온 하이라이트")).not.toBeInTheDocument();
    expect(mobileScope.queryByRole("button", { name: "질문 저장" })).not.toBeInTheDocument();

    await user.click(mobileScope.getByRole("button", { name: "내 기록" }));

    expect(mobileScope.getByRole("button", { name: "내 기록" })).toHaveAttribute("aria-pressed", "true");
    expect(mobileScope.getByRole("textbox", { name: "한줄평 내용" })).toHaveValue("API에서 온 한줄평");
    expect(mobileScope.getByRole("button", { name: "한줄평 저장" })).toBeEnabled();
    expect(mobileScope.getByRole("textbox", { name: "서평 내용" })).toHaveValue("API에서 온 장문 서평");
    expect(mobileScope.queryByText("API에서 온 공동 한줄평")).not.toBeInTheDocument();
  });

  it("moves the mobile session segments with keyboard arrow keys", async () => {
    const user = userEvent.setup();

    render(<CurrentSession data={currentSessionData} />);

    const mobileScope = within(await screen.findByTestId("current-session-mobile"));
    const prepTab = mobileScope.getByRole("button", { name: "내 준비" });

    prepTab.focus();
    expect(prepTab).toHaveFocus();

    await user.keyboard("{ArrowRight}");

    expect(mobileScope.getByRole("button", { name: "내 기록" })).toHaveAttribute("aria-pressed", "true");
    expect(mobileScope.getByRole("button", { name: "내 기록" })).toHaveFocus();
    expect(mobileScope.getByRole("textbox", { name: "서평 내용" })).toHaveValue("API에서 온 장문 서평");

    await user.keyboard("{End}");

    expect(mobileScope.getByRole("button", { name: "함께 읽기" })).toHaveAttribute("aria-pressed", "true");
    expect(mobileScope.getByText("API에서 온 질문")).toBeInTheDocument();
  });

  it("preserves mobile save actions and feedback across session segments", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    render(<CurrentSession data={currentSessionData} />);

    const mobileScope = within(await screen.findByTestId("current-session-mobile"));

    await user.click(mobileScope.getByRole("button", { name: "진행률 저장" }));
    expect(await mobileScope.findByText("진행률 저장됨")).toHaveClass("small");

    await user.click(mobileScope.getByRole("button", { name: "질문 저장" }));
    expect(await mobileScope.findByText("질문 저장됨")).toHaveClass("small");

    await user.click(mobileScope.getByRole("button", { name: "내 기록" }));
    expect(mobileScope.getByText("모임 전후로 떠오른 생각을 자유롭게 남겨 주세요.")).toHaveClass("small");
    await user.clear(mobileScope.getByRole("textbox", { name: "한줄평 내용" }));
    await user.type(mobileScope.getByRole("textbox", { name: "한줄평 내용" }), "모바일에서 고친 한줄평");
    await user.click(mobileScope.getByRole("button", { name: "한줄평 저장" }));
    expect(await mobileScope.findByText("한줄평 저장됨")).toHaveClass("small");
    await user.click(mobileScope.getByRole("button", { name: "서평 저장" }));
    expect(await mobileScope.findByText("서평 저장됨")).toHaveClass("small");

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/bff/api/sessions/current/checkin",
      expect.objectContaining({
        body: JSON.stringify({ readingProgress: 72 }),
        method: "PUT",
      }),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/bff/api/sessions/current/one-line-reviews",
      expect.objectContaining({
        body: JSON.stringify({ text: "모바일에서 고친 한줄평" }),
        method: "POST",
      }),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/bff/api/sessions/current/questions",
      expect.objectContaining({
        body: JSON.stringify({
          questions: [
            { priority: 1, text: "API에서 온 내 질문" },
            { priority: 2, text: "API에서 온 내 질문 2" },
          ],
        }),
        method: "PUT",
      }),
    );
  });

  it("shows an empty state for empty shared board tabs", async () => {
    const user = userEvent.setup();
    const emptyBoardData: CurrentSessionResponse = {
      currentSession: {
        ...currentSessionData.currentSession!,
        board: {
          questions: [],
          longReviews: [],
        },
      },
    };

    render(<CurrentSession data={emptyBoardData} />);

    expect(screen.getByRole("button", { name: /질문 · 0/ })).toBeInTheDocument();
    expect(screen.getByText("아직 공유된 기록이 없습니다.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /서평 · 0/ }));
    expect(screen.getByText("아직 공유된 기록이 없습니다.")).toBeInTheDocument();
  });

  it("does not call save success for pure shared board tab changes", async () => {
    const user = userEvent.setup();
    const onSaveSuccess = vi.fn();

    const { container } = render(<CurrentSession data={currentSessionData} onSaveSuccess={onSaveSuccess} />);
    const desktopScope = within(getDesktop(container));
    const mobileScope = within(await screen.findByTestId("current-session-mobile"));

    await user.click(desktopScope.getByRole("button", { name: /서평 · 1/ }));
    await user.click(mobileScope.getByRole("button", { name: "함께 읽기" }));

    expect(onSaveSuccess).not.toHaveBeenCalled();
  });

  it("provides distinct accessible names for personal prep controls", () => {
    const { container } = render(<CurrentSession data={currentSessionData} />);
    const desktopScope = within(getDesktop(container));

    expect(desktopScope.getByRole("slider", { name: "읽기 진행률" })).toBeInTheDocument();
    expect(desktopScope.queryByRole("textbox", { name: removedLabel("체크", "인 메모") })).not.toBeInTheDocument();
    expect(desktopScope.getByRole("textbox", { name: "질문 1 내용" })).toBeInTheDocument();
    expect(desktopScope.getByRole("textbox", { name: "질문 2 내용" })).toBeInTheDocument();
    expect(desktopScope.queryByRole("textbox", { name: /초안 생각/ })).not.toBeInTheDocument();
    expect(desktopScope.getByRole("textbox", { name: "서평 내용" })).toBeInTheDocument();
    expect(desktopScope.getByRole("textbox", { name: "한줄평 내용" })).toBeEnabled();
    expect(desktopScope.getByRole("button", { name: "진행률 저장" })).toBeInTheDocument();
    expect(desktopScope.getByRole("button", { name: "질문 저장" })).toBeInTheDocument();
    expect(desktopScope.getByRole("button", { name: "서평 저장" })).toBeInTheDocument();
    expect(desktopScope.getByRole("button", { name: "한줄평 저장" })).toBeEnabled();
  });

  it("edits question rows inline and adds blank rows", async () => {
    const user = userEvent.setup();
    const dataWithMultipleQuestions: CurrentSessionResponse = {
      currentSession: {
        ...currentSessionData.currentSession!,
        myQuestions: [
          {
            priority: 1,
            text: "Q1 저장 질문",
            draftThought: "Q1 저장 초안",
            authorName: "이멤버5",
            authorShortName: "수",
            avatarKey: "cloud-green-book",
          },
          {
            priority: 2,
            text: "Q2 저장 질문",
            draftThought: "Q2 저장 초안",
            authorName: "이멤버5",
            authorShortName: "수",
            avatarKey: "cloud-green-book",
          },
        ],
      },
    };

    const { container } = render(<CurrentSession data={dataWithMultipleQuestions} />);
    const desktopScope = within(getDesktop(container));

    expect(desktopScope.getByRole("textbox", { name: "질문 1 내용" })).toHaveValue("Q1 저장 질문");
    expect(desktopScope.getByRole("textbox", { name: "질문 2 내용" })).toHaveValue("Q2 저장 질문");
    expect(desktopScope.queryByRole("textbox", { name: /초안 생각/ })).not.toBeInTheDocument();

    await user.click(desktopScope.getByRole("button", { name: /질문 추가/ }));

    expect(desktopScope.getByRole("textbox", { name: "질문 3 내용" })).toHaveValue("");
    expect(desktopScope.getByRole("button", { name: "질문 3 삭제" })).toBeInTheDocument();

    await user.type(desktopScope.getByRole("textbox", { name: "질문 3 내용" }), "Q3 새 질문");
    await user.clear(desktopScope.getByRole("textbox", { name: "질문 1 내용" }));
    await user.type(desktopScope.getByRole("textbox", { name: "질문 1 내용" }), "Q1 수정 질문");

    expect(desktopScope.getByRole("textbox", { name: "질문 1 내용" })).toHaveValue("Q1 수정 질문");
    expect(desktopScope.getByRole("textbox", { name: "질문 3 내용" })).toHaveValue("Q3 새 질문");

    await user.click(desktopScope.getByRole("button", { name: "질문 3 삭제" }));

    expect(desktopScope.queryByRole("textbox", { name: "질문 3 내용" })).not.toBeInTheDocument();
    expect(desktopScope.getByRole("textbox", { name: "질문 1 내용" })).toHaveValue("Q1 수정 질문");
    expect(desktopScope.getByRole("textbox", { name: "질문 2 내용" })).toHaveValue("Q2 저장 질문");
  });

  it("limits question inputs to five", async () => {
    const user = userEvent.setup();
    const { container } = render(<CurrentSession data={currentSessionData} />);
    const desktopScope = within(getDesktop(container));

    for (const questionNumber of [3, 4, 5]) {
      await user.click(desktopScope.getByRole("button", { name: /질문 추가/ }));
      await user.type(desktopScope.getByRole("textbox", { name: `질문 ${questionNumber} 내용` }), `추가 질문 ${questionNumber}`);
    }

    expect(desktopScope.getByRole("textbox", { name: "질문 5 내용" })).toHaveValue("추가 질문 5");
    expect(desktopScope.queryByRole("button", { name: /질문 추가/ })).not.toBeInTheDocument();
    expect(desktopScope.getByText("최대 5개까지 작성했어요")).toBeInTheDocument();
  });

  it("saves question edits with one or zero non-empty questions", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    const { container } = render(<CurrentSession data={currentSessionData} />);
    const desktopScope = within(getDesktop(container));

    await user.clear(desktopScope.getByRole("textbox", { name: "질문 2 내용" }));
    await user.click(desktopScope.getByRole("button", { name: "질문 저장" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/bff/api/sessions/current/questions",
        expect.objectContaining({
          body: JSON.stringify({ questions: [{ priority: 1, text: "API에서 온 내 질문" }] }),
          method: "PUT",
        }),
      );
    });

    await user.clear(desktopScope.getByRole("textbox", { name: "질문 1 내용" }));
    await user.click(desktopScope.getByRole("button", { name: "질문 저장" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/bff/api/sessions/current/questions",
        expect.objectContaining({
          body: JSON.stringify({ questions: [] }),
          method: "PUT",
        }),
      );
    });
  });

  it("keeps a question in the second slot when only question two is filled", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    const { container } = render(<CurrentSession data={currentSessionData} />);
    const desktopScope = within(getDesktop(container));

    await user.clear(desktopScope.getByRole("textbox", { name: "질문 1 내용" }));
    await user.click(desktopScope.getByRole("button", { name: "질문 저장" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/bff/api/sessions/current/questions",
        expect.objectContaining({
          body: JSON.stringify({ questions: [{ priority: 2, text: "API에서 온 내 질문 2" }] }),
          method: "PUT",
        }),
      );
    });
  });

  it("shows inline save feedback for checkin, question, and reviews", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const { container } = render(<CurrentSession data={currentSessionData} />);
    const desktopScope = within(getDesktop(container));

    await user.click(desktopScope.getByRole("button", { name: "참석" }));
    expect(await desktopScope.findByText("참석 의사 저장됨")).toHaveClass("small");

    await user.click(desktopScope.getByRole("button", { name: "진행률 저장" }));
    expect(await desktopScope.findByText("진행률 저장됨")).toHaveClass("small");

    await user.click(desktopScope.getByRole("button", { name: "질문 저장" }));
    expect(await desktopScope.findByText("질문 저장됨")).toHaveClass("small");

    await user.click(desktopScope.getByRole("button", { name: "서평 저장" }));
    expect(await desktopScope.findByText("서평 저장됨")).toHaveClass("small");

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/bff/api/sessions/current/rsvp",
      expect.objectContaining({
        body: JSON.stringify({ status: "GOING" }),
        method: "PATCH",
      }),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/bff/api/sessions/current/reviews",
      expect.objectContaining({
        body: JSON.stringify({ body: "API에서 온 장문 서평" }),
        method: "POST",
      }),
    );
  });

  it("saves an empty long review", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const { container } = render(<CurrentSession data={currentSessionData} />);
    const desktopScope = within(getDesktop(container));

    await user.clear(desktopScope.getByRole("textbox", { name: "서평 내용" }));
    await user.click(desktopScope.getByRole("button", { name: "서평 저장" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/bff/api/sessions/current/reviews",
        expect.objectContaining({
          body: JSON.stringify({ body: "" }),
          method: "POST",
        }),
      );
    });
    expect(await desktopScope.findByText("서평 저장됨")).toBeInTheDocument();
  });

  it("uses specific pending feedback while saving prep changes", async () => {
    const user = userEvent.setup();
    const checkinSave = deferred<Response>();
    vi.stubGlobal("fetch", vi.fn().mockReturnValue(checkinSave.promise));

    const { container } = render(<CurrentSession data={currentSessionData} />);
    const desktopScope = within(getDesktop(container));

    await user.click(desktopScope.getByRole("button", { name: "진행률 저장" }));

    expect(await desktopScope.findByText("진행률 변경사항을 저장하는 중")).toBeInTheDocument();
    expect(desktopScope.getByRole("button", { name: "진행률 저장" })).toBeDisabled();

    checkinSave.resolve(new Response(null, { status: 204 }));

    expect(await desktopScope.findByText("진행률 저장됨")).toBeInTheDocument();
  });

  it("restores the previous RSVP state when saving RSVP fails", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue({ ok: false });
    const onSaveSuccess = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const { container } = render(<CurrentSession data={currentSessionData} onSaveSuccess={onSaveSuccess} />);
    const desktopScope = within(getDesktop(container));

    expect(desktopScope.getByText("현재 상태: 미응답")).toBeInTheDocument();

    await user.click(desktopScope.getByRole("button", { name: "참석" }));

    expect(await desktopScope.findByText("참석 의사 저장 실패 · 다시 시도해 주세요")).toBeInTheDocument();
    expect(desktopScope.getByText("현재 상태: 미응답")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/bff/api/sessions/current/rsvp",
      expect.objectContaining({
        body: JSON.stringify({ status: "GOING" }),
        method: "PATCH",
      }),
    );
    expect(onSaveSuccess).not.toHaveBeenCalled();
  });

  it("calls save success after saving prep items", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    const onSaveSuccess = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const { container } = render(<CurrentSession data={currentSessionData} onSaveSuccess={onSaveSuccess} />);
    const desktopScope = within(getDesktop(container));

    await user.click(desktopScope.getByRole("button", { name: "진행률 저장" }));
    await desktopScope.findByText("진행률 저장됨");

    await user.click(desktopScope.getByRole("button", { name: "질문 저장" }));
    await desktopScope.findByText("질문 저장됨");

    expect(onSaveSuccess).toHaveBeenCalledTimes(2);
  });
});
