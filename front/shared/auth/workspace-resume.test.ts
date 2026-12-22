import { afterEach, describe, expect, it, vi } from "vitest";
import { readmatesFetchResponse, ReadMatesWritesHeldError } from "@/shared/api/client";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import {
  checkWorkspaceAccess, holdWorkspaceWrites, rejectHeldWorkspaceWrites, type ResumeScope,
} from "./workspace-resume";

const club: ResumeScope = { kind: "club", clubSlug: "alpha" };
const legacy: ResumeScope = { kind: "legacy" };
const admin: ResumeScope = { kind: "admin" };

const memberAuth: AuthMeResponse = {
  authenticated: true,
  userId: "user-1",
  membershipId: "membership-1",
  clubId: "club-alpha",
  accountName: "Member",
  email: "member@example.test",
  displayName: "Member",
  role: "MEMBER",
  membershipStatus: "ACTIVE",
  approvalState: "ACTIVE",
  joinedClubs: [],
  platformAdmin: { userId: "user-1", email: "member@example.test", role: "OPERATOR" },
};

const withoutMembership: AuthMeResponse = {
  ...memberAuth,
  membershipId: null,
  clubId: null,
  displayName: null,
  role: null,
  membershipStatus: null,
  approvalState: "INACTIVE",
};

const signedOut: AuthMeResponse = {
  ...withoutMembership,
  authenticated: false,
  userId: null,
  email: null,
  accountName: null,
  approvalState: "ANONYMOUS",
  platformAdmin: null,
};

function stubBody(body: unknown) {
  const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(new Response(JSON.stringify(body))));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function check(scope: ResumeScope, expected = memberAuth) {
  return checkWorkspaceAccess(expected, scope, new AbortController().signal);
}

