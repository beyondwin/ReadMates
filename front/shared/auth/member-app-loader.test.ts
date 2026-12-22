import { afterEach, describe, expect, it, vi } from "vitest";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import { loadMemberAppAuth, withVerifiedAuth } from "./member-app-loader";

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
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function scopedArgs(clubSlug = "alpha", request = new Request("https://readmates.local/clubs/alpha/app")) {
  return { params: { clubSlug }, request };
}

function stubAuth() {
  const fetchMock = vi.fn(() => Promise.resolve(jsonResponse(memberAuth)));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("loadMemberAppAuth request sharing", () => {
  it("shares concurrent checks for one request and club, then authenticates again", async () => {
    const fetchMock = stubAuth();
    const args = scopedArgs();

    await Promise.all([loadMemberAppAuth(args), loadMemberAppAuth(args)]);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await loadMemberAppAuth(args);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("keeps other clubs, other requests, and request-less calls independent", async () => {
    const fetchMock = stubAuth();
    const args = scopedArgs();

    await Promise.all([
      loadMemberAppAuth(args),
      loadMemberAppAuth(scopedArgs("beta", args.request)),
      loadMemberAppAuth(scopedArgs()),
      loadMemberAppAuth({ clubSlug: "alpha" }),
      loadMemberAppAuth({ clubSlug: "alpha" }),
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it("drops a failed shared check so the same request can retry", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ code: "TEMPORARY" }, 500))
      .mockResolvedValueOnce(jsonResponse(memberAuth));
    vi.stubGlobal("fetch", fetchMock);
    const args = scopedArgs();

    const results = await Promise.allSettled([loadMemberAppAuth(args), loadMemberAppAuth(args)]);
    expect(results.map(({ status }) => status)).toEqual(["rejected", "rejected"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await expect(loadMemberAppAuth(args)).resolves.toEqual({ auth: memberAuth, allowed: true });
  });
});

describe("withVerifiedAuth", () => {
  it("is used once and still applies the member access rules", async () => {
    const fetchMock = stubAuth();
    const inactive: AuthMeResponse = { ...memberAuth, membershipStatus: "INACTIVE", approvalState: "INACTIVE" };
    const verifiedArgs = withVerifiedAuth(scopedArgs(), inactive);

    await expect(loadMemberAppAuth(verifiedArgs)).resolves.toEqual({ auth: inactive, allowed: false });
    expect(fetchMock).not.toHaveBeenCalled();

    await expect(loadMemberAppAuth(verifiedArgs)).resolves.toEqual({ auth: memberAuth, allowed: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not forward an auth result when there is no navigation request", async () => {
    const fetchMock = stubAuth();

    await loadMemberAppAuth(withVerifiedAuth({ clubSlug: "alpha" }, memberAuth));

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
