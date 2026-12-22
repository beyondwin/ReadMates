import { QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { RouterProvider } from "react-router/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import { signalSessionExpired } from "@/shared/auth/session-expiry";
import { AuthProvider } from "./auth-context";
import { anonymousAuth, useAuth, useAuthActions } from "./auth-state";
import { createReadmatesRouter } from "./router";

// The first case loads the real lazy route chunks.
const CHUNK_TIMEOUT = 15_000;
const TEST_TIMEOUT = 20_000;

const AUTH_PATH = "/api/bff/api/auth/me";
const ADMIN_API_PREFIX = "/api/bff/api/admin/";

const memberAuth: AuthMeResponse = {
  authenticated: true,
  userId: "user-member",
  membershipId: "membership-member",
  clubId: "club-alpha",
  accountName: "Member",
  email: "member@example.test",
  displayName: "Member",
  role: "MEMBER",
  membershipStatus: "ACTIVE",
  approvalState: "ACTIVE",
  joinedClubs: [],
  platformAdmin: null,
};

const adminAuth: AuthMeResponse = {
  ...memberAuth,
  userId: "user-admin",
  platformAdmin: { userId: "user-admin", email: "admin@example.test", role: "OWNER" },
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function apiBody(url: string): unknown {
  // Club-scoped and club-selection reads are different requests from the common account check.
  if (url.startsWith(`${AUTH_PATH}?`)) return memberAuth;
  const path = url.split("?")[0].replace(ADMIN_API_PREFIX, "");
  if (path === "summary") {
    return {
      platformRole: "OWNER", activeClubCount: 0, domainActionRequiredCount: 0, domains: [], domainsRequiringAction: [],
    };
  }
  if (path === "operations/cases") {
    return {
      schema: "admin.operation_cases.v1",
      generatedAt: "2026-08-04T00:05:00Z",
      counts: { open: 0, critical: 0, assignedToMe: 0, snoozed: 0 },
      sources: [], items: [], nextCursor: null,
    };
  }
  if (path === "support/grants") return [];
  return { items: [], nextCursor: null, summary: { sourceUnavailableCount: 0 } };
}

type PendingAuth = { resolve: (response: Response) => void; reject: (reason: Error) => void };

/** Holds every common account check until the test answers it, so simultaneous checks are all counted. */
function stubApi() {
  const authRequests: PendingAuth[] = [];
  const adminRequests: string[] = [];
  vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL) => {
    const url = String(input);
    if (url === AUTH_PATH) {
      return new Promise<Response>((resolve, reject) => { authRequests.push({ resolve, reject }); });
    }
    if (url.startsWith(ADMIN_API_PREFIX)) adminRequests.push(url);
    return Promise.resolve(json(apiBody(url)));
  }));
  return { authRequests, adminRequests };
}

function AuthProbe() {
  const state = useAuth();
  const { markLoggedOut, refreshAuth } = useAuthActions();
  return (
    <>
      <button type="button" data-testid="auth" onClick={() => void refreshAuth()}>
        {state.status === "ready" ? `ready:${state.auth.userId ?? "anonymous"}` : state.status}
      </button>
      <button type="button" data-testid="logout" onClick={markLoggedOut}>logout</button>
    </>
  );
}

type App = ReturnType<typeof createReadmatesRouter>;
const openApps: App[] = [];

function createApp(path: string): App {
  window.history.pushState({}, "", path);
  const app = createReadmatesRouter();
  openApps.push(app);
  return app;
}

/** Composes the app like main.tsx. StrictMode is left out because only development runs its effects twice. */
function openApp(path: string) {
  const { router, queryClient, takeInitialAuth } = createApp(path);
  render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider takeInitialAuth={takeInitialAuth}>
        <AuthProbe />
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  );
  return router;
}

async function answer(request: PendingAuth, auth: AuthMeResponse) {
  await act(async () => { request.resolve(json(auth)); });
}

function findAdminShell() {
  return screen.findByRole("link", { name: "본문으로 건너뛰기" }, { timeout: CHUNK_TIMEOUT });
}

const temporaryFailures: [string, (request: PendingAuth) => void][] = [
  ["a server error", (request) => request.resolve(json({}, 500))],
  ["a network error", (request) => request.reject(new TypeError("network failure"))],
];

function waitForAdminError(router: App["router"]) {
  return waitFor(
    () => expect(Object.keys(router.state.errors ?? {})).toEqual(["app-admin"]),
    { timeout: CHUNK_TIMEOUT },
  );
}

beforeEach(() => {
  const NativeRequest = globalThis.Request;
  vi.stubGlobal("Request", class RouterTestRequest extends NativeRequest {
    constructor(input: RequestInfo | URL, init?: RequestInit) {
      super(input, init === undefined ? init : { ...init, signal: undefined });
    }
  });
});

