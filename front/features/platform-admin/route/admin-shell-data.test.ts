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

import { adminTodayLoaderFactory } from "./admin-today-data";
import { adminShellLoaderFactory } from "./admin-shell-data";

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
