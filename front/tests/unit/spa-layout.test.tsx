import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render as testingLibraryRender, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createMemoryRouter, MemoryRouter, Route, Routes, useLocation, useLoaderData } from "react-router";
import { RouterProvider } from "react-router/dom";
import { AuthProvider } from "@/src/app/auth-context";
import { AppRouteLayout, PublicRouteLayout } from "@/src/app/layouts";
import { ClubMemberAppRouteLayout } from "@/src/app/layouts/club-app-route-layout";
import { Link } from "@/src/app/router-link";
import { RequireMemberApp } from "@/src/app/route-guards";
import { anonymousAuth } from "@/src/app/auth-state";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";

const hostAuth: AuthMeResponse = {
  authenticated: true,
  userId: "host-1",
  membershipId: "membership-host",
  clubId: "club-1",
  email: "host@example.com",
  displayName: "김호스트",
  accountName: "호스트",
  role: "HOST",
  membershipStatus: "ACTIVE",
  approvalState: "ACTIVE",
};

const suspendedMemberAuth: AuthMeResponse = {
  authenticated: true,
  userId: "member-1",
  membershipId: "membership-member",
  clubId: "club-1",
  email: "member@example.com",
  displayName: "이멤버",
  accountName: "멤버",
  role: "MEMBER",
  membershipStatus: "SUSPENDED",
  approvalState: "SUSPENDED",
};

const activeMemberAuth: AuthMeResponse = {
  authenticated: true,
  userId: "member-2",
  membershipId: "membership-active-member",
  clubId: "club-2",
  email: "member2@example.com",
  displayName: "클럽멤버",
  accountName: "멤버2",
  role: "MEMBER",
  membershipStatus: "ACTIVE",
  approvalState: "ACTIVE",
};

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
};

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });

  return { promise, resolve, reject };
}

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

function CurrentLocationText() {
  const location = useLocation();

  return <span>{`${location.pathname}${location.search}${location.hash}`}</span>;
}

function ClubAppLayoutFromLoader() {
  const access = useLoaderData() as {
    auth: AuthMeResponse;
    allowed: boolean;
  };

  return <AppRouteLayout scopedAuth={access.auth} />;
}