function without(field: keyof AuthMeResponse) {
  const body: Partial<AuthMeResponse> = { ...memberAuth };
  delete body[field];
  return body;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("checkWorkspaceAccess request", () => {
  it.each([
    ["club", club, "/api/bff/api/auth/me?clubSlug=alpha"],
    ["legacy", legacy, "/api/bff/api/auth/me"],
    ["admin", admin, "/api/bff/api/auth/me"],
  ] as const)("reads the %s scope without a cache, whatever page is open", async (_name, scope, url) => {
    const fetchMock = stubBody(memberAuth);
    vi.stubGlobal("location", { pathname: "/clubs/beta/app", search: "", hash: "", assign: vi.fn() });
    const { signal } = new AbortController();

    await expect(checkWorkspaceAccess(memberAuth, scope, signal)).resolves.toBe("same");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(url);
    const init = fetchMock.mock.calls[0]?.[1];
    expect(init?.method ?? "GET").toBe("GET");
    expect(init?.cache).toBe("no-store");
    expect(init?.signal).toBe(signal);
  });

  it("does not fall back to the unscoped account when the club slug is empty", async () => {
    const fetchMock = stubBody(memberAuth);

    await expect(check({ kind: "club", clubSlug: "" })).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("discards a response that settles after the check was aborted", async () => {
    const controller = new AbortController();
    vi.stubGlobal("fetch", vi.fn(async () => {
      controller.abort();
      return new Response(JSON.stringify(signedOut));
    }));

    await expect(checkWorkspaceAccess(memberAuth, club, controller.signal)).rejects.toMatchObject({
      name: "AbortError",
    });
  });
});

describe("checkWorkspaceAccess comparison", () => {
  it.each<[string, Partial<AuthMeResponse>]>([
    ["user", { userId: "user-2" }],
    ["club", { clubId: "club-beta" }],
    ["membership", { membershipId: "membership-2" }],
    ["membership status", { membershipStatus: "SUSPENDED" }],
    ["approval state", { approvalState: "SUSPENDED" }],
    ["role", { role: "HOST" }],
    ["lost membership", withoutMembership],
  ])("reports a club or legacy %s change", async (_name, change) => {
    stubBody({ ...memberAuth, ...change });
    await expect(check(club)).resolves.toBe("changed");
    await expect(check(legacy)).resolves.toBe("changed");
  });

  it.each<[string, Partial<AuthMeResponse>]>([
    ["user", { userId: "user-2" }],
    ["platform user", { platformAdmin: { userId: "user-2", email: "member@example.test", role: "OPERATOR" } }],
    ["platform role", { platformAdmin: { userId: "user-1", email: "member@example.test", role: "OWNER" } }],
    ["revoked platform role", { platformAdmin: null }],
  ])("reports an admin %s change", async (_name, change) => {
    stubBody({ ...memberAuth, ...change });
    await expect(check(admin)).resolves.toBe("changed");
  });

  it.each([["club", club], ["legacy", legacy]] as const)("keeps a %s page when only names, other clubs, or the platform role differ", async (_name, scope) => {
    stubBody({
      ...memberAuth,
      displayName: "Renamed",
      accountName: "Renamed",
      avatarKey: "other",
      recommendedAppEntryUrl: "/admin",
      platformAdmin: null,
      joinedClubs: [{
        clubId: "club-beta",
        clubSlug: "beta",
        clubName: "Beta",
        membershipId: "membership-beta",
        role: "HOST",
        status: "ACTIVE",
        primaryHost: null,
        currentSession: null,
      }],
    });
    await expect(check(scope)).resolves.toBe("same");
  });

  it("keeps an admin page when only the club membership differs", async () => {
    stubBody(withoutMembership);
    await expect(check(admin)).resolves.toBe("same");
  });

  it("keeps a page that was opened without a club membership", async () => {
    stubBody(withoutMembership);
    await expect(check(club, withoutMembership)).resolves.toBe("same");
  });

  it.each([["club", club], ["legacy", legacy], ["admin", admin]] as const)("reports sign-out on a %s page", async (_name, scope) => {
    stubBody(signedOut);
    await expect(check(scope)).resolves.toBe("signed-out");
  });
});

describe("checkWorkspaceAccess failures", () => {
  it.each([204, 401, 403, 404, 500, 503])("rejects status %i without leaving the page", async (status) => {
    const assign = vi.fn();
    vi.stubGlobal("location", { pathname: "/clubs/alpha/app", search: "", hash: "", assign });
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(
      new Response(status === 204 ? null : JSON.stringify(signedOut), { status }),
    )));

    await expect(check(club)).rejects.toThrow();
    expect(assign).not.toHaveBeenCalled();
  });

  it("passes network failures through", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(check(club)).rejects.toThrow("Failed to fetch");
  });

  it.each<[string, ResumeScope, unknown]>([
    ["null", club, null],
    ["an empty object", club, {}],
    ["a non-boolean authenticated", club, { ...memberAuth, authenticated: "false" }],
    ["no user", club, { ...memberAuth, userId: null }],
    ["no club ID", club, without("clubId")],
    ["no membership ID", club, without("membershipId")],
    ["no membership status", club, without("membershipStatus")],
    ["no approval state", club, without("approvalState")],
    ["no role", club, without("role")],
    ["a partial membership", club, { ...memberAuth, role: null }],
    ["a partial legacy membership", legacy, { ...memberAuth, role: null }],
    ["no legacy approval state", legacy, without("approvalState")],
    ["no platform admin field", admin, without("platformAdmin")],
    ["a partial platform admin", admin, { ...memberAuth, platformAdmin: { userId: "user-1" } }],
  ])("rejects a response with %s", async (_name, scope, body) => {
    stubBody(body);
    await expect(check(scope)).rejects.toThrow();
  });

  it("rejects a response that is not JSON", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response("<!doctype html>"))));
    await expect(check(club)).rejects.toThrow();
  });
});

describe("holdWorkspaceWrites", () => {
  it("lets the access check run past a waiting write, then discards the write on rejection", async () => {
    const accessCheckUrl = "/api/bff/api/auth/me?clubSlug=alpha";
    const fetchMock = stubBody(memberAuth);
    const release = holdWorkspaceWrites();
    try {
      const settled = vi.fn();
      const outcome = readmatesFetchResponse("/api/example", { method: "POST" }).catch((error: unknown) => error);
      void outcome.then(settled);

      await expect(check(club)).resolves.toBe("same");
      expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([accessCheckUrl]);
      expect(settled).not.toHaveBeenCalled();

      rejectHeldWorkspaceWrites();
      await expect(outcome).resolves.toBeInstanceOf(ReadMatesWritesHeldError);

      release(true);
      expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([accessCheckUrl]);
    } finally {
      release();
    }
  });
});