afterEach(() => {
  cleanup();
  for (const { router, queryClient } of openApps.splice(0)) {
    router.dispose();
    queryClient.clear();
  }
  vi.unstubAllGlobals();
  window.history.pushState({}, "", "/");
});

describe("first visit to an admin page", () => {
  it.each(["/admin/support", "/admin/today"])("checks the account once for the router and the provider at %s", async (path) => {
    const api = stubApi();
    openApp(path);

    expect(api.authRequests).toHaveLength(1);
    expect(screen.getByTestId("auth")).toHaveTextContent("loading");
    expect(api.adminRequests).toEqual([]);

    await answer(api.authRequests[0], adminAuth);

    expect(await findAdminShell()).toBeInTheDocument();
    expect(screen.getByTestId("auth")).toHaveTextContent("ready:user-admin");
    expect(api.authRequests).toHaveLength(1);
  }, TEST_TIMEOUT);

  it("keeps a member signed in while the admin guard sends them to their clubs", async () => {
    const api = stubApi();
    const router = openApp("/admin/support");
    expect(api.authRequests).toHaveLength(1);

    await answer(api.authRequests[0], memberAuth);

    await waitFor(() => expect(router.state.location.pathname).toBe("/app"), { timeout: CHUNK_TIMEOUT });
    expect(screen.getByTestId("auth")).toHaveTextContent("ready:user-member");
    expect(api.authRequests).toHaveLength(1);
    expect(api.adminRequests).toEqual([]);
  }, TEST_TIMEOUT);

  it("sends an anonymous visitor to login with the requested address", async () => {
    const api = stubApi();
    const router = openApp("/admin/support?clubId=club-1");
    expect(api.authRequests).toHaveLength(1);

    await answer(api.authRequests[0], anonymousAuth);

    await waitFor(() => expect(router.state.location.pathname).toBe("/login"), { timeout: CHUNK_TIMEOUT });
    expect(new URLSearchParams(router.state.location.search).get("returnTo")).toBe("/admin/support?clubId=club-1");
    expect(screen.getByTestId("auth")).toHaveTextContent("ready:anonymous");
    expect(api.adminRequests).toEqual([]);
  }, TEST_TIMEOUT);

  it.each(temporaryFailures)("recovers the provider once after %s and keeps the admin error", async (_failure, fail) => {
    const api = stubApi();
    const router = openApp("/admin/support");
    expect(api.authRequests).toHaveLength(1);

    await act(async () => { fail(api.authRequests[0]); });

    await waitForAdminError(router);
    await waitFor(() => expect(api.authRequests).toHaveLength(2));
    expect(screen.getByTestId("auth")).toHaveTextContent("loading");

    await answer(api.authRequests[1], adminAuth);

    await waitFor(() => expect(screen.getByTestId("auth")).toHaveTextContent("ready:user-admin"));
    // The provider's account does not open the page that the loader refused.
    expect(Object.keys(router.state.errors ?? {})).toEqual(["app-admin"]);
    expect(api.authRequests).toHaveLength(2);
    expect(api.adminRequests).toEqual([]);

    // Going to login and back runs the loader's own check again. The provider must still know the account.
    await act(async () => { await router.navigate("/login"); });
    expect(router.state.location.pathname).toBe("/login");
    act(() => { void router.navigate(-1); });
    await waitFor(() => expect(api.authRequests).toHaveLength(3), { timeout: CHUNK_TIMEOUT });
    expect(api.adminRequests).toEqual([]);
    await answer(api.authRequests[2], adminAuth);

    expect(await findAdminShell()).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/admin/support");
    expect(screen.getByTestId("auth")).toHaveTextContent("ready:user-admin");
    expect(api.authRequests).toHaveLength(3);
  }, TEST_TIMEOUT);

  it.each(temporaryFailures)("stops as anonymous when the second check also ends in %s", async (_failure, fail) => {
    const api = stubApi();
    const router = openApp("/admin/support");

    await act(async () => { fail(api.authRequests[0]); });
    await waitFor(() => expect(api.authRequests).toHaveLength(2));
    await act(async () => { fail(api.authRequests[1]); });

    await waitForAdminError(router);
    await waitFor(() => expect(screen.getByTestId("auth")).toHaveTextContent("ready:anonymous"));
    expect(api.authRequests).toHaveLength(2);
    expect(api.adminRequests).toEqual([]);
  }, TEST_TIMEOUT);

  it.each([400, 401, 403, 429])("does not check again after a %i response", async (status) => {
    const api = stubApi();
    const router = openApp("/admin/support");

    await act(async () => { api.authRequests[0].resolve(json({}, status)); });

    await waitForAdminError(router);
    await waitFor(() => expect(screen.getByTestId("auth")).toHaveTextContent("ready:anonymous"));
    expect(api.authRequests).toHaveLength(1);
    expect(api.adminRequests).toEqual([]);
  }, TEST_TIMEOUT);

  it.each<[string, () => void, string]>([
    ["a logout", () => screen.getByTestId("logout").click(), "ready:anonymous"],
    ["a session expiry", () => signalSessionExpired("read"), "session_expired"],
  ])("lets %s win over the first check and its retry", async (_change, change, expected) => {
    const early = stubApi();
    const earlyRouter = openApp("/admin/support");
    act(change);
    await act(async () => { early.authRequests[0].resolve(json({}, 500)); });
    await waitForAdminError(earlyRouter);
    expect(early.authRequests).toHaveLength(1);
    expect(screen.getByTestId("auth")).toHaveTextContent(expected);
    cleanup();

    const late = stubApi();
    openApp("/admin/support");
    await act(async () => { late.authRequests[0].resolve(json({}, 500)); });
    await waitFor(() => expect(late.authRequests).toHaveLength(2));
    act(change);
    await answer(late.authRequests[1], adminAuth);
    expect(screen.getByTestId("auth")).toHaveTextContent(expected);
    expect(late.authRequests).toHaveLength(2);
  }, TEST_TIMEOUT);

  it("drops the retry's answer when a refresh started later", async () => {
    const api = stubApi();
    openApp("/admin/support");
    await act(async () => { api.authRequests[0].resolve(json({}, 500)); });
    await waitFor(() => expect(api.authRequests).toHaveLength(2));

    act(() => screen.getByTestId("auth").click());
    expect(api.authRequests).toHaveLength(3);
    await answer(api.authRequests[2], memberAuth);
    await waitFor(() => expect(screen.getByTestId("auth")).toHaveTextContent("ready:user-member"));

    await answer(api.authRequests[1], adminAuth);
    expect(screen.getByTestId("auth")).toHaveTextContent("ready:user-member");
  }, TEST_TIMEOUT);

  it("does not check again after the provider is gone", async () => {
    const api = stubApi();
    const router = openApp("/admin/support");
    cleanup();

    await act(async () => { api.authRequests[0].resolve(json({}, 500)); });

    await waitForAdminError(router);
    expect(api.authRequests).toHaveLength(1);
  }, TEST_TIMEOUT);

  it("checks again for a refresh and for every later admin page", async () => {
    const api = stubApi();
    const router = openApp("/admin/support");
    await answer(api.authRequests[0], adminAuth);
    await findAdminShell();

    act(() => screen.getByTestId("auth").click());
    expect(api.authRequests).toHaveLength(2);
    await answer(api.authRequests[1], adminAuth);

    act(() => { void router.navigate("/admin/today"); });
    await waitFor(() => expect(api.authRequests).toHaveLength(3));
    expect(router.state.location.pathname).toBe("/admin/support");
    await answer(api.authRequests[2], adminAuth);
    await waitFor(() => expect(router.state.location.pathname).toBe("/admin/today"), { timeout: CHUNK_TIMEOUT });
    expect(api.authRequests).toHaveLength(3);

    // The role was removed after the first check.
    act(() => { void router.navigate("/admin/support"); });
    await waitFor(() => expect(api.authRequests).toHaveLength(4));
    await answer(api.authRequests[3], memberAuth);
    await waitFor(() => expect(router.state.location.pathname).toBe("/app"), { timeout: CHUNK_TIMEOUT });
    expect(api.authRequests).toHaveLength(4);
  }, TEST_TIMEOUT);
});

