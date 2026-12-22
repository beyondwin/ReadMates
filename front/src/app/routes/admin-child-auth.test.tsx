import { QueryClient } from "@tanstack/react-query";
import { createMemoryRouter, generatePath } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ADMIN_CLUB_DETAIL_ROUTE,
  ADMIN_ROUTES,
} from "@/features/platform-admin/model/admin-route-catalog";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import { adminRoutes } from "./admin";

// The first case loads the real lazy route chunks.
const CHUNK_TIMEOUT = 15_000;
const TEST_TIMEOUT = 20_000;

const AUTH_PATH = "/api/bff/api/auth/me";
const ADMIN_API_PREFIX = "/api/bff/api/admin/";

const adminPaths = [...ADMIN_ROUTES, ADMIN_CLUB_DETAIL_ROUTE].map((route) =>
  generatePath(`/admin/${route.path}`, { clubId: "club-1" }),
);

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
  platformAdmin: null,
};

const adminAuth: AuthMeResponse = {
  ...memberAuth,
  platformAdmin: { userId: "user-member", email: "member@example.test", role: "OWNER" },
};

const operatorAuth: AuthMeResponse = {
  ...memberAuth,
  userId: "user-operator",
  platformAdmin: { userId: "user-operator", email: "operator@example.test", role: "OPERATOR" },
};

const anonymousAuth: AuthMeResponse = {
  authenticated: false,
  userId: null,
  membershipId: null,
  clubId: null,
  accountName: null,
  email: null,
  displayName: null,
  role: null,
  membershipStatus: null,
  approvalState: "ANONYMOUS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function stubApi(respondAuth: () => Response | Promise<Response>) {
  const requests: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    requests.push(url);
    return url === AUTH_PATH ? respondAuth() : json({ items: [] });
  }));
  return {
    authRequests: () => requests.filter((url) => url === AUTH_PATH),
    adminRequests: () => requests.filter((url) => url.startsWith(ADMIN_API_PREFIX)),
  };
}

/** Records document navigations, which jsdom cannot perform. Call it before creating the router. */
function stubDocumentNavigation() {
  const { origin, href, pathname, search, hash } = window.location;
  const page = { origin, href, pathname, search, hash, assign: vi.fn(), replace: vi.fn() };
  vi.stubGlobal("window", new Proxy(window, {
    get(target, key) {
      if (key === "location") return page;
      const value: unknown = Reflect.get(target, key);
      return typeof value === "function" ? value.bind(target) : value;
    },
  }));
  return page;
}

async function enter(path: string) {
  const router = createMemoryRouter(
    [...adminRoutes(new QueryClient()), { path: "/app", element: null }, { path: "/login", element: null }],
    { initialEntries: [path] },
  );
  await vi.waitFor(() => expect(router.state.initialized).toBe(true), { timeout: CHUNK_TIMEOUT });
  return router;
}

