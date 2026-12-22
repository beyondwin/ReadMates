import { createLoaderArgs } from "@/tests/unit/helpers/router-test-args";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadClubAppAudience, scopedGuestRouteLoader } from "./club-app-audience-loader";
import { guestArchiveLoader, guestCurrentSessionLoader, guestHomeLoader, guestNotesLoader } from "./guest-route-data";
import { guestWidgetError } from "./guest-route-data";
import { ReadmatesApiError } from "@/shared/api/errors";
import { loadMemberAppAuth } from "@/shared/auth/member-app-loader";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function guestArgs() {
  return createLoaderArgs({
    request: new Request("https://readmates.test/clubs/alpha/app"),
    params: { clubSlug: "alpha" },
    pattern: "/clubs/:clubSlug/app",
  });
}

const shell = {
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

const anonymousAuth = {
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

const inactiveAuth = {
  ...anonymousAuth,
  authenticated: true,
  userId: "former-member",
  membershipId: "former-membership",
  clubId: "former-club",
  email: "former@example.com",
  displayName: "지난 멤버",
  accountName: "지난 멤버",
  role: "MEMBER",
  membershipStatus: "INACTIVE",
  approvalState: "INACTIVE",
};

const activeAuth = {
  ...inactiveAuth,
  membershipStatus: "ACTIVE",
  approvalState: "APPROVED",
};

function jsonResponse(value: unknown) {
  return new Response(JSON.stringify(value), { status: 200, headers: { "Content-Type": "application/json" } });
}

const currentSession = {
  currentSession: {
    sessionId: "session-1",
    sessionNumber: 1,
    title: "첫 모임",
    bookTitle: "책",
    bookAuthor: "작가",
    bookLink: null,
    bookImageUrl: null,
    date: "2026-08-02",
    startTime: "19:00",
    endTime: "21:00",
    questionDeadlineAt: "2026-08-01T19:00:00+09:00",
    attendees: [],
    board: { questions: [], longReviews: [] },
  },
};

describe("guest route loaders", () => {
  it("bounds Retry-After guidance from public rate-limit errors", () => {
    const response = new Response("", { status: 429, headers: { "Retry-After": "99999" } });
    const error = new ReadmatesApiError({ code: "RATE_LIMITED", message: "slow", status: 429, fallback: false }, response);
    expect(guestWidgetError(error, Date.now())).toEqual({ status: 429, retryAfterSeconds: 3600 });
  });
  it("loads scoped auth and shell without a member redirect", async () => {
    const assign = vi.fn();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(anonymousAuth))
      .mockResolvedValueOnce(jsonResponse(shell));
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("location", { assign, hash: "", pathname: "/clubs/alpha/app", search: "" });

    await expect(loadClubAppAudience(guestArgs())).resolves.toMatchObject({ audience: "GUEST", club: shell });

    expect(fetchMock.mock.calls.map(([path]) => path)).toEqual([
      "/api/bff/api/auth/me?clubSlug=alpha",
      "/api/bff/api/public/clubs/alpha/browse",
    ]);
    expect(assign).not.toHaveBeenCalled();
  });

  it("loads the public shell for an authenticated guest-equivalent membership", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(inactiveAuth))
      .mockResolvedValueOnce(jsonResponse(shell));
    vi.stubGlobal("fetch", fetchMock);

    await expect(loadClubAppAudience(guestArgs())).resolves.toMatchObject({
      audience: "GUEST",
      auth: inactiveAuth,
      club: shell,
    });
    expect(fetchMock.mock.calls.map(([path]) => path)).toEqual([
      "/api/bff/api/auth/me?clubSlug=alpha",
      "/api/bff/api/public/clubs/alpha/browse",
    ]);
  });

  it("does not import a protected child loader for any GUEST audience", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(inactiveAuth))
      .mockResolvedValueOnce(jsonResponse(shell));
    const importProtectedLoader = vi.fn(async () => async () => ({ protected: true }));
    vi.stubGlobal("fetch", fetchMock);

    const loader = scopedGuestRouteLoader(importProtectedLoader);

    await expect(loader(guestArgs())).resolves.toEqual({ guestRoute: true });
    expect(importProtectedLoader).not.toHaveBeenCalled();
  });

  it("turns a guest child loader failure into public route data without changing the member loader path", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(anonymousAuth))
      .mockResolvedValueOnce(jsonResponse(shell));
    vi.stubGlobal("fetch", fetchMock);
    const protectedLoader = vi.fn(async () => async () => ({ member: true }));
    const guestLoader = vi.fn(async () => { throw new Response("busy", { status: 429 }); });

    await expect(scopedGuestRouteLoader(protectedLoader, guestLoader)(guestArgs())).resolves.toEqual({ guestRoute: true, guestFailure: { status: 429 } });
    expect(protectedLoader).not.toHaveBeenCalled();
  });

  it("rethrows guest 404 and arbitrary child failures into the normal route boundary", async () => {
    const protectedLoader = vi.fn(async () => async () => ({ member: true }));
    for (const failure of [new Response("missing", { status: 404 }), new Error("programming failure")]) {
      const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse(anonymousAuth)).mockResolvedValueOnce(jsonResponse(shell));
      vi.stubGlobal("fetch", fetchMock);
      await expect(scopedGuestRouteLoader(protectedLoader, async () => { throw failure; })(guestArgs())).rejects.toBe(failure);
      vi.unstubAllGlobals();
    }
  });

  it("turns only a guest shell 429/5xx into public retry data and preserves auth failures", async () => {
    const protectedLoader = vi.fn(async () => async () => ({ member: true }));
    for (const [status, headers, expected] of [
      [429, { "Retry-After": "0" }, { status: 429, retryAfterSeconds: 0 }],
      [503, {}, { status: 503 }],
    ] as const) {
      const shellFailure = vi.fn().mockResolvedValueOnce(jsonResponse(anonymousAuth)).mockResolvedValueOnce(new Response("unavailable", { status, headers }));
      vi.stubGlobal("fetch", shellFailure);
      await expect(scopedGuestRouteLoader(protectedLoader)(guestArgs())).resolves.toEqual({ guestRoute: true, guestFailure: expected });
      vi.unstubAllGlobals();
    }

    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response("auth", { status: 503 })));
    await expect(scopedGuestRouteLoader(protectedLoader)(guestArgs())).rejects.toBeInstanceOf(ReadmatesApiError);
  });

  it("rethrows a guest shell 404 instead of converting it into public retry data", async () => {
    const shellNotFound = new Response("missing", { status: 404 });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(jsonResponse(anonymousAuth)).mockResolvedValueOnce(shellNotFound));

    await expect(scopedGuestRouteLoader(async () => async () => ({ member: true }))(guestArgs())).rejects.toMatchObject({ status: 404 });
  });

  it("keeps an active member on the protected loader branch", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse(activeAuth));
    vi.stubGlobal("fetch", fetchMock);
    const protectedLoader = vi.fn(async () => async () => ({ member: true }));

    await expect(scopedGuestRouteLoader(protectedLoader)(guestArgs())).resolves.toEqual({ member: true });
    expect(protectedLoader).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("deduplicates concurrent audience reads for the same navigation request only", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(anonymousAuth))
      .mockResolvedValueOnce(jsonResponse(shell));
    vi.stubGlobal("fetch", fetchMock);
    const request = new Request("https://readmates.local/clubs/alpha/app/feedback/s1");

    const [parentAccess, childAccess] = await Promise.all([
      loadClubAppAudience({ params: { clubSlug: "alpha" }, request }),
      loadClubAppAudience({ params: { clubSlug: "alpha" }, request }),
    ]);

    expect(parentAccess).toBe(childAccess);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not share a pending audience read between clubs on the same request", async () => {
    const fetchMock = vi.fn((path: string) =>
      Promise.resolve(jsonResponse({ ...activeAuth, clubId: path.endsWith("clubSlug=alpha") ? "club-alpha" : "club-beta" })),
    );
    vi.stubGlobal("fetch", fetchMock);
    const request = new Request("https://readmates.local/clubs/alpha/app");

    const [alpha, beta] = await Promise.all([
      loadClubAppAudience({ params: { clubSlug: "alpha" }, request }),
      loadClubAppAudience({ params: { clubSlug: "beta" }, request }),
    ]);

    expect(alpha.auth.clubId).toBe("club-alpha");
    expect(beta.auth.clubId).toBe("club-beta");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each(["ACTIVE", "VIEWER"])("checks auth once from the layout through a lazy %s data loader", async (membershipStatus) => {
    const auth = { ...activeAuth, membershipStatus };
    const fetchMock = vi.fn(() => Promise.resolve(jsonResponse(auth)));
    vi.stubGlobal("fetch", fetchMock);
    const args = guestArgs();
    const loader = scopedGuestRouteLoader(async () => loadMemberAppAuth);

    const [access, data] = await Promise.all([loadClubAppAudience(args), loader(args)]);

    expect(access.audience).toBe(membershipStatus === "VIEWER" ? "VIEWER" : "MEMBER");
    expect(data).toEqual({ auth, allowed: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await loader(args);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("keeps child guest loaders on browse endpoints only", async () => {
    const fetchMock = vi.fn((path: string) =>
      Promise.resolve(jsonResponse(path.endsWith("/sessions/current") ? currentSession : { items: [], nextCursor: null })),
    );
    vi.stubGlobal("fetch", fetchMock);
    const args = guestArgs();

    await Promise.all([guestCurrentSessionLoader(args), guestNotesLoader(args), guestArchiveLoader(args)]);

    expect(fetchMock.mock.calls.map(([path]) => path)).toEqual(expect.arrayContaining([
      "/api/bff/api/public/clubs/alpha/browse/sessions/current",
      "/api/bff/api/public/clubs/alpha/browse/notes/sessions?limit=20",
      "/api/bff/api/public/clubs/alpha/browse/notes/feed?limit=20",
      "/api/bff/api/public/clubs/alpha/browse/archive?limit=20&includeExcerpt=true",
    ]));
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(fetchMock.mock.calls.every(([path]) => String(path).includes("/api/public/clubs/alpha/browse"))).toBe(true);
  });

  it("loads the guest notes feed for the explicitly selected session", async () => {
    const fetchMock = vi.fn((path: string) => {
      if (path.includes("/notes/sessions")) {
        return Promise.resolve(jsonResponse({
          items: [{ sessionId: "session-3", sessionNumber: 3, bookTitle: "선택한 책", date: "2026-08-02", questionCount: 1, oneLinerCount: 0, longReviewCount: 0, highlightCount: 0, totalCount: 1 }],
          nextCursor: null,
        }));
      }
      return Promise.resolve(jsonResponse({ items: [], nextCursor: null }));
    });
    vi.stubGlobal("fetch", fetchMock);

    await guestNotesLoader({
      params: { clubSlug: "alpha" },
      request: new Request("https://readmates.local/clubs/alpha/app/notes?sessionId=session-3"),
    });

    expect(fetchMock.mock.calls.map(([path]) => path)).toEqual([
      "/api/bff/api/public/clubs/alpha/browse/notes/sessions?limit=20",
      "/api/bff/api/public/clubs/alpha/browse/notes/feed?limit=20&sessionId=session-3",
    ]);
  });

  it("retains an explicitly selected session beyond the first session page", async () => {
    const selectedSession = {
      sessionId: "session-21",
      sessionNumber: 21,
      bookTitle: "오래된 선택 책",
      date: "2025-12-01",
      questionCount: 1,
      oneLinerCount: 0,
      longReviewCount: 0,
      highlightCount: 0,
      totalCount: 1,
    };
    const fetchMock = vi.fn((path: string) => {
      if (path === "/api/bff/api/public/clubs/alpha/browse/notes/sessions?limit=20") {
        return Promise.resolve(jsonResponse({ items: [], nextCursor: "sessions-cursor-1" }));
      }
      if (path === "/api/bff/api/public/clubs/alpha/browse/notes/sessions?limit=20&cursor=sessions-cursor-1") {
        return Promise.resolve(jsonResponse({ items: [selectedSession], nextCursor: null }));
      }
      if (path === "/api/bff/api/public/clubs/alpha/browse/notes/feed?limit=20&sessionId=session-21") {
        return Promise.resolve(jsonResponse({
          items: [{
            sessionId: "session-21",
            sessionNumber: 21,
            bookTitle: "오래된 선택 책",
            date: "2025-12-01",
            authorName: "공개 작성자",
            authorShortName: "공",
            avatarKey: "book",
            kind: "QUESTION",
            text: "오래된 모임 질문",
          }],
          nextCursor: null,
        }));
      }
      return Promise.reject(new Error(`Unexpected fetch: ${path}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await guestNotesLoader({
      params: { clubSlug: "alpha" },
      request: new Request("https://readmates.local/clubs/alpha/app/notes?sessionId=session-21"),
    });

    expect(result.sessions.items).toContainEqual(selectedSession);
    expect(result.feed.items).toHaveLength(1);
    expect(fetchMock.mock.calls.map(([path]) => path)).toEqual([
      "/api/bff/api/public/clubs/alpha/browse/notes/sessions?limit=20",
      "/api/bff/api/public/clubs/alpha/browse/notes/sessions?limit=20&cursor=sessions-cursor-1",
      "/api/bff/api/public/clubs/alpha/browse/notes/feed?limit=20&sessionId=session-21",
    ]);
  });

  it("keeps the current-session loader response in the public API shape for the shared page normalizer", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(currentSession)));

    await expect(guestCurrentSessionLoader({ params: { clubSlug: "alpha" } })).resolves.toEqual(currentSession);
  });

  it("keeps successful home widgets visible when another public widget is rate limited", async () => {
    const fetchMock = vi.fn((path: string) => {
      if (path.includes("/sessions/current")) return Promise.resolve(jsonResponse(currentSession));
      if (path.includes("/upcoming")) return Promise.resolve(new Response("slow down", { status: 429 }));
      const record = {
        title: "독서모임", bookAuthor: "작가", bookImageUrl: null, date: "2026-08-02",
        attendance: 3, total: 4, state: "PUBLISHED",
      };
      return Promise.resolve(jsonResponse({
        items: [
          { ...record, sessionId: "s2", sessionNumber: 2, bookTitle: "두 번째 책" },
          { ...record, sessionId: "s1", sessionNumber: 1, bookTitle: "첫 책" },
        ],
        nextCursor: "older",
      }));
    });
    vi.stubGlobal("fetch", fetchMock);

    const data = await guestHomeLoader({ params: { clubSlug: "alpha" } });

    expect(data.current.currentSession?.bookTitle).toBe("책");
    expect(fetchMock.mock.calls.map(([url]) => url)).toContain("/api/bff/api/public/clubs/alpha/browse/archive?limit=2");
    expect(data.recentRecords).toEqual([
      { sessionId: "s2", bookTitle: "두 번째 책" },
      { sessionId: "s1", bookTitle: "첫 책" },
    ]);
    expect(data.upcoming.items).toEqual([]);
    expect(data.widgetErrors?.upcoming?.status).toBe(429);
  });
});
