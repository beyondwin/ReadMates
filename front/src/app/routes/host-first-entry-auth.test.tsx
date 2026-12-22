import { QueryClient } from "@tanstack/react-query";
import { createMemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import { requireHostLoaderAuth } from "@/features/host/route/host-loader-auth";
import { loadMemberAppAuth } from "@/shared/auth/member-app-loader";
import { hostRoutes } from "./host";

const chunks = vi.hoisted(() => ({ dataLoads: 0, auths: [] as unknown[] }));

vi.mock("@/src/app/host-routes/members-route-element", () => ({ HostMembersRouteElement: () => null }));
vi.mock("@/features/host/route/host-members-data", () => ({
  hostMembersLoaderFactory: () => {
    chunks.dataLoads += 1;
    return async (args: Parameters<typeof requireHostLoaderAuth>[0]) => {
      chunks.auths.push(await requireHostLoaderAuth(args));
      return null;
    };
  },
}));
vi.mock("@/features/meeting-round/route/round-route", () => ({ RoundRoute: () => null }));
vi.mock("@/features/current-session/route/current-session-data", () => ({
  currentSessionLoader: async (args: Parameters<typeof loadMemberAppAuth>[0]) => {
    chunks.auths.push((await loadMemberAppAuth(args)).auth);
    return null;
  },
}));

const hostAuth: AuthMeResponse = {
  authenticated: true,
  userId: "user-host",
  membershipId: "membership-host",
  clubId: "club-alpha",
  accountName: "Host",
  email: "host@example.test",
  displayName: "Host",
  role: "HOST",
  membershipStatus: "ACTIVE",
  approvalState: "ACTIVE",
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

function stubAuth(auth: AuthMeResponse) {
  const fetchMock = vi.fn((input: RequestInfo | URL) => {
    void input;
    return Promise.resolve(
      new Response(JSON.stringify(auth), { status: 200, headers: { "Content-Type": "application/json" } }),
    );
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function enter(path: string) {
  const router = createMemoryRouter(
    [...hostRoutes(new QueryClient()), { path: "/clubs/:clubSlug/app", element: null }],
    { initialEntries: [path] },
  );
  await vi.waitFor(() => expect(router.state.initialized).toBe(true), { timeout: 5_000 });
  return router;
}

describe("scoped host first entry auth", () => {
  beforeEach(() => {
    chunks.dataLoads = 0;
    chunks.auths = [];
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

  it.each(["/clubs/alpha/app/host/members", "/clubs/alpha/app/host/sessions/session-1/round"])(
    "authenticates once for the layout, guard, and data loader at %s",
    async (path) => {
      const fetchMock = stubAuth(hostAuth);
      const router = await enter(path);

      expect(router.state.errors).toBeNull();
      expect(chunks.auths).toEqual([hostAuth]);
      expect(fetchMock.mock.calls.map(([input]) => String(input))).toEqual(["/api/bff/api/auth/me?clubSlug=alpha"]);
      router.dispose();
    },
  );

  it.each([
    ["anonymous", anonymousAuth],
    ["viewer", { ...hostAuth, role: "MEMBER", membershipStatus: "VIEWER", approvalState: "VIEWER" }],
    ["downgraded member", { ...hostAuth, role: "MEMBER" }],
  ] as [string, AuthMeResponse][])("redirects %s before loading the protected data chunk", async (_label, auth) => {
    stubAuth(auth);
    const router = await enter("/clubs/alpha/app/host/members");

    expect(router.state.location.pathname).toBe("/clubs/alpha/app");
    expect(chunks.dataLoads).toBe(0);
    expect(chunks.auths).toEqual([]);
    router.dispose();
  });

  it("authenticates again on the next navigation and honours a role downgrade", async () => {
    stubAuth(hostAuth);
    const router = await enter("/clubs/alpha/app/host/members");
    const downgraded = stubAuth({ ...hostAuth, role: "MEMBER" });

    await router.navigate("/clubs/alpha/app/host/sessions/session-1/round");

    expect(downgraded).toHaveBeenCalled();
    expect(router.state.location.pathname).toBe("/clubs/alpha/app");
    expect(chunks.auths).toEqual([hostAuth]);
    router.dispose();
  });

  it("gives the layout and the page the same new host after an account switch, with one auth request", async () => {
    stubAuth(hostAuth);
    const router = await enter("/clubs/alpha/app/host/members");
    const otherHost: AuthMeResponse = {
      ...hostAuth,
      userId: "user-other-host",
      membershipId: "membership-other-host",
      email: "other-host@example.test",
      displayName: "Other host",
    };
    const switched = stubAuth(otherHost);

    await router.navigate("/clubs/alpha/app/host/sessions/session-1/round");

    expect(router.state.errors).toBeNull();
    expect(router.state.loaderData["club-app-host"]).toEqual(otherHost);
    expect(chunks.auths).toEqual([hostAuth, otherHost]);
    expect(switched.mock.calls.map(([input]) => String(input))).toEqual(["/api/bff/api/auth/me?clubSlug=alpha"]);
    router.dispose();
  });

  it("honours a role downgrade on a host page that has no loader of its own", async () => {
    stubAuth(hostAuth);
    const router = await enter("/clubs/alpha/app/host/members");
    const downgraded = stubAuth({ ...hostAuth, role: "MEMBER" });

    await router.navigate("/clubs/alpha/app/host/unknown-page");

    expect(router.state.location.pathname).toBe("/clubs/alpha/app");
    expect(downgraded).toHaveBeenCalledTimes(1);
    router.dispose();
  });
});
