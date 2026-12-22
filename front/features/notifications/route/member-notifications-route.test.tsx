import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, Link, useLocation } from "react-router";
import { RouterProvider } from "react-router/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiErrorFromResponse } from "@/shared/api/errors";
import { markAllMemberNotificationsRead, markMemberNotificationRead } from "../api/notifications-api";
import type { MemberNotification, MemberNotificationListResponse } from "../api/notifications-contracts";
import { memberNotificationsActions } from "./member-notifications-data";
import { MemberNotificationsRoute } from "./member-notifications-route";

const READ_ERROR = "알림을 읽음 처리하지 못했습니다. 다시 시도해 주세요.";

function notice(club: string, id: string, readAt: string | null = null): MemberNotification {
  return {
    id: `${club}-${id}`,
    eventType: "SESSION_RECORD_UPDATED",
    title: `${club} 기록 ${id}`,
    body: "모임 기록이 수정됐어요.",
    deepLinkPath: `/clubs/${club}/app/sessions/${id}`,
    readAt,
    createdAt: "2026-12-01T00:00:00Z",
  };
}

function page(items: MemberNotification[], nextCursor: string | null = null): MemberNotificationListResponse {
  return { items, nextCursor, unreadCount: items.filter((item) => item.readAt === null).length };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

function Destination() {
  const location = useLocation();
  const state = location.state as { readmatesReturnTo?: string } | null;
  return (
    <div>
      <p>도착 {location.pathname}</p>
      {state?.readmatesReturnTo && <Link to={state.readmatesReturnTo}>목록으로 돌아가기</Link>}
    </div>
  );
}

function renderInbox(
  load: (club: string) => MemberNotificationListResponse & { membershipId?: string | null },
  slowLoader: () => Promise<null> = () => Promise.resolve(null),
) {
  const loader = vi.fn(({ params }: { params: { clubSlug?: string } }) => ({
    membershipId: "member-a",
    ...load(params.clubSlug ?? ""),
  }));
  const router = createMemoryRouter(
    [
      {
        path: "/clubs/:clubSlug/app/notifications",
        element: <MemberNotificationsRoute />,
        loader,
        hydrateFallbackElement: <p>불러오는 중</p>,
      },
      { path: "/clubs/:clubSlug/app/sessions/:sessionId", element: <Destination /> },
      { path: "/clubs/:clubSlug/app/slow", element: <Destination />, loader: slowLoader },
      { path: "/clubs/:clubSlug/app", element: <Destination /> },
    ],
    { initialEntries: ["/clubs/club-a/app/notifications"] },
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { loader, router };
}

const row = (name: string) => screen.findByRole("link", { name: new RegExp(name) });

beforeEach(() => {
  const NativeRequest = globalThis.Request;
  vi.stubGlobal(
    "Request",
    class RouterTestRequest extends NativeRequest {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        super(input, init === undefined ? init : { ...init, signal: undefined });
      }
    },
  );
  vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
  vi.spyOn(memberNotificationsActions, "currentMembershipId").mockResolvedValue("member-a");
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("club scope", () => {
  it("pins every inbox request to the club whose list is shown", async () => {
    const user = userEvent.setup();
    const loadMore = vi.spyOn(memberNotificationsActions, "loadMore").mockResolvedValue(page([notice("club-a", "2")]));
    const markAllRead = vi.spyOn(memberNotificationsActions, "markAllRead").mockResolvedValue({ updatedCount: 2 });
    const markRead = vi.spyOn(memberNotificationsActions, "markRead").mockResolvedValue(undefined);
    renderInbox((club) => page([notice(club, "1")], "after-1"));

    await user.click(await screen.findByRole("button", { name: "더 보기" }));
    await row("club-a 기록 2");
    await user.click(screen.getByRole("button", { name: "모두 읽음" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "모두 읽음" })).toBeEnabled();
      expect(screen.getByRole("link", { name: /club-a 기록 1/ })).toHaveAttribute("data-unread", "true");
    });
    await user.click(await row("club-a 기록 1"));
    await screen.findByText("도착 /clubs/club-a/app/sessions/1");

    const scope = { clubSlug: "club-a" };
    expect(loadMore).toHaveBeenCalledWith(scope, { limit: 50, cursor: "after-1" });
    expect(markAllRead).toHaveBeenCalledWith("member-a", scope);
    expect(markRead).toHaveBeenCalledWith("club-a-1", scope);
  });

  it("sends the explicit club on read requests", async () => {
    const membershipId = "00000000-0000-0000-0000-00000000000a";
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(new Response(JSON.stringify({ updatedCount: 1 }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    })));
    vi.stubGlobal("fetch", fetchMock);

    await markMemberNotificationRead("one", { clubSlug: "club-a" });
    await expect(markAllMemberNotificationsRead(membershipId, { clubSlug: "club-a" })).resolves.toEqual({ updatedCount: 1 });

    expect(fetchMock.mock.calls).toEqual([
      ["/api/bff/api/me/notifications/one/read?clubSlug=club-a", expect.objectContaining({ method: "POST" })],
      ["/api/bff/api/me/notifications/read-all-for-membership?clubSlug=club-a", expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ expectedMembershipId: membershipId }),
      })],
    ]);
    expect(new Headers(fetchMock.mock.calls[1]?.[1]?.headers).get("Content-Type")).toBe("application/json");
  });

  it("does not mix a late page into another club's inbox", async () => {
    const user = userEvent.setup();
    const pending = deferred<MemberNotificationListResponse>();
    vi.spyOn(memberNotificationsActions, "loadMore").mockReturnValue(pending.promise);
    const { router } = renderInbox((club) => page([notice(club, "1")], "after-1"));

    await user.click(await screen.findByRole("button", { name: "더 보기" }));
    await act(() => router.navigate("/clubs/club-b/app/notifications"));
    await row("club-b 기록 1");
    expect(screen.getByRole("button", { name: "더 보기" })).toBeEnabled();
    await act(async () => pending.resolve(page([notice("club-a", "2")])));

    expect(screen.queryByRole("link", { name: /club-a/ })).toBeNull();
    expect(screen.getByRole("button", { name: "더 보기" })).toBeEnabled();
  });
});

