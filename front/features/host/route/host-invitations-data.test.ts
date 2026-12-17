import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { HostInvitationListItem } from "@/features/host/api/host-contracts";
import { createHostInvitationsActions, hostInvitationsLoaderFactory } from "./host-invitations-data";

const PAGE = { limit: 50 };

// The app keeps loader data fresh for 30 seconds (src/app/query-client.ts).
function createClient() {
  return new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: false } } });
}

function invitation(invitationId: string): HostInvitationListItem {
  return {
    invitationId,
    email: `${invitationId}@example.com`,
    name: invitationId,
    role: "MEMBER",
    status: "PENDING",
    effectiveStatus: "PENDING",
    expiresAt: "2026-05-20T12:00:00Z",
    acceptedAt: null,
    createdAt: "2026-04-20T12:00:00Z",
    canRevoke: true,
    canReissue: true,
    applyToCurrentSession: true,
  };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const hostAuth = {
  authenticated: true,
  membershipStatus: "ACTIVE",
  approvalState: "ACTIVE",
  role: "HOST",
  currentMembership: { role: "HOST", membershipStatus: "ACTIVE", approvalState: "ACTIVE" },
};

/** Serves each club's current list, so a stale or cross-club read is visible. */
function stubInvitationApi(lists: Record<string, HostInvitationListItem[]>) {
  const listRequests: string[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input), "https://app.example.com");
    if (url.pathname.endsWith("/api/auth/me")) return json(hostAuth);
    const club = url.searchParams.get("clubSlug") ?? "";
    listRequests.push(club);
    return json({ items: lists[club] ?? [], nextCursor: null });
  });
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock, listRequests };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("host invitation refresh", () => {
  it("returns the server's current list right after the loader primed the cache", async () => {
    const lists = { "club-a": [] as HostInvitationListItem[] };
    stubInvitationApi(lists);
    const client = createClient();
    await hostInvitationsLoaderFactory(client)({ params: { clubSlug: "club-a" } } as never);

    lists["club-a"] = [invitation("created")];
    const refreshed = await createHostInvitationsActions(client, { clubSlug: "club-a" }).refreshInvitations(PAGE);

    expect(refreshed.items.map((item) => item.invitationId)).toEqual(["created"]);
  });

  it("keeps each club's list and cache entry separate", async () => {
    const { listRequests } = stubInvitationApi({
      "club-a": [invitation("from-a")],
      "club-b": [invitation("from-b")],
    });
    const client = createClient();
    const loader = hostInvitationsLoaderFactory(client);
    await loader({ params: { clubSlug: "club-a" } } as never);
    await loader({ params: { clubSlug: "club-b" } } as never);

    const a = await createHostInvitationsActions(client, { clubSlug: "club-a" }).refreshInvitations(PAGE);

    expect(a.items.map((item) => item.invitationId)).toEqual(["from-a"]);
    expect(listRequests).toEqual(["club-a", "club-b", "club-a"]);
    const cachedIds = client
      .getQueriesData<{ items: HostInvitationListItem[] }>({ queryKey: ["host", "invitations"] })
      .map(([, page]) => page?.items.map((item) => item.invitationId));
    expect(cachedIds).toEqual(expect.arrayContaining([["from-a"], ["from-b"]]));
  });

  it("starts a new request instead of joining one that began before the latest change", async () => {
    const lists = { "club-a": [invitation("old")] };
    const { fetchMock } = stubInvitationApi(lists);
    const client = createClient();
    const actions = createHostInvitationsActions(client, { clubSlug: "club-a" });

    let releaseFirst!: (response: Response) => void;
    fetchMock.mockImplementationOnce(() => new Promise<Response>((resolve) => { releaseFirst = resolve; }));
    const first = actions.refreshInvitations(PAGE).catch(() => null);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    lists["club-a"] = [invitation("new")];
    const second = await actions.refreshInvitations(PAGE);
    releaseFirst(json({ items: [invitation("old")], nextCursor: null }));
    await first;

    expect(second.items.map((item) => item.invitationId)).toEqual(["new"]);
  });

  it("rejects an error response instead of treating its body as a list", async () => {
    const { fetchMock } = stubInvitationApi({});
    fetchMock.mockImplementation(async () => json({ code: "FORBIDDEN", message: "no", status: 403 }, 403));
    const client = createClient();

    await expect(
      createHostInvitationsActions(client, { clubSlug: "club-a" }).refreshInvitations(PAGE),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("sends create, revoke, and load-more to the club the page was opened for", async () => {
    const { fetchMock } = stubInvitationApi({});
    vi.stubGlobal("location", { pathname: "/clubs/club-b/app/host/invitations" });
    const actions = createHostInvitationsActions(createClient(), { clubSlug: "club-a" });

    await actions.createInvitation({ email: "member@example.com", name: "Member" });
    await actions.revokeInvitation("invite-1");
    await actions.listInvitations({ limit: 50, cursor: "next" });

    const clubs = fetchMock.mock.calls.map(([input]) =>
      new URL(String(input), "https://app.example.com").searchParams.get("clubSlug"));
    expect(clubs).toEqual(["club-a", "club-a", "club-a"]);
  });
});