describe("admin child route access", () => {
  beforeEach(() => {
    const NativeRequest = globalThis.Request;
    vi.stubGlobal("Request", class RouterTestRequest extends NativeRequest {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        super(input, init === undefined ? init : { ...init, signal: undefined });
      }
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each(adminPaths)("sends a member away from %s without any admin request", async (path) => {
    const api = stubApi(() => json(memberAuth));
    const router = await enter(path);

    expect(router.state.location.pathname).toBe("/app");
    expect(api.adminRequests()).toEqual([]);
    expect(api.authRequests()).toHaveLength(1);
    router.dispose();
  }, TEST_TIMEOUT);

  it("sends an anonymous visitor to login with the requested admin address", async () => {
    const api = stubApi(() => json(anonymousAuth));
    const router = await enter("/admin/support?clubId=club-1");

    expect(router.state.location.pathname).toBe("/login");
    expect(new URLSearchParams(router.state.location.search).get("returnTo")).toBe("/admin/support?clubId=club-1");
    expect(api.adminRequests()).toEqual([]);
    router.dispose();
  }, TEST_TIMEOUT);

  it("keeps a failed access check on the admin error boundary without reading admin data", async () => {
    const api = stubApi(() => json({}, 500));
    const router = await enter("/admin/health");

    expect(Object.keys(router.state.errors ?? {})).toEqual(["app-admin"]);
    expect(router.state.location.pathname).toBe("/admin/health");
    expect(api.adminRequests()).toEqual([]);
    expect(api.authRequests()).toHaveLength(1);
    router.dispose();
  }, TEST_TIMEOUT);

  it.each([
    ["/admin/today", "operations/cases"],
    ["/admin/clubs", "clubs"],
    ["/admin/health", "health/snapshot"],
    ["/admin/notifications", "notifications/snapshot"],
    ["/admin/ai-ops", "ai-generation/capabilities"],
    ["/admin/support?clubId=club-1", "support/grants?clubId=club-1"],
    ["/admin/audit", "audit/events"],
    ["/admin/analytics", "analytics/overview"],
    ["/admin/clubs/club-1", "clubs/club-1/operations"],
  ])("checks access again before %s reads its data", async (path, endpoint) => {
    stubApi(() => json(adminAuth));
    const router = await enter("/admin");

    let allow!: (response: Response) => void;
    const api = stubApi(() => new Promise<Response>((resolve) => { allow = resolve; }));
    const navigation = router.navigate(path);
    await vi.waitFor(() => expect(api.authRequests()).toHaveLength(1), { timeout: CHUNK_TIMEOUT });
    expect(api.adminRequests()).toEqual([]);

    allow(json(adminAuth));
    await navigation;

    expect(router.state.errors).toBeNull();
    expect(`${router.state.location.pathname}${router.state.location.search}`).toBe(path);
    expect(api.adminRequests().some((url) => url.startsWith(`${ADMIN_API_PREFIX}${endpoint}`))).toBe(true);
    expect(api.authRequests()).toHaveLength(1);
    router.dispose();
  }, TEST_TIMEOUT);

  it("passes the route params through to the club detail loader", async () => {
    stubApi(() => json(adminAuth));
    const router = await enter("/admin/clubs/club-1");

    expect(Object.values(router.state.loaderData)).toContainEqual({ clubId: "club-1" });
    router.dispose();
  }, TEST_TIMEOUT);

  it("stops the next admin page after the platform role is removed", async () => {
    stubApi(() => json(adminAuth));
    const router = await enter("/admin/clubs");
    const api = stubApi(() => json(memberAuth));

    await router.navigate("/admin/health");

    expect(router.state.location.pathname).toBe("/app");
    expect(api.adminRequests()).toEqual([]);
    router.dispose();
  }, TEST_TIMEOUT);

  it.each(["/admin/health", "/admin/today", "/admin/clubs/club-1", "/admin/support?clubId=club-1"])(
    "opens %s as a new document after another tab signed in to a different admin account",
    async (path) => {
      const page = stubDocumentNavigation();
      stubApi(() => json(adminAuth));
      const router = await enter("/admin/clubs");
      const api = stubApi(() => json(operatorAuth));

      await router.navigate(path);

      expect(page.assign).toHaveBeenCalledExactlyOnceWith(path);
      expect(page.replace).not.toHaveBeenCalled();
      expect(router.state.location.pathname).toBe("/admin/clubs");
      expect(api.authRequests()).toHaveLength(1);
      expect(api.adminRequests()).toEqual([]);
      router.dispose();

      // The new document starts with an empty cache and stays on the page.
      const reopened = await enter(path);
      expect(`${reopened.state.location.pathname}${reopened.state.location.search}`).toBe(path);
      expect(Object.values(reopened.state.loaderData)).toContainEqual(operatorAuth);
      expect(api.authRequests()).toHaveLength(2);
      expect(page.assign).toHaveBeenCalledOnce();
      reopened.dispose();
    },
    TEST_TIMEOUT,
  );
});