describe("late read responses", () => {
  it.each(["/clubs/club-a/app", "/clubs/club-b/app/notifications"])(
    "does not pull the reader away from %s",
    async (destination) => {
      const user = userEvent.setup();
      const pending = deferred<void>();
      vi.spyOn(memberNotificationsActions, "markRead").mockReturnValue(pending.promise);
      const { router } = renderInbox((club) => page([notice(club, "1")]));

      await user.click(await row("club-a 기록 1"));
      await act(() => router.navigate(destination));
      await act(async () => pending.resolve());

      expect(router.state.location.pathname).toBe(destination);
      expect(router.state.navigation.state).toBe("idle");
    },
  );

  it("does not replace a destination that is still loading", async () => {
    const user = userEvent.setup();
    const read = deferred<void>();
    const slow = deferred<null>();
    vi.spyOn(memberNotificationsActions, "markRead").mockReturnValue(read.promise);
    const { router } = renderInbox((club) => page([notice(club, "1")]), () => slow.promise);

    await user.click(await row("club-a 기록 1"));
    await act(async () => {
      void router.navigate("/clubs/club-a/app/slow");
    });
    await act(async () => read.resolve());
    await act(async () => slow.resolve(null));

    expect(await screen.findByText("도착 /clubs/club-a/app/slow")).toBeVisible();
    expect(router.state.location.pathname).toBe("/clubs/club-a/app/slow");
  });

  it("does not revalidate the next screen after read-all finishes late", async () => {
    const user = userEvent.setup();
    const pending = deferred<{ updatedCount: number }>();
    vi.spyOn(memberNotificationsActions, "markAllRead").mockReturnValue(pending.promise);
    const { loader, router } = renderInbox((club) => page([notice(club, "1")]));

    await user.click(await screen.findByRole("button", { name: "모두 읽음" }));
    await act(() => router.navigate("/clubs/club-b/app/notifications"));
    expect(loader).toHaveBeenCalledTimes(2);
    await act(async () => pending.resolve({ updatedCount: 1 }));

    expect(loader).toHaveBeenCalledTimes(2);
  });

  it("opens only the notice chosen last", async () => {
    const user = userEvent.setup();
    const reads = new Map([["club-a-1", deferred<void>()], ["club-a-2", deferred<void>()]]);
    vi.spyOn(memberNotificationsActions, "markRead").mockImplementation((id) => reads.get(id)!.promise);
    const { router } = renderInbox((club) => page([notice(club, "1"), notice(club, "2")]));

    await user.click(await row("club-a 기록 1"));
    await user.click(await row("club-a 기록 2"));
    await act(async () => reads.get("club-a-1")!.resolve());
    expect(router.state.location.pathname).toBe("/clubs/club-a/app/notifications");
    await act(async () => reads.get("club-a-2")!.resolve());

    expect(await screen.findByText("도착 /clubs/club-a/app/sessions/2")).toBeVisible();
  });

  it.each([
    ["club-a-1", "club-a-2"],
    ["club-a-2", "club-a-1"],
  ])("returns to a pending notice chosen again without another request when %s finishes first", async (first, second) => {
    const user = userEvent.setup();
    const reads = new Map([["club-a-1", deferred<void>()], ["club-a-2", deferred<void>()]]);
    const markRead = vi.spyOn(memberNotificationsActions, "markRead").mockImplementation((id) => reads.get(id)!.promise);
    const { router } = renderInbox((club) => page([notice(club, "1"), notice(club, "2")]));

    await user.click(await row("club-a 기록 1"));
    await user.click(await row("club-a 기록 2"));
    (await row("club-a 기록 1")).focus();
    await user.keyboard("{Enter}");
    await act(async () => reads.get(first)!.resolve());
    await act(async () => reads.get(second)!.resolve());

    expect(await screen.findByText("도착 /clubs/club-a/app/sessions/1")).toBeVisible();
    expect(router.state.location.pathname).toBe("/clubs/club-a/app/sessions/1");
    expect(markRead.mock.calls.map(([id]) => id)).toEqual(["club-a-1", "club-a-2"]);
  });
});

