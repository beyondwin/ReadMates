import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { adminTodayLoaderFactory } from "./admin-today-data";

const operationsApi = vi.hoisted(() => ({ fetchCases: vi.fn() }));

vi.mock("@/features/platform-admin/api/platform-admin-operations-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/platform-admin/api/platform-admin-operations-api")>()),
  fetchAdminOperationCases: operationsApi.fetchCases,
}));

vi.mock("@/shared/auth/platform-admin-loader", () => ({
  requirePlatformAdminLoaderAuth: vi.fn(async () => ({ authenticated: true, platformAdmin: { role: "OWNER" } })),
}));

beforeEach(() => {
  vi.clearAllMocks();
  operationsApi.fetchCases.mockResolvedValue({
    schema: "admin.operation_cases.v1",
    generatedAt: "2026-08-04T10:00:00Z",
    counts: { open: 0, critical: 0, assignedToMe: 0, snoozed: 0 },
    sources: [],
    items: [],
    nextCursor: null,
  });
});

describe("adminTodayLoaderFactory", () => {
  it("prefetches only the operation case list for the parsed URL filter", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    await adminTodayLoaderFactory(client)({
      request: new Request("https://readmates.example/admin/today?state=open&source=notification&unknown=raw"),
    } as never);

    expect(operationsApi.fetchCases).toHaveBeenCalledOnce();
    expect(operationsApi.fetchCases).toHaveBeenCalledWith({
      states: ["OPEN"],
      sources: ["NOTIFICATION"],
    });
  });

  it("prefetches the unresolved list that the page shows without a state filter", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    await adminTodayLoaderFactory(client)({
      request: new Request("https://readmates.example/admin/today?source=notification"),
    } as never);

    expect(operationsApi.fetchCases).toHaveBeenCalledExactlyOnceWith({
      states: ["OPEN", "ACKNOWLEDGED", "SNOOZED"],
      sources: ["NOTIFICATION"],
    });
  });

  it.each([
    ["/admin/today/", { states: ["OPEN", "ACKNOWLEDGED", "SNOOZED"] }],
    ["/admin/today/?case=case-1", {}],
    ["/admin/today?case=case-1", {}],
  ])("prefetches the list that the page shows for %s", async (path, filter) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    await adminTodayLoaderFactory(client)({ request: new Request("https://readmates.example" + path) } as never);

    expect(operationsApi.fetchCases).toHaveBeenCalledExactlyOnceWith(filter);
  });

  it("prefetches the unassigned list from a saved URL", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    await adminTodayLoaderFactory(client)({
      request: new Request("https://readmates.example/admin/today?state=open&assignee=unassigned"),
    } as never);

    expect(operationsApi.fetchCases).toHaveBeenCalledExactlyOnceWith({ states: ["OPEN"], assignee: "UNASSIGNED" });
  });
});
