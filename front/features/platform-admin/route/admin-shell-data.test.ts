import { createLoaderArgs } from "../../../tests/unit/helpers/router-test-args";
import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  platformAdminClubsQuery,
  platformAdminSummaryQuery,
} from "@/features/platform-admin/queries/platform-admin-queries";
import { fetchAdminOperationCases } from "@/features/platform-admin/api/platform-admin-operations-api";

vi.mock("@/shared/auth/platform-admin-loader", () => ({
  requirePlatformAdminLoaderAuth: vi.fn(async () => ({
    authenticated: true,
    platformAdmin: { role: "OWNER" },
  })),
}));

vi.mock("@/features/platform-admin/api/platform-admin-operations-api", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/features/platform-admin/api/platform-admin-operations-api")
  >()),
  fetchAdminOperationCases: vi.fn(),
}));

vi.mock("@/features/platform-admin/api/platform-admin-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/platform-admin/api/platform-admin-api")>()),
  fetchPlatformAdminClubs: vi.fn(),
  fetchPlatformAdminSummary: vi.fn(),
}));

import {
  fetchPlatformAdminClubs,
  fetchPlatformAdminSummary,
} from "@/features/platform-admin/api/platform-admin-api";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import { anonymousAuth } from "@/shared/auth/auth-state";
import { requirePlatformAdminLoaderAuth } from "@/shared/auth/platform-admin-loader";
import { adminTodayLoaderFactory } from "./admin-today-data";
import { adminShellLoaderFactory } from "./admin-shell-data";

const unresolved = ["OPEN", "ACKNOWLEDGED", "SNOOZED"];
const emptyCases = {
  schema: "admin.operation_cases.v1" as const,
  generatedAt: "2026-08-04T00:05:00Z",
  counts: { open: 0, critical: 0, assignedToMe: 0, snoozed: 0 },
  sources: [], items: [], nextCursor: null,
};

function requestArgs(path: string, signal?: AbortSignal) {
  return createLoaderArgs({
    request: new Request("https://example.com" + path, { signal }), params: {}, pattern: "/admin/today",
  });
}

function visit(client: QueryClient, path: string, signal?: AbortSignal) {
  const args = requestArgs(path, signal);
  return Promise.all([adminTodayLoaderFactory(client)(args), adminShellLoaderFactory(client)(args)]);
}

function signedInAs(userId: string, role: string): AuthMeResponse {
  return {
    ...anonymousAuth,
    authenticated: true,
    userId,
    platformAdmin: { userId, email: "admin@example.test", role },
  };
}

function seededClient() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } },
  });
  client.setQueryData(platformAdminSummaryQuery().queryKey, {
    platformRole: "OWNER",
    activeClubCount: 0,
    domainActionRequiredCount: 0,
    domainsRequiringAction: [],
  });
  client.setQueryData(platformAdminClubsQuery().queryKey, { items: [] });
  return client;
}

describe("adminShellLoaderFactory", () => {
  beforeEach(() => {
    vi.mocked(fetchAdminOperationCases).mockReset();
  });

  it("prefetches the optional operations summary without making its failure route-fatal", async () => {
    vi.mocked(fetchAdminOperationCases).mockRejectedValue(new Error("operations unavailable"));

    await expect(adminShellLoaderFactory(seededClient())()).resolves.toMatchObject({
      authenticated: true,
    });
    expect(fetchAdminOperationCases).toHaveBeenCalledOnce();
  });
});

it("shares the filtered case request between the shell and today's list", async () => {
  vi.mocked(fetchAdminOperationCases).mockReset();
  const client = seededClient();
  const args = createLoaderArgs({
    request: new Request("https://example.com/admin/today?state=open"), params: {}, pattern: "/admin/today",
  });
  vi.mocked(fetchAdminOperationCases).mockResolvedValue({
    schema: "admin.operation_cases.v1",
    generatedAt: "2026-08-04T00:05:00Z",
    counts: { open: 0, critical: 0, assignedToMe: 0, snoozed: 0 },
    sources: [], items: [], nextCursor: null,
  });
  await Promise.all([adminShellLoaderFactory(client)(args), adminTodayLoaderFactory(client)(args)]);
  expect(fetchAdminOperationCases).toHaveBeenCalledOnce();
  expect(fetchAdminOperationCases).toHaveBeenCalledWith({ states: ["OPEN"] });
});