describe("account changes", () => {
  // Both accounts list notice 1, so only the account can tell their inboxes apart.
  function renderAccountInbox() {
    const session = { membershipId: "member-a" as string | null };
    vi.mocked(memberNotificationsActions.currentMembershipId).mockImplementation(() => Promise.resolve(session.membershipId));
    const inbox = renderInbox((club) => ({
      ...(session.membershipId === null
        ? page([])
        : page([...(session.membershipId === "member-b" ? [notice(club, "9")] : []), notice(club, "1")], "after-1")),
      membershipId: session.membershipId,
    }));
    return { ...inbox, session };
  }

  it("discards a later page fetched for another account and reloads the inbox", async () => {
    const user = userEvent.setup();
    vi.spyOn(memberNotificationsActions, "loadMore")
      .mockResolvedValueOnce(page([notice("club-a", "2")], "after-2"))
      .mockResolvedValueOnce(page([notice("club-a", "3")]));
    const { loader, session } = renderAccountInbox();

    await user.click(await screen.findByRole("button", { name: "더 보기" }));
    await row("club-a 기록 2");
    expect(loader).toHaveBeenCalledTimes(1);
    session.membershipId = "member-b";
    await user.click(screen.getByRole("button", { name: "더 보기" }));

    await row("club-a 기록 9");
    expect(screen.queryByRole("link", { name: /club-a 기록 [23]/ })).toBeNull();
    expect(screen.getByRole("button", { name: "더 보기" })).toBeEnabled();
    expect(loader).toHaveBeenCalledTimes(2);
    expect(memberNotificationsActions.currentMembershipId).toHaveBeenLastCalledWith({ clubSlug: "club-a" });
  });

  it("does not append a page when the account cannot be confirmed", async () => {
    const user = userEvent.setup();
    vi.spyOn(memberNotificationsActions, "loadMore").mockResolvedValue(page([notice("club-a", "2")]));
    vi.mocked(memberNotificationsActions.currentMembershipId).mockRejectedValueOnce(new Error("offline"));
    renderInbox((club) => page([notice(club, "1")], "after-1"));

    await user.click(await screen.findByRole("button", { name: "더 보기" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("알림을 더 불러오지 못했습니다.");
    expect(screen.queryByRole("link", { name: /club-a 기록 2/ })).toBeNull();

    await user.click(screen.getByRole("button", { name: "더 보기" }));
    await row("club-a 기록 2");
  });

  it.each(["load-more", "read", "read-all"])("clears the inbox when %s is refused after access is revoked", async (action) => {
    const user = userEvent.setup();
    const refused = await apiErrorFromResponse(new Response(null, { status: 403 }));
    vi.spyOn(memberNotificationsActions, "loadMore").mockRejectedValue(refused);
    vi.spyOn(memberNotificationsActions, "markRead").mockRejectedValue(refused);
    vi.spyOn(memberNotificationsActions, "markAllRead").mockRejectedValue(refused);
    const { router, session } = renderAccountInbox();

    const listed = await row("club-a 기록 1");
    session.membershipId = null;
    await user.click(action === "read"
      ? listed
      :screen.getByRole("button", { name: action === "read-all" ? "모두 읽음" : "더 보기" }));

    expect(await screen.findByText("아직 받은 알림이 없습니다.")).toBeVisible();
    expect(screen.queryByRole("link", { name: /club-a 기록/ })).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(router.state.location.pathname).toBe("/clubs/club-a/app/notifications");
  });

  it("confirms the account before sending read-all", async () => {
    const user = userEvent.setup();
    const pending = deferred<string | null>();
    const markAllRead = vi.spyOn(memberNotificationsActions, "markAllRead").mockResolvedValue({ updatedCount: 1 });
    vi.mocked(memberNotificationsActions.currentMembershipId).mockReturnValueOnce(pending.promise);
    const { loader } = renderInbox((club) => page([notice(club, "1")]));

    await user.click(await screen.findByRole("button", { name: "모두 읽음" }));
    expect(screen.getByRole("button", { name: "읽음 처리 중…" })).toBeDisabled();
    expect(markAllRead).not.toHaveBeenCalled();
    await act(async () => pending.resolve("member-a"));

    await waitFor(() => expect(loader).toHaveBeenCalledTimes(2));
    expect(markAllRead.mock.calls).toEqual([["member-a", { clubSlug: "club-a" }]]);
    expect(vi.mocked(memberNotificationsActions.currentMembershipId).mock.calls).toEqual([[{ clubSlug: "club-a" }]]);
  });

  it("shows the new account's inbox instead of marking it all read", async () => {
    const user = userEvent.setup();
    const markAllRead = vi.spyOn(memberNotificationsActions, "markAllRead").mockResolvedValue({ updatedCount: 2 });
    const { session } = renderAccountInbox();

    await row("club-a 기록 1");
    session.membershipId = "member-b";
    await user.click(screen.getByRole("button", { name: "모두 읽음" }));

    expect(await row("club-a 기록 9")).toHaveAttribute("data-unread", "true");
    expect(markAllRead).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();

    await user.click(screen.getByRole("button", { name: "모두 읽음" }));
    await waitFor(() => expect(markAllRead).toHaveBeenCalledTimes(1));
    expect(markAllRead).toHaveBeenCalledWith("member-b", { clubSlug: "club-a" });
  });

  it("names the listed account and shows the new one unread when the account changes after the check", async () => {
    const user = userEvent.setup();
    const { loader, session } = renderAccountInbox();
    const fetchMock = vi.fn<typeof fetch>(() => {
      session.membershipId = "member-b";
      return Promise.resolve(new Response(null, { status: 403 }));
    });
    vi.stubGlobal("fetch", fetchMock);

    await user.click(await screen.findByRole("button", { name: "모두 읽음" }));

    expect(await row("club-a 기록 9")).toHaveAttribute("data-unread", "true");
    expect(screen.getByRole("link", { name: /club-a 기록 1/ })).toHaveAttribute("data-unread", "true");
    expect(screen.getByRole("button", { name: "모두 읽음" })).toBeEnabled();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(loader).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls).toEqual([
      ["/api/bff/api/me/notifications/read-all-for-membership?clubSlug=club-a", expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ expectedMembershipId: "member-a" }),
      })],
    ]);
  });

  it.each([403, 404, 405])("does not fall back to the unchecked read-all when the server answers %i", async (status) => {
    const user = userEvent.setup();
    const { loader } = renderAccountInbox();
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(new Response(null, { status })));
    vi.stubGlobal("fetch", fetchMock);

    await user.click(await screen.findByRole("button", { name: "모두 읽음" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(READ_ERROR);
    expect(await row("club-a 기록 1")).toHaveAttribute("data-unread", "true");
    await waitFor(() => expect(screen.getByRole("button", { name: "모두 읽음" })).toBeEnabled());
    expect(loader).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "/api/bff/api/me/notifications/read-all-for-membership?clubSlug=club-a",
    ]);
  });

  it("does not send read-all once access is revoked", async () => {
    const user = userEvent.setup();
    const markAllRead = vi.spyOn(memberNotificationsActions, "markAllRead").mockResolvedValue({ updatedCount: 0 });
    const { session } = renderAccountInbox();

    await row("club-a 기록 1");
    session.membershipId = null;
    await user.click(screen.getByRole("button", { name: "모두 읽음" }));

    expect(await screen.findByText("아직 받은 알림이 없습니다.")).toBeVisible();
    expect(markAllRead).not.toHaveBeenCalled();
  });

  it("clears the inbox when access is revoked between the account check and read-all", async () => {
    const user = userEvent.setup();
    const refused = await apiErrorFromResponse(new Response(null, { status: 403 }));
    const { session } = renderAccountInbox();
    const markAllRead = vi.spyOn(memberNotificationsActions, "markAllRead").mockImplementation(() => {
      session.membershipId = null;
      return Promise.reject(refused);
    });

    await user.click(await screen.findByRole("button", { name: "모두 읽음" }));

    expect(await screen.findByText("아직 받은 알림이 없습니다.")).toBeVisible();
    expect(markAllRead).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("does not send read-all when the account cannot be confirmed and lets the reader retry", async () => {
    const user = userEvent.setup();
    const markAllRead = vi.spyOn(memberNotificationsActions, "markAllRead").mockResolvedValue({ updatedCount: 1 });
    vi.mocked(memberNotificationsActions.currentMembershipId).mockRejectedValueOnce(new Error("offline"));
    renderInbox((club) => page([notice(club, "1")]));

    await user.click(await screen.findByRole("button", { name: "모두 읽음" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(READ_ERROR);
    expect(markAllRead).not.toHaveBeenCalled();
    expect(await row("club-a 기록 1")).toHaveAttribute("data-unread", "true");

    await user.click(await screen.findByRole("button", { name: "모두 읽음" }));
    await waitFor(() => expect(markAllRead).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each(["/clubs/club-a/app", "/clubs/club-b/app/notifications"])(
    "does not send read-all when the account is confirmed after leaving for %s",
    async (destination) => {
      const user = userEvent.setup();
      const pending = deferred<string | null>();
      const markAllRead = vi.spyOn(memberNotificationsActions, "markAllRead").mockResolvedValue({ updatedCount: 1 });
      vi.mocked(memberNotificationsActions.currentMembershipId).mockReturnValueOnce(pending.promise);
      const { router } = renderInbox((club) => page([notice(club, "1")]));

      await user.click(await screen.findByRole("button", { name: "모두 읽음" }));
      await act(() => router.navigate(destination));
      await act(async () => pending.resolve("member-a"));

      expect(markAllRead).not.toHaveBeenCalled();
      expect(router.state.location.pathname).toBe(destination);
    },
  );

  it("keeps the inbox and the error when the refused account is unchanged", async () => {
    const user = userEvent.setup();
    vi.spyOn(memberNotificationsActions, "markRead")
      .mockRejectedValue(await apiErrorFromResponse(new Response(null, { status: 404 })));
    const { loader } = renderAccountInbox();

    await user.click(await row("club-a 기록 1"));

    expect(await screen.findByRole("alert")).toHaveTextContent(READ_ERROR);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it("does not keep loaded pages when a refresh returns another account", async () => {
    const user = userEvent.setup();
    vi.spyOn(memberNotificationsActions, "loadMore").mockResolvedValue(page([notice("club-a", "2")]));
    const { router, session } = renderAccountInbox();

    await user.click(await screen.findByRole("button", { name: "더 보기" }));
    await row("club-a 기록 2");
    session.membershipId = "member-b";
    await act(() => router.revalidate());

    await row("club-a 기록 9");
    expect(screen.queryByRole("link", { name: /club-a 기록 2/ })).toBeNull();
  });

  it("does not restore another account's list and opens notices without an account lookup", async () => {
    const user = userEvent.setup();
    vi.spyOn(memberNotificationsActions, "markRead").mockResolvedValue(undefined);
    vi.spyOn(memberNotificationsActions, "loadMore").mockResolvedValue(page([notice("club-a", "2"), notice("club-a", "3")]));
    const { session } = renderAccountInbox();

    await user.click(await screen.findByRole("button", { name: "더 보기" }));
    const opened = await row("club-a 기록 2");
    vi.mocked(memberNotificationsActions.currentMembershipId).mockClear();
    await user.click(opened);
    const back = await screen.findByRole("link", { name: "목록으로 돌아가기" });
    expect(memberNotificationsActions.currentMembershipId).not.toHaveBeenCalled();
    session.membershipId = "member-b";
    await user.click(back);

    await row("club-a 기록 9");
    expect(screen.queryByRole("link", { name: /club-a 기록 [23]/ })).toBeNull();
  });
});

describe("list context", () => {
  it("returns to the opened notice on a later page", async () => {
    const user = userEvent.setup();
    vi.spyOn(memberNotificationsActions, "markRead").mockResolvedValue(undefined);
    const loadMore = vi.spyOn(memberNotificationsActions, "loadMore")
      .mockResolvedValueOnce(page([notice("club-a", "2"), notice("club-a", "3")], "after-3"))
      .mockResolvedValueOnce(page([notice("club-a", "4")]));
    const { loader } = renderInbox((club) => page([notice(club, "1")], "after-1"));

    await user.click(await screen.findByRole("button", { name: "더 보기" }));
    await user.click(await row("club-a 기록 2"));
    await user.click(await screen.findByRole("link", { name: "목록으로 돌아가기" }));

    const returned = await row("club-a 기록 2");
    expect(returned).toHaveAttribute("data-unread", "false");
    await waitFor(() => expect(returned).toHaveFocus());
    expect(screen.getByRole("link", { name: /club-a 기록 3/ })).toHaveAttribute("data-unread", "true");
    expect(loader).toHaveBeenCalledTimes(2);

    await user.click(screen.getByRole("button", { name: "더 보기" }));
    await row("club-a 기록 4");
    expect(loadMore).toHaveBeenLastCalledWith({ clubSlug: "club-a" }, { limit: 50, cursor: "after-3" });
  });

  it("does not restore a club's position in another club", async () => {
    const user = userEvent.setup();
    vi.spyOn(memberNotificationsActions, "loadMore").mockResolvedValue(page([notice("club-a", "2", "2026-12-02T00:00:00Z")]));
    const { router } = renderInbox((club) => page([notice(club, "1")], "after-1"));

    await user.click(await screen.findByRole("button", { name: "더 보기" }));
    await user.click(await row("club-a 기록 2"));
    await screen.findByText("도착 /clubs/club-a/app/sessions/2");
    await act(() => router.navigate("/clubs/club-b/app/notifications"));

    await row("club-b 기록 1");
    expect(screen.queryByRole("link", { name: /club-a/ })).toBeNull();
  });

  it("keeps loaded pages after marking everything read", async () => {
    const user = userEvent.setup();
    let readAt: string | null = null;
    vi.spyOn(memberNotificationsActions, "loadMore").mockResolvedValue(page([notice("club-a", "2")]));
    vi.spyOn(memberNotificationsActions, "markAllRead").mockImplementation(() => {
      readAt = "2026-12-02T00:00:00Z";
      return Promise.resolve({ updatedCount: 2 });
    });
    renderInbox((club) => page([notice(club, "1", readAt)], "after-1"));

    await user.click(await screen.findByRole("button", { name: "더 보기" }));
    await row("club-a 기록 2");
    await user.click(screen.getByRole("button", { name: "모두 읽음" }));

    expect(await screen.findByText("새 알림이 없습니다")).toBeVisible();
    for (const id of ["1", "2"]) {
      expect(screen.getByRole("link", { name: new RegExp(`club-a 기록 ${id}`) })).toHaveAttribute("data-unread", "false");
    }
    expect(screen.queryByRole("button", { name: "더 보기" })).toBeNull();
  });
});

describe("recovery", () => {
  it("shows a failed read beside its row and lets the reader retry", async () => {
    const user = userEvent.setup();
    const markRead = vi.spyOn(memberNotificationsActions, "markRead")
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(undefined);
    vi.spyOn(memberNotificationsActions, "loadMore").mockResolvedValue(page([notice("club-a", "2")]));
    renderInbox((club) => page([notice(club, "1")], "after-1"));

    await user.click(await screen.findByRole("button", { name: "더 보기" }));
    await user.click(await row("club-a 기록 2"));

    const alert = await within(screen.getByRole("region", { name: "알림 목록" })).findByRole("alert");
    expect(alert).toHaveTextContent(READ_ERROR);
    expect(alert.previousElementSibling).toBe(await row("club-a 기록 2"));
    expect(alert.previousElementSibling).toHaveAttribute("data-unread", "true");

    await user.click(await row("club-a 기록 2"));
    expect(await screen.findByText("도착 /clubs/club-a/app/sessions/2")).toBeVisible();
    expect(markRead).toHaveBeenCalledTimes(2);
  });

  it("shows a failed page beside its button and retries the same cursor", async () => {
    const user = userEvent.setup();
    const loadMore = vi.spyOn(memberNotificationsActions, "loadMore")
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(page([notice("club-a", "2")]));
    renderInbox((club) => page([notice(club, "1")], "after-1"));

    await user.click(await screen.findByRole("button", { name: "더 보기" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("알림을 더 불러오지 못했습니다.");
    expect(alert.nextElementSibling).toBe(screen.getByRole("button", { name: "더 보기" }));

    await user.click(screen.getByRole("button", { name: "더 보기" }));
    await row("club-a 기록 2");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(loadMore.mock.calls[1]).toEqual(loadMore.mock.calls[0]);
  });
});