function render(ui: ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });

  return testingLibraryRender(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("SPA AppRouteLayout", () => {
  it("scrolls public route navigation to the top", async () => {
    const scrollTo = vi.fn();
    Object.defineProperty(window, "scrollTo", { configurable: true, value: scrollTo });
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route element={<PublicRouteLayout />}>
            <Route
              path="/"
              element={
                <main>
                  <Link to="/about">클럽 소개로 이동</Link>
                </main>
              }
            />
            <Route path="/about" element={<main>club page</main>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    scrollTo.mockClear();
    await user.click(screen.getByRole("link", { name: "클럽 소개로 이동" }));

    expect(await screen.findByText("club page")).toBeInTheDocument();
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "auto" });
  });

  it("renders the member app shell for suspended members", async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = input.toString();

      if (url === "/api/bff/api/auth/me") {
        return Promise.resolve(jsonResponse(suspendedMemberAuth));
      }

      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={["/app/session/current"]}>
          <Routes>
            <Route
              path="/app"
              element={
                <RequireMemberApp>
                  <AppRouteLayout />
                </RequireMemberApp>
              }
            >
              <Route path="session/current" element={<main>current session page</main>} />
            </Route>
            <Route path="/app/pending" element={<main>pending page</main>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText("current session page")).toBeInTheDocument();
    expect(screen.queryByText("pending page")).not.toBeInTheDocument();

    const nav = screen.getByRole("navigation", { name: "앱 내비게이션" });
    expect(within(nav).getByRole("link", { name: "홈" })).toHaveAttribute("href", "/app");
    expect(within(nav).getByRole("link", { name: "이번 모임" })).toHaveAttribute("aria-current", "page");
  });

  it("keeps host users on member chrome while they are in the member workspace", async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = input.toString();

      if (url === "/api/bff/api/auth/me") {
        return Promise.resolve(jsonResponse(hostAuth));
      }

      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={["/app"]}>
          <Routes>
            <Route path="/app" element={<AppRouteLayout />}>
              <Route index element={<main>member child</main>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText("member child")).toBeInTheDocument();

    const nav = screen.getByRole("navigation", { name: "앱 내비게이션" });
    expect(within(nav).getAllByRole("link").map((link) => link.textContent)).toEqual([
      "홈",
      "이번 모임",
      "노트",
      "모임 기록",
      "내 공간",
    ]);
    expect(screen.getAllByRole("link", { name: "호스트 화면" }).map((link) => link.getAttribute("href"))).toEqual([
      "/app/host",
      "/app/host",
    ]);
    expect(screen.getAllByRole("link", { name: "호스트 화면" }).map((link) => link.textContent)).toEqual(["", ""]);
    const accountTriggers = screen.getAllByRole("button", { name: "김호스트 계정 메뉴" });
    expect(accountTriggers).toHaveLength(2);
    expect(new Set(accountTriggers.map((trigger) => trigger.getAttribute("aria-controls"))).size).toBe(2);
    expect(accountTriggers[0].closest(".desktop-only")).toBeInTheDocument();
    expect(accountTriggers[1].closest(".mobile-only")).toBeInTheDocument();

    const tabs = screen.getByRole("navigation", { name: "앱 탭" });
    expect(within(tabs).getAllByRole("link").map((tab) => tab.textContent)).toEqual([
      "홈",
      "이번 모임",
      "노트",
      "모임 기록",
      "내 공간",
    ]);
    expect(within(tabs).queryByRole("link", { name: "모임" })).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith("/api/bff/api/sessions/current", expect.anything());

    const appContent = document.querySelector(".app-content");
    expect(appContent?.querySelector(":scope > .rm-route-reveal")).toBeInTheDocument();
    expect(appContent?.querySelector(".topnav")).not.toBeInTheDocument();
  });

  it("uses club-app loader auth while a redundant scoped request remains pending", async () => {
    const redundantScopedRequest = createDeferred<Response>();
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = input.toString();

      if (url === "/api/bff/api/auth/me") {
        return Promise.resolve(jsonResponse(hostAuth));
      }

      if (url === "/api/bff/api/auth/me?clubSlug=reading-sai") {
        return redundantScopedRequest.promise;
      }

      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);
    const router = createMemoryRouter(
      [
        {
          id: "club-app",
          path: "/clubs/:clubSlug/app",
          loader: () => ({ auth: activeMemberAuth, allowed: true }),
          element: <ClubAppLayoutFromLoader />,
          children: [{ index: true, element: <main>scoped member child</main> }],
        },
      ],
      { initialEntries: ["/clubs/reading-sai/app"] },
    );

    render(
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>,
    );

    expect(await screen.findByText("scoped member child")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "클럽멤버 계정 메뉴" })).toHaveLength(2);
    expect(screen.queryByRole("link", { name: "호스트 화면" })).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith(
      "/api/bff/api/auth/me?clubSlug=reading-sai",
      expect.anything(),
    );
  });

  it("keeps both guest club-app headers free of persistent conversion actions", async () => {
    const router = createMemoryRouter(
      [
        {
          path: "/clubs/:clubSlug/app",
          loader: () => ({ audience: "GUEST", auth: anonymousAuth, club: null }),
          element: <ClubMemberAppRouteLayout />,
          children: [{ path: "archive", element: <main>guest archive child</main> }],
        },
      ],
      { initialEntries: ["/clubs/reading-sai/app/archive?view=report#sessions"] },
    );

    render(<RouterProvider router={router} />);

    expect(await screen.findByText("guest archive child")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "둘러보기" })).toHaveAttribute("href", "/clubs/reading-sai/app");
    expect(document.querySelector(".m-tabbar")).toBeNull();
    expect(screen.queryByLabelText("게스트 계정")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "공개 홈으로 나가기" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "멤버로 시작" })).not.toBeInTheDocument();
  });

  it.each([
    ["ACTIVE", "archive"],
    ["VIEWER", "archive"],
    ["SUSPENDED", "pending"],
  ] as const)("switches to the appropriate route for a %s membership", async (status, target) => {
    const user = userEvent.setup();
    const scopedAuth: AuthMeResponse = {
      ...activeMemberAuth,
      currentMembership: {
        membershipId: "membership-active-member",
        clubId: "club-2",
        clubSlug: "reading-sai",
        displayName: "클럽멤버",
        avatarKey: "cloud-green-book",
        role: "MEMBER",
        membershipStatus: "ACTIVE",
        approvalState: "ACTIVE",
      },
      joinedClubs: [
        {
          clubId: "club-2",
          clubSlug: "reading-sai",
          clubName: "읽는사이",
          membershipId: "membership-active-member",
          role: "MEMBER",
          status: "ACTIVE",
          primaryHost: "reading-sai.example.test",
        },
        {
          clubId: "club-3",
          clubSlug: "sample-book-club",
          clubName: "샘플 북클럽",
          membershipId: "membership-sample",
          role: "HOST",
          status,
          primaryHost: null,
        },
      ],
    };
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = input.toString();

      if (url === "/api/bff/api/auth/me") {
        return Promise.resolve(jsonResponse(hostAuth));
      }

      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={["/clubs/reading-sai/app/archive"]}>
          <Routes>
            <Route
              path="/clubs/:clubSlug/app"
              element={<AppRouteLayout scopedAuth={scopedAuth} />}
            >
              <Route path="pending" element={<CurrentLocationText />} />
              <Route
                path="archive"
                element={
                  <main>
                    archive child <CurrentLocationText />
                  </main>
                }
              />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText(/archive child/)).toBeInTheDocument();
    await user.selectOptions(await screen.findByLabelText("클럽 전환"), "sample-book-club");

    expect(await screen.findByText("/clubs/sample-book-club/app/" + target)).toBeInTheDocument();
  });

  it("keeps host users on member mobile chrome after opening archive from the member workspace", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = input.toString();

      if (url === "/api/bff/api/auth/me") {
        return Promise.resolve(jsonResponse(hostAuth));
      }

      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={["/app"]}>
          <Routes>
            <Route path="/app" element={<AppRouteLayout />}>
              <Route index element={<main>member child</main>} />
              <Route path="archive" element={<main>archive child</main>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText("member child")).toBeInTheDocument();

    const tabs = screen.getByRole("navigation", { name: "앱 탭" });
    await user.click(within(tabs).getByRole("link", { name: "모임 기록" }));

    expect(await screen.findByText("archive child")).toBeInTheDocument();
    expect(within(tabs).getAllByRole("link").map((tab) => tab.textContent)).toEqual([
      "홈",
      "이번 모임",
      "노트",
      "모임 기록",
      "내 공간",
    ]);
    expect(within(tabs).getByRole("link", { name: "모임 기록" })).toHaveAttribute("aria-current", "page");
    expect(screen.getAllByRole("link", { name: "호스트 화면" }).map((link) => link.getAttribute("href"))).toEqual([
      "/app/host",
      "/app/host",
    ]);
    expect(screen.queryByRole("link", { name: "멤버 화면으로" })).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith("/api/bff/api/sessions/current", expect.anything());
  });

  it("keeps active hosts on host mobile chrome for archive routes", async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = input.toString();

      if (url === "/api/bff/api/auth/me") {
        return Promise.resolve(jsonResponse(hostAuth));
      }

      if (url === "/api/bff/api/sessions/current") {
        return Promise.resolve(
          jsonResponse({
            currentSession: {
              sessionId: "session-6",
            },
          }),
        );
      }

      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={["/app/archive"]}>
          <Routes>
            <Route path="/app" element={<AppRouteLayout />}>
              <Route path="archive" element={<main>archive child</main>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText("archive child")).toBeInTheDocument();

    const desktopNav = screen.getByRole("navigation", { name: "앱 내비게이션" });
    expect(within(desktopNav).getByRole("link", { name: "모임 기록" })).toHaveAttribute("aria-current", "page");
    await waitFor(() => {
      expect(screen.getAllByRole("link", { name: "호스트 화면" })).toHaveLength(1);
    });
    expect(screen.getByRole("link", { name: "호스트 화면" })).toHaveAttribute("href", "/app/host");

    expect(screen.getByText("모임 기록")).toBeInTheDocument();
    const memberReturn = screen.getByRole("link", { name: "멤버 화면으로" });
    expect(memberReturn).toHaveAttribute("href", "/app");
    expect(memberReturn).toHaveClass("m-hdr-link--icon");
    expect(memberReturn.textContent).toBe("");

    const tabs = screen.getByRole("navigation", { name: "앱 탭" });
    await waitFor(() => {
      expect(within(tabs).getAllByRole("link").map((tab) => tab.textContent)).toEqual([
        "모임 운영",
        "회차",
        "멤버",
        "마감·기록",
      ]);
    });
    expect(within(tabs).getByRole("link", { name: "회차" })).toHaveAttribute(
      "href",
      "/app/host/sessions",
    );
    expect(within(tabs).getByRole("link", { name: "마감·기록" })).toHaveAttribute("href", "/app/host/sessions/session-6/closing");
  });

  it("keeps active hosts on host mobile chrome for feedback document routes", async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = input.toString();

      if (url === "/api/bff/api/auth/me") {
        return Promise.resolve(jsonResponse(hostAuth));
      }

      if (url === "/api/bff/api/sessions/current") {
        return Promise.resolve(
          jsonResponse({
            currentSession: {
              sessionId: "session-6",
            },
          }),
        );
      }

      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={["/app/feedback/session-1"]}>
          <Routes>
            <Route path="/app" element={<AppRouteLayout />}>
              <Route path="feedback/:sessionId" element={<main>feedback child</main>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText("feedback child")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getAllByRole("banner").find((element) => element.classList.contains("m-hdr"))).toHaveAttribute(
        "data-workspace",
        "host",
      );
    });
    const mobileHeader = screen.getAllByRole("banner").find((element) => element.classList.contains("m-hdr"));
    expect(mobileHeader).toBeDefined();
    expect(within(mobileHeader!).getByText("기록")).toBeInTheDocument();
    const backLink = within(mobileHeader!).getByRole("link", { name: "뒤로" });
    expect(backLink).toHaveAttribute("href", "/app/archive?view=report");
    expect(backLink.textContent).toBe("뒤로");
    expect(backLink).not.toHaveClass("m-hdr-back--icon");

    const tabs = screen.getByRole("navigation", { name: "앱 탭" });
    await waitFor(() => {
      expect(within(tabs).getAllByRole("link").map((tab) => tab.textContent)).toEqual([
        "모임 운영",
        "회차",
        "멤버",
        "마감·기록",
      ]);
    });
    expect(within(tabs).getByRole("link", { name: "마감·기록" })).toHaveAttribute("href", "/app/host/sessions/session-6/closing");
  });

  it("keeps host edit disabled while the current session tab target is loading", async () => {
    const currentSession = createDeferred<Response>();
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url = input.toString();

        if (url === "/api/bff/api/auth/me") {
          return Promise.resolve(jsonResponse(hostAuth));
        }

        if (url === "/api/bff/api/sessions/current") {
          return currentSession.promise;
        }

        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={["/app/host"]}>
          <Routes>
            <Route path="/app/host" element={<AppRouteLayout />}>
              <Route index element={<main>host child</main>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText("host child")).toBeInTheDocument();

    expect(screen.getAllByRole("link", { name: "멤버 화면으로" }).map((link) => link.getAttribute("href"))).toEqual([
      "/app",
      "/app",
    ]);

    const tabs = screen.getByRole("navigation", { name: "앱 탭" });
    expect(within(tabs).queryByRole("link", { name: "회차" })).not.toBeInTheDocument();
    expect(within(tabs).getByLabelText("모임 불러오는 중")).toHaveAttribute("aria-disabled", "true");
    expect(within(tabs).getByText("확인 중")).toBeInTheDocument();

    currentSession.resolve(
      jsonResponse({
        currentSession: {
          sessionId: "session-6",
        },
      }),
    );

    await waitFor(() => {
      expect(within(tabs).getByRole("link", { name: "회차" })).toHaveAttribute(
        "href",
        "/app/host/sessions",
      );
    });
  });

  it("keeps host edit disabled when the current session lookup fails", async () => {
    const currentSession = createDeferred<Response>();
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = input.toString();

      if (url === "/api/bff/api/auth/me") {
        return Promise.resolve(jsonResponse(hostAuth));
      }

      if (url === "/api/bff/api/sessions/current") {
        return currentSession.promise;
      }

      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={["/app/host"]}>
          <Routes>
            <Route path="/app/host" element={<AppRouteLayout />}>
              <Route index element={<main>host child</main>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText("host child")).toBeInTheDocument();
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith("/api/bff/api/sessions/current", expect.anything());
    });

    await act(async () => {
      currentSession.reject(new Error("current session unavailable"));
    });

    const tabs = screen.getByRole("navigation", { name: "앱 탭" });
    expect(within(tabs).queryByRole("link", { name: "회차" })).not.toBeInTheDocument();
    expect(await within(tabs).findByRole("button", { name: "모임 다시 확인" })).toBeEnabled();
  });

  it("renders a shell-aware member loading skeleton while auth is unresolved", () => {
    const currentAuth = createDeferred<Response>();
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url = input.toString();

        if (url === "/api/bff/api/auth/me") {
          return currentAuth.promise;
        }

        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={["/app"]}>
          <Routes>
            <Route
              path="/app"
              element={
                <RequireMemberApp>
                  <AppRouteLayout />
                </RequireMemberApp>
              }
            >
              <Route index element={<main>member child</main>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(screen.getByRole("status")).toHaveTextContent("멤버 화면을 확인하는 중");
    expect(document.querySelector(".rm-route-loading--member")).toBeInTheDocument();
    expect(document.querySelector(".rm-loading-member-desk")).toBeInTheDocument();
    expect(screen.queryByText("member child")).not.toBeInTheDocument();
  });
});
