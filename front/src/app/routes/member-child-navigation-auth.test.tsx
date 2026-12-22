import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { preparationKey } from "@/features/current-session/queries/preparation-drafts";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import { AuthContext } from "@/src/app/auth-state";
import { createReadmatesQueryClient } from "@/src/app/query-client";
import { currentSessionContractFixture } from "@/tests/unit/api-contract-fixtures";
import { memberRoutes } from "./member";

// A sibling page whose loader only needs auth, so each test starts from a real child of the club layout.
vi.mock("@/features/feedback/route/reflections-route", () => ({
  ReflectionsRoute: () => <h1>두 모임의 대화</h1>,
}));

const club = "/clubs/reading-sai/app";
const reflections = club + "/me/reflections";

const firstReader: AuthMeResponse = {
  authenticated: true,
  userId: "user-first",
  membershipId: "membership-first",
  clubId: "club-1",
  email: "first@example.test",
  displayName: "첫독자",
  accountName: "첫독자",
  role: "MEMBER",
  membershipStatus: "ACTIVE",
  approvalState: "ACTIVE",
};
const secondReader: AuthMeResponse = {
  ...firstReader,
  userId: "user-second",
  membershipId: "membership-second",
  email: "second@example.test",
  displayName: "둘째독자",
  accountName: "둘째독자",
};
const inactiveReader: AuthMeResponse = { ...firstReader, membershipStatus: "INACTIVE", approvalState: "INACTIVE" };
const anonymousReader: AuthMeResponse = {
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

const authApi = "/api/bff/api/auth/me";
const guestApi = "/api/bff/api/public/clubs/reading-sai/browse";

const guestShell = {
  clubName: "읽는 모임",
  tagline: "함께 읽습니다",
  navigation: {
    home: "OPEN",
    current: "OPEN",
    notes: "OPEN",
    archive: "OPEN",
    sessionDetail: "OPEN",
    personalSpace: "PREVIEW",
    personalRecords: "PREVIEW",
    settings: "LOCKED",
    notifications: "LOCKED",
    feedback: "LOCKED",
    host: "DENY",
  },
};

const meeting = currentSessionContractFixture.currentSession;
const currentSession = {
  ...meeting,
  myOneLineReview: null,
  attendees: [firstReader, secondReader].map((reader) => ({
    ...meeting.attendees[0],
    membershipId: reader.membershipId,
    displayName: reader.displayName,
    accountName: reader.accountName,
    role: "MEMBER",
  })),
};

let client: QueryClient;
let signedIn: AuthMeResponse;
let requests: string[];
let failures: Map<string, ResponseInit>;

function responseFor(pathname: string) {
  switch (pathname) {
    case "/api/bff/api/auth/me": return signedIn;
    case "/api/bff/api/public/clubs/reading-sai/browse": return guestShell;
    case "/api/bff/api/sessions/current": return { currentSession };
    case "/api/bff/api/sessions/current/one-line-reviews":
    case "/api/bff/api/sessions/upcoming": return [];
    default: return { items: [], nextCursor: null };
  }
}

function authRequests() {
  return requests.filter((url) => url.startsWith("/api/bff/api/auth/me"));
}

function lineDraftKey(reader: AuthMeResponse) {
  return [...preparationKey(reader.userId, "reading-sai", reader.membershipId, meeting.sessionId), "oneLineReview"];
}

/** Opens the club app as the reader this tab first saw; `signedIn` can then change as it would from another tab. */
function openAs(reader: AuthMeResponse, path: string) {
  signedIn = reader;
  const router = createMemoryRouter(memberRoutes(client), { initialEntries: [path] });
  render(
    <QueryClientProvider client={client}>
      <AuthContext.Provider value={{ status: "ready", auth: reader }}>
        <RouterProvider router={router} />
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
  return async (nextPath: string) => {
    requests = [];
    await act(() => router.navigate(nextPath));
  };
}

describe("club access while moving between member pages of one club", () => {
  beforeEach(() => {
    client = createReadmatesQueryClient();
    requests = [];
    failures = new Map();
    const NativeRequest = globalThis.Request;
    vi.stubGlobal("Request", class extends NativeRequest {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        super(input, init === undefined ? init : { ...init, signal: undefined });
      }
    });
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL) => {
      requests.push(String(input));
      const { pathname } = new URL(String(input), "http://localhost");
      const failure = failures.get(pathname);
      if (failure) return Promise.resolve(new Response("unavailable", failure));
      return Promise.resolve(new Response(JSON.stringify(responseFor(pathname)), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }));
    }));
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };
  });

  afterEach(() => {
    cleanup();
    client.clear();
    window.sessionStorage.clear();
    Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
    Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
    vi.unstubAllGlobals();
  });

  it("shows the guest preview when the membership was deactivated since the last page", async () => {
    const navigate = openAs(firstReader, reflections);
    expect(await screen.findByRole("heading", { name: "두 모임의 대화" })).toBeVisible();

    signedIn = inactiveReader;
    await navigate(club + "/me");

    expect(await screen.findByRole("heading", { name: "내 공간" })).toBeVisible();
    expect(screen.getByRole("link", { name: "멤버로 시작" })).toBeVisible();
    expect(screen.queryByRole("navigation", { name: "앱 내비게이션" })).toBeNull();
    expect(authRequests()).toEqual(["/api/bff/api/auth/me?clubSlug=reading-sai"]);
    expect(requests.filter((url) => !authRequests().includes(url))).toEqual([
      "/api/bff/api/public/clubs/reading-sai/browse",
    ]);
  });

  it("restores the member layout when the membership became active since the last page", async () => {
    const navigate = openAs(inactiveReader, club + "/me");
    expect(await screen.findByRole("heading", { name: "내 공간" })).toBeVisible();

    signedIn = firstReader;
    await navigate(reflections);

    expect(await screen.findByRole("heading", { name: "두 모임의 대화" })).toBeVisible();
    expect(screen.getByRole("navigation", { name: "앱 내비게이션" })).toBeVisible();
    expect(authRequests()).toHaveLength(1);
  });

  it("gives home and its one-line draft to the account that is signed in now", async () => {
    const user = userEvent.setup();
    const navigate = openAs(firstReader, reflections);
    expect(await screen.findByRole("heading", { name: "두 모임의 대화" })).toBeVisible();
    client.setQueryData(lineDraftKey(firstReader), ["첫독자의 초안"]);

    signedIn = secondReader;
    // The URL has no query change here: that alone would make the router reload the layout.
    await navigate(club);

    await user.click(await screen.findByRole("button", { name: "한줄평" }));
    expect(authRequests()).toHaveLength(1);
    await user.click(await screen.findByRole("button", { name: "한줄평 쓰기" }));
    const line = await screen.findByRole("textbox", { name: "한줄평 내용" });
    expect(line).toHaveValue("");
    await user.type(line, "둘째독자의 문장");

    expect(client.getQueryData(lineDraftKey(secondReader))).toEqual(["둘째독자의 문장"]);
    expect(client.getQueryData(lineDraftKey(firstReader))).toBeUndefined();
    expect(screen.getAllByRole("button", { name: "둘째독자 계정 메뉴" }).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "첫독자 계정 메뉴" })).toBeNull();
  });

  it("follows host role changes in both directions", async () => {
    const host: AuthMeResponse = { ...firstReader, role: "HOST" };
    const navigate = openAs(host, reflections);
    expect(await screen.findByRole("heading", { name: "두 모임의 대화" })).toBeVisible();
    expect(screen.getAllByRole("link", { name: "호스트 화면" }).length).toBeGreaterThan(0);

    signedIn = firstReader;
    await navigate(club);
    expect(await screen.findByRole("button", { name: "한줄평" })).toBeVisible();
    expect(screen.queryByRole("link", { name: "호스트 화면" })).toBeNull();
    expect(authRequests()).toHaveLength(1);

    signedIn = host;
    await navigate(reflections);
    expect(await screen.findByRole("heading", { name: "두 모임의 대화" })).toBeVisible();
    expect(screen.getAllByRole("link", { name: "호스트 화면" }).length).toBeGreaterThan(0);
    expect(authRequests()).toHaveLength(1);
  });

  it.each([
    { name: "shell 429", path: guestApi, init: { status: 429, headers: { "Retry-After": "7" } }, guidance: "7초 뒤에 다시 시도해 주세요." },
    { name: "shell 503", path: guestApi, init: { status: 503 }, guidance: "잠시 후 다시 시도해 주세요." },
    { name: "notes 503", path: guestApi + "/notes/sessions", init: { status: 503 }, guidance: "잠시 후 다시 시도해 주세요." },
  ])("keeps the guest menu and recovers notes in place after a $name", async ({ path, init, guidance }) => {
    const user = userEvent.setup();
    const navigate = openAs(anonymousReader, club + "/archive");
    expect(await screen.findByRole("navigation", { name: "앱 내비게이션" })).toBeVisible();

    failures.set(path, init);
    await navigate(club + "/notes");

    expect(await screen.findByRole("heading", { name: "공개 기록을 불러오지 못했습니다." })).toBeVisible();
    expect(screen.getByText(guidance)).toBeVisible();
    expect(screen.getByRole("navigation", { name: "앱 내비게이션" })).toBeVisible();
    expect(screen.getByRole("navigation", { name: "앱 탭" })).toBeVisible();
    expect(authRequests()).toHaveLength(1);
    expect(requests.filter((url) => url === guestApi)).toHaveLength(1);
    expect(requests.filter((url) => !url.startsWith(authApi) && !url.startsWith(guestApi))).toEqual([]);

    // A retry that fails again must stay retryable.
    requests = [];
    await user.click(screen.getByRole("button", { name: "다시 시도" }));
    await waitFor(() => expect(requests.some((url) => url.startsWith(path))).toBe(true));
    expect(await screen.findByRole("button", { name: "다시 시도" })).toBeEnabled();

    failures.clear();
    requests = [];
    await user.click(screen.getByRole("button", { name: "다시 시도" }));

    expect(await screen.findByRole("heading", { name: "클럽 노트" })).toBeVisible();
    expect(screen.queryByRole("heading", { name: "공개 기록을 불러오지 못했습니다." })).toBeNull();
    expect(requests).toEqual([
      authApi + "?clubSlug=reading-sai",
      guestApi,
      guestApi + "/notes/sessions?limit=20",
      guestApi + "/notes/feed?limit=20",
    ]);
  });

  it.each([
    { name: "an auth 503", path: authApi, status: 503, heading: "서비스 연결이 원활하지 않습니다.", expected: [authApi + "?clubSlug=reading-sai"] },
    { name: "a guest shell 404", path: guestApi, status: 404, heading: "페이지를 찾을 수 없습니다.", expected: [authApi + "?clubSlug=reading-sai", guestApi] },
  ])("still replaces the club layout after $name", async ({ path, status, heading, expected }) => {
    const navigate = openAs(anonymousReader, club + "/archive");
    expect(await screen.findByRole("navigation", { name: "앱 내비게이션" })).toBeVisible();

    failures.set(path, { status });
    await navigate(club + "/notes");

    expect(await screen.findByRole("heading", { name: heading })).toBeVisible();
    expect(screen.queryByRole("navigation", { name: "앱 내비게이션" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "공개 기록을 불러오지 못했습니다." })).toBeNull();
    expect(requests).toEqual(expected);
  });
});