describe("ownership of the first admin check", () => {
  it("belongs to one router and can be taken once", async () => {
    const api = stubApi();
    const first = createApp("/admin/support");
    const second = createApp("/admin/support");
    expect(api.authRequests).toHaveLength(2);

    const firstAuth = first.takeInitialAuth();
    const secondAuth = second.takeInitialAuth();
    expect(first.takeInitialAuth()).toBeUndefined();
    expect(second.takeInitialAuth()).toBeUndefined();

    api.authRequests[0].resolve(json(adminAuth));
    api.authRequests[1].resolve(json(memberAuth));
    await expect(firstAuth).resolves.toEqual(adminAuth);
    await expect(secondAuth).resolves.toEqual(memberAuth);
  }, TEST_TIMEOUT);

  it.each(["/auth/error", "/app", "/clubs/alpha/app"])(
    "is not filled by %s or by an admin page opened later",
    async (path) => {
      const api = stubApi();
      const { router, takeInitialAuth } = createApp(path);
      expect(api.authRequests).toHaveLength(0);

      void router.navigate("/admin/support");
      await waitFor(() => expect(api.authRequests).toHaveLength(1), { timeout: CHUNK_TIMEOUT });
      expect(takeInitialAuth()).toBeUndefined();
    },
    TEST_TIMEOUT,
  );
});