describe("first load of today's operations", () => {
  beforeEach(() => {
    vi.mocked(requirePlatformAdminLoaderAuth).mockClear();
    vi.mocked(fetchPlatformAdminSummary).mockReset();
    vi.mocked(fetchPlatformAdminClubs).mockReset().mockResolvedValue({ items: [] });
    vi.mocked(fetchAdminOperationCases).mockReset().mockResolvedValue(emptyCases);
  });

  it("requests the default unresolved list once and reuses it when a case is opened", async () => {
    const client = seededClient();
    await visit(client, "/admin/today");
    expect(fetchAdminOperationCases).toHaveBeenCalledExactlyOnceWith({ states: unresolved });

    await visit(client, "/admin/today?case=case-1&state=open%2Cacknowledged%2Csnoozed");
    expect(fetchAdminOperationCases).toHaveBeenCalledOnce();
  });

  it("keeps every state for a linked case without a state filter", async () => {
    await visit(seededClient(), "/admin/today?case=case-1");
    expect(fetchAdminOperationCases).toHaveBeenCalledExactlyOnceWith({});
  });

  it("loads today's list once across the index redirect", async () => {
    const client = seededClient();
    await adminShellLoaderFactory(client)(createLoaderArgs({
      request: new Request("https://example.com/admin"), params: {}, pattern: "/admin",
    }));
    await visit(client, "/admin/today");
    expect(fetchAdminOperationCases).toHaveBeenCalledExactlyOnceWith({ states: unresolved });
  });

  it("loads the list for each filter once", async () => {
    const client = seededClient();
    await visit(client, "/admin/today?state=open");
    await visit(client, "/admin/today?state=resolved");
    expect(vi.mocked(fetchAdminOperationCases).mock.calls).toEqual([
      [{ states: ["OPEN"] }],
      [{ states: ["RESOLVED"] }],
    ]);
  });

  it("starts the list without waiting for the required summary", async () => {
    let finishSummary!: (summary: Awaited<ReturnType<typeof fetchPlatformAdminSummary>>) => void;
    vi.mocked(fetchPlatformAdminSummary).mockReturnValue(new Promise(resolve => { finishSummary = resolve; }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const loading = adminShellLoaderFactory(client)();

    await vi.waitFor(() => expect(fetchAdminOperationCases).toHaveBeenCalledOnce());
    expect(fetchPlatformAdminClubs).toHaveBeenCalledOnce();

    finishSummary({
      platformRole: "OWNER", activeClubCount: 0, domainActionRequiredCount: 0, domains: [], domainsRequiringAction: [],
    });
    await expect(loading).resolves.toMatchObject({ authenticated: true });
  });

  it("still fails the shell when the required summary fails", async () => {
    vi.mocked(fetchPlatformAdminSummary).mockRejectedValue(new Error("summary unavailable"));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await expect(adminShellLoaderFactory(client)()).rejects.toThrow("summary unavailable");
  });

  it("does not repeat a failed list between the shell and its child", async () => {
    vi.mocked(fetchAdminOperationCases).mockRejectedValue(new Error("operations unavailable"));
    await expect(visit(seededClient(), "/admin/today")).resolves.toBeDefined();
    expect(fetchAdminOperationCases).toHaveBeenCalledOnce();
  });

  it("requests nothing from either loader before access is confirmed", async () => {
    let deny!: (response: Response) => void;
    vi.mocked(requirePlatformAdminLoaderAuth)
      .mockReturnValueOnce(new Promise((_resolve, reject) => { deny = reject; }));
    const redirect = new Response(null, { status: 302, headers: { Location: "/login" } });
    const loading = visit(seededClient(), "/admin/today");
    const rejected = expect(loading).rejects.toBe(redirect);

    expect(fetchAdminOperationCases).not.toHaveBeenCalled();
    deny(redirect);
    await rejected;
    expect(requirePlatformAdminLoaderAuth).toHaveBeenCalledOnce();
    expect(fetchAdminOperationCases).not.toHaveBeenCalled();
  });

  it("checks access again on every navigation", async () => {
    const client = seededClient();
    await visit(client, "/admin/today");
    const redirect = new Response(null, { status: 302, headers: { Location: "/app" } });
    vi.mocked(requirePlatformAdminLoaderAuth).mockRejectedValueOnce(redirect);

    await expect(visit(client, "/admin/today?state=resolved")).rejects.toBe(redirect);
    expect(requirePlatformAdminLoaderAuth).toHaveBeenCalledTimes(2);
    expect(fetchAdminOperationCases).toHaveBeenCalledOnce();
  });

  it.each(["/admin", "/admin/", "/admin/today", "/admin/today/"])(
    "prefetches the unresolved list once when %s opens today's page",
    async (path) => {
      const client = seededClient();
      await adminShellLoaderFactory(client)(requestArgs(path));
      await visit(client, "/admin/today/");
      expect(fetchAdminOperationCases).toHaveBeenCalledExactlyOnceWith({ states: unresolved });
    },
  );

  it("keeps every state for a linked case behind a trailing slash", async () => {
    await visit(seededClient(), "/admin/today/?case=case-1&source=notification");
    expect(fetchAdminOperationCases).toHaveBeenCalledExactlyOnceWith({ sources: ["NOTIFICATION"] });
  });

  it.each(["/admin/clubs?state=open", "/admin/clubs/today", "/admin/audit/?source=notification"])(
    "does not read another tab's search as a case filter (%s)",
    async (path) => {
      await adminShellLoaderFactory(seededClient())(requestArgs(path));
      expect(fetchAdminOperationCases).toHaveBeenCalledExactlyOnceWith({});
    },
  );
});

describe("a lazy child that starts after the shell loader", () => {
  const redirect = new Response(null, { status: 302, headers: { Location: "/login" } });

  beforeEach(() => {
    vi.mocked(requirePlatformAdminLoaderAuth).mockClear();
    vi.mocked(fetchPlatformAdminSummary).mockReset().mockResolvedValue({
      platformRole: "OWNER", activeClubCount: 0, domainActionRequiredCount: 0, domains: [], domainsRequiringAction: [],
    });
    vi.mocked(fetchPlatformAdminClubs).mockReset().mockResolvedValue({ items: [] });
    vi.mocked(fetchAdminOperationCases).mockReset().mockResolvedValue(emptyCases);
  });

  it("requests no list after the shell was denied", async () => {
    vi.mocked(requirePlatformAdminLoaderAuth).mockRejectedValueOnce(redirect);
    const client = seededClient();
    const args = requestArgs("/admin/today");

    await expect(adminShellLoaderFactory(client)(args)).rejects.toBe(redirect);
    await expect(adminTodayLoaderFactory(client)(args)).rejects.toBe(redirect);
    expect(requirePlatformAdminLoaderAuth).toHaveBeenCalledOnce();
    expect(fetchAdminOperationCases).not.toHaveBeenCalled();
  });

  it.each([
    ["loaded", () => vi.mocked(fetchAdminOperationCases).mockResolvedValue(emptyCases)],
    ["failed", () => vi.mocked(fetchAdminOperationCases).mockRejectedValue(new Error("operations unavailable"))],
  ])("does not repeat a list that already %s", async (_result, prepare) => {
    prepare();
    const client = seededClient();
    client.setDefaultOptions({ queries: { retry: false, staleTime: 0 } });
    const args = requestArgs("/admin/today");

    await adminShellLoaderFactory(client)(args);
    await adminTodayLoaderFactory(client)(args);
    expect(fetchAdminOperationCases).toHaveBeenCalledOnce();

    // A later navigation reads the list again.
    await adminTodayLoaderFactory(client)(requestArgs("/admin/today"));
    expect(fetchAdminOperationCases).toHaveBeenCalledTimes(2);
  });
});

describe("another tab signing in to a different admin account", () => {
  const owner = signedInAs("user-1", "OWNER");
  const operator = signedInAs("user-2", "OPERATOR");

  beforeEach(() => {
    vi.mocked(requirePlatformAdminLoaderAuth).mockClear();
    vi.mocked(fetchAdminOperationCases).mockReset().mockResolvedValue(emptyCases);
  });

  it.each([
    ["user and role", operator],
    ["user", signedInAs("user-2", "OWNER")],
    ["role", signedInAs("user-1", "OPERATOR")],
  ])("opens the next page as a new document when the %s changed", async (_change, nextAuth) => {
    vi.mocked(requirePlatformAdminLoaderAuth)
      .mockResolvedValueOnce(owner)
      .mockResolvedValueOnce(nextAuth)
      .mockResolvedValueOnce(nextAuth)
      .mockResolvedValueOnce(nextAuth);
    const client = seededClient();
    await visit(client, "/admin/today");

    // The old cache stays unusable until the document is replaced, and the latest destination wins.
    for (const path of ["/admin/today?state=resolved&case=case-1", "/admin/today?state=open"]) {
      const response = await visit(client, path).catch((error: unknown) => error);
      if (!(response instanceof Response)) throw new Error("expected a redirect");
      expect(response.headers.get("Location")).toBe(path);
      expect(response.headers.get("X-Remix-Reload-Document")).toBe("true");
    }
    expect(fetchAdminOperationCases).toHaveBeenCalledOnce();

    // The new document has its own cache, so it does not redirect again.
    await expect(visit(seededClient(), "/admin/today?state=open")).resolves.toEqual([null, nextAuth]);
    expect(requirePlatformAdminLoaderAuth).toHaveBeenCalledTimes(4);
  });

  it("keeps the cache when only the profile of the same account changed", async () => {
    vi.mocked(requirePlatformAdminLoaderAuth)
      .mockResolvedValueOnce(owner)
      .mockResolvedValueOnce({ ...owner, accountName: "새 이름" });
    const client = seededClient();
    await visit(client, "/admin/today");
    await expect(visit(client, "/admin/today")).resolves.toBeDefined();
    expect(requirePlatformAdminLoaderAuth).toHaveBeenCalledTimes(2);
    expect(fetchAdminOperationCases).toHaveBeenCalledOnce();
  });

  it("ignores the late answer of an abandoned navigation", async () => {
    let answer!: (auth: AuthMeResponse) => void;
    vi.mocked(requirePlatformAdminLoaderAuth)
      .mockReturnValueOnce(new Promise(resolve => { answer = resolve; }))
      .mockResolvedValueOnce(operator)
      .mockResolvedValueOnce(operator);
    const client = seededClient();
    const navigation = new AbortController();
    const abandoned = expect(visit(client, "/admin/today", navigation.signal))
      .rejects.toHaveProperty("name", "AbortError");
    navigation.abort();
    await visit(client, "/admin/today?state=open");

    answer(owner);
    await abandoned;
    expect(fetchAdminOperationCases).toHaveBeenCalledExactlyOnceWith({ states: ["OPEN"] });

    await expect(visit(client, "/admin/today?state=resolved")).resolves.toEqual([null, operator]);
  });
});
