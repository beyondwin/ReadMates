import { afterEach, expect, it, vi } from "vitest";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import { createLoaderArgs } from "@/tests/unit/helpers/router-test-args";
import { memberNotificationsActions, memberNotificationsLoader } from "./member-notifications-data";

const activeAuth: AuthMeResponse = {
  authenticated: true,
  userId: "member-user",
  membershipId: "member-a",
  clubId: "club-id",
  email: "member@example.com",
  displayName: "멤버",
  accountName: "멤버",
  role: "MEMBER",
  membershipStatus: "ACTIVE",
  approvalState: "ACTIVE",
};
const revokedAuth: AuthMeResponse = { ...activeAuth, membershipStatus: "LEFT", approvalState: "INACTIVE" };
const anonymousAuth: AuthMeResponse = {
  ...activeAuth, authenticated: false, userId: null, membershipId: null, membershipStatus: null, approvalState: "ANONYMOUS",
};
const inbox = { items: [], unreadCount: 0, nextCursor: null };

function stubFetch(auth: AuthMeResponse) {
  const fetchMock = vi.fn((input: RequestInfo | URL) => Promise.resolve(
    new Response(JSON.stringify(String(input).includes("/api/auth/me") ? auth : inbox), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }),
  ));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const load = () => memberNotificationsLoader(createLoaderArgs({
  pattern: "/clubs/:clubSlug/app/notifications",
  params: { clubSlug: "club-a" },
  request: new Request("https://readmates.test/clubs/club-a/app/notifications"),
}));

afterEach(() => vi.unstubAllGlobals());

it("identifies the account whose inbox was loaded", async () => {
  stubFetch(activeAuth);

  await expect(load()).resolves.toEqual({ ...inbox, membershipId: "member-a" });
});

it("returns an empty inbox without an account after access is revoked", async () => {
  const fetchMock = stubFetch(revokedAuth);

  await expect(load()).resolves.toEqual({ ...inbox, membershipId: null });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it.each([
  ["active", activeAuth, "member-a"],
  ["revoked", revokedAuth, null],
  ["signed-out", anonymousAuth, null],
])("resolves the current membership of a(n) %s account in the club", async (_status, auth, membershipId) => {
  const fetchMock = stubFetch(auth);

  await expect(memberNotificationsActions.currentMembershipId({ clubSlug: "club-a" })).resolves.toBe(membershipId);
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(["/api/bff/api/auth/me?clubSlug=club-a"]);
});
