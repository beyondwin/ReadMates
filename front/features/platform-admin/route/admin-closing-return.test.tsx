import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminOperationCase } from "@/features/platform-admin/api/platform-admin-operations-contracts";
import { adminOperationsKeys } from "@/features/platform-admin/queries/platform-admin-operations-queries";
import { AdminHostClubs } from "../ui/admin-club-names";
import { AdminBreadcrumbProvider } from "./admin-breadcrumb-context";
import { AdminClubDetailRoute } from "./admin-club-detail-route";
import { AdminTodayRoute } from "./admin-today-route";

const api = vi.hoisted(() => ({
  cases: vi.fn(),
  detail: vi.fn(),
  risks: vi.fn(),
  clubs: vi.fn(),
  summary: vi.fn(),
  grants: vi.fn(),
  operations: vi.fn(),
}));

vi.mock("@/features/platform-admin/api/platform-admin-operations-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/platform-admin/api/platform-admin-operations-api")>()),
  fetchAdminOperationCases: api.cases,
  fetchAdminOperationCase: api.detail,
}));
vi.mock("@/features/platform-admin/api/platform-admin-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/platform-admin/api/platform-admin-api")>()),
  fetchPlatformAdminTodayClosingRisks: api.risks,
  fetchPlatformAdminClubs: api.clubs,
  fetchPlatformAdminSummary: api.summary,
  listSupportAccessGrantsByClub: api.grants,
}));
vi.mock("@/features/platform-admin/api/platform-admin-club-operations-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/platform-admin/api/platform-admin-club-operations-api")>()),
  fetchAdminClubOperationsSnapshot: api.operations,
}));

const generatedAt = "2026-08-04T10:00:00Z";
const sessionId = "00000000-0000-4000-8000-000000000026";
const otherSessionId = "00000000-0000-4000-8000-000000000027";
const hostHref = `/clubs/alpha/app/host/sessions/${sessionId}/closing`;
const search = new URLSearchParams({
  case: "case-1", state: "open,acknowledged", source: "closing_risk", assignee: "me",
}).toString();
const todayPath = "/admin/today?" + search;
const clubPath = `/admin/clubs/club-1?closingSession=${sessionId}#club-closing`;
const returnName = "오늘의 운영 업무로 돌아가기";
const source = {
  sourceType: "CLOSING_RISK", status: "AVAILABLE", generatedAt, lastSuccessfulAt: generatedAt, authoritative: true,
} as const;

function closingCase(overrides: Partial<AdminOperationCase> = {}): AdminOperationCase {
  return {
    id: "case-1", sourceType: "CLOSING_RISK", clubId: "club-1", state: "OPEN", severity: "WARNING",
    summaryCode: "SESSION_CLOSING_BLOCKED", firstObservedAt: "2026-08-04T08:00:00Z", lastObservedAt: generatedAt,
    snoozedUntil: null, resolvedAt: null, assignedToMe: true, reopenCount: 0, version: 3, impactCount: 1,
    detailHref: hostHref, allowedActions: ["ACKNOWLEDGE", "SNOOZE", "RESOLVE"], source, ...overrides,
  };
}

const caseList = (items: AdminOperationCase[]) => ({
  schema: "admin.operation_cases.v1", generatedAt, sources: [source], items, nextCursor: null,
  counts: { open: items.length, critical: 0, assignedToMe: items.length, snoozed: 0 },
});
const caseDetail = (item: AdminOperationCase) => ({ schema: "admin.operation_cases.v1", item, history: [] });
const risk = {
  sessionId, sessionNumber: 7, bookTitle: "페인트", meetingDate: "2026-08-01", overallState: "BLOCKED",
  primaryBlocker: "SESSION_CLOSE_REQUIRED", hostClosingHref: hostHref, ledgerState: "ACTIVE",
};
const riskList = (items: object[]) => ({ schema: "admin.today_closing_risks.v1", generatedAt, items });
const todayRisk = { ...risk, clubId: "club-1", clubSlug: "alpha", clubName: "Alpha" };
const failure = (status: number) => Object.assign(new Error(), { status });

function snapshot(items: object[] = [risk]) {
  return {
    schema: "admin.club_operations_snapshot.v1", generatedAt,
    club: { clubId: "club-1", slug: "alpha", name: "Alpha", status: "ACTIVE", publicVisibility: "PRIVATE" },
    readiness: { state: "READY", blockingReasons: [], nextAction: null },
    memberActivity: { activeCount: 1, dormantCount: 0, pendingViewerCount: 0, hostCount: 1 },
    sessionProgress: { upcomingCount: 0, currentOpenCount: 0, closedCount: 0, publishedRecordCount: 0, incompleteRecordCount: 0 },
    notificationHealth: { pending: 0, failed: 0, dead: 0, lastSuccessAt: null, failureClusters: [], recentFailed7d: 0, priorFailed7d: 0 },
    aiUsage: { activeJobs: 0, failedRecentJobs: 0, staleCandidates: 0, costEstimateUsd: "0.0000", state: "NO_RECENT_USAGE", priorFailedJobs7d: 0 },
    closingRisks: { incompleteCount: items.length, blockedCount: items.length, readyCount: 0, items },
    safeLinks: [],
  };
}

function LocationProbe() {
  const location = useLocation();
  return (
    <>
      <output aria-label="current location">{location.pathname}{location.search}</output>
      <output aria-label="current state">{JSON.stringify(location.state)}</output>
    </>
  );
}

function renderAt(path: string, { state, hosted = [] }: { state?: unknown; hosted?: string[] } = {}) {
  // Data never goes stale by age, so every new read here is one that the return asked for.
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } },
  });
  const url = new URL(path, "https://example.test");
  render(
    <QueryClientProvider client={client}>
      <AdminBreadcrumbProvider>
        <AdminHostClubs.Provider value={new Set(hosted)}>
          <MemoryRouter initialEntries={[{ pathname: url.pathname, search: url.search, hash: url.hash, state }]}>
            <Routes>
              <Route path="/admin/today" element={<AdminTodayRoute />} />
              <Route path="/admin/clubs/:clubId" element={<AdminClubDetailRoute />} />
              <Route path="*" element={null} />
            </Routes>
            <LocationProbe />
          </MemoryRouter>
        </AdminHostClubs.Provider>
      </AdminBreadcrumbProvider>
    </QueryClientProvider>,
  );
  return client;
}

async function openClubClosing() {
  await screen.findByRole("heading", { name: "7회 · 페인트" });
  await userEvent.click(screen.getByRole("link", { name: "마감 운영에서 확인" }));
  return screen.findByRole("link", { name: returnName });
}

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
  api.cases.mockResolvedValue(caseList([closingCase()]));
  api.detail.mockResolvedValue(caseDetail(closingCase()));
  api.risks.mockResolvedValue(riskList([todayRisk]));
  api.clubs.mockResolvedValue({ items: [{
    clubId: "club-1", slug: "alpha", name: "Alpha", tagline: "", about: "", status: "ACTIVE", publicVisibility: "PRIVATE",
    domainCount: 0, domainActionRequiredCount: 0, notificationFailureCount: 0, aiFailureCount: 0,
    firstHostOnboardingState: "ASSIGNED",
  }] });
  api.summary.mockResolvedValue({
    platformRole: "OPERATOR", activeClubCount: 1, domainActionRequiredCount: 0, domains: [], domainsRequiringAction: [],
  });
  api.grants.mockResolvedValue([]);
  api.operations.mockResolvedValue(snapshot());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("returning from club closing to the case it was opened from", () => {
  it("restores the case and filters by keyboard and shows a case resolved in the meantime", async () => {
    renderAt(todayPath);
    const back = await openClubClosing();
    await waitFor(() => expect(document.getElementById("club-closing")).toHaveFocus());
    const listReads = api.cases.mock.calls.length;

    api.cases.mockResolvedValue(caseList([]));
    api.detail.mockResolvedValue(caseDetail(closingCase({
      state: "RESOLVED", version: 4, resolvedAt: generatedAt, allowedActions: [],
    })));
    back.focus();
    await userEvent.keyboard("{Enter}");

    expect(await screen.findByText(/현재 목록에 없는 업무입니다/)).toBeVisible();
    expect(screen.getByLabelText("current location").textContent).toBe(todayPath);
    expect(within(screen.getByRole("region", { name: "처리할 일 상세" })).getByText("현재 상태 · 해결됨")).toBeVisible();
    expect(api.cases.mock.calls.length).toBeGreaterThan(listReads);
    expect(screen.getByRole("link", { name: "마감 운영에서 확인" })).toHaveFocus();
  });

  it("reads the closing step again instead of repeating the one seen before", async () => {
    renderAt(todayPath);
    const back = await openClubClosing();
    api.risks.mockResolvedValue(riskList([{ ...todayRisk, primaryBlocker: "FEEDBACK_DOCUMENT_REQUIRED" }]));
    await userEvent.click(back);
    const detail = await screen.findByRole("region", { name: "처리할 일 상세" });
    await waitFor(() => expect(detail).toHaveTextContent("피드백 문서 필요"));
    expect(detail).not.toHaveTextContent("모임 종료 필요");
  });

  it("returns to the mobile detail and then to its row", async () => {
    vi.stubGlobal("matchMedia", vi.fn().mockImplementation(() => ({
      matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn(),
    })));
    renderAt(todayPath);
    await userEvent.click(await openClubClosing());
    const toList = await screen.findByRole("button", { name: "목록으로" });
    expect(toList).toHaveFocus();
    await userEvent.click(toList);
    expect(screen.getByRole("button", { name: /7회 · 페인트/, pressed: true })).toHaveFocus();
    expect(screen.getByLabelText("current location").textContent).toBe(todayPath + "&view=list");
  });

  it("does not report a failed read as a case that left the list", async () => {
    renderAt(todayPath);
    const back = await openClubClosing();
    api.cases.mockResolvedValue(caseList([]));
    api.detail.mockRejectedValue(failure(503));
    await userEvent.click(back);
    expect(await screen.findByText(/업무를 불러오지 못했습니다/)).toBeVisible();
    expect(screen.queryByText(/현재 목록에 없는 업무/)).toBeNull();
  });

  it("does not bring the case back after access is revoked", async () => {
    const client = renderAt(todayPath);
    const back = await openClubClosing();
    api.cases.mockRejectedValue(failure(403));
    api.detail.mockRejectedValue(failure(403));
    await userEvent.click(back);
    expect(await screen.findByText(/현재 역할로 처리할 일을 확인할 수 없습니다/)).toBeVisible();
    expect(screen.queryByRole("region", { name: "처리할 일 상세" })).toBeNull();
    expect(client.getQueriesData({ queryKey: adminOperationsKeys.cases() }).filter(([, data]) => data !== undefined)).toEqual([]);
  });

  it("sends a host of the club to the host page without a return for administrators", async () => {
    renderAt(todayPath, { hosted: ["alpha"] });
    await screen.findByRole("heading", { name: "7회 · 페인트" });
    await userEvent.click(screen.getByRole("link", { name: "마감 운영에서 확인" }));
    expect(screen.getByLabelText("current location").textContent).toBe(hostHref);
    expect(screen.getByLabelText("current state").textContent).toBe("null");
  });
});

describe("club closing opened on its own", () => {
  const origin = (overrides: object) => ({ closingReturn: { clubId: "club-1", sessionId, search, ...overrides } });

  it.each([
    ["no origin", undefined],
    ["the same session number in another club", origin({ clubId: "club-2" })],
    ["another session", origin({ sessionId: otherSessionId })],
    ["an outside address", origin({ search: "https://example.test/" })],
  ])("does not offer a return for %s", async (_name, state) => {
    renderAt(clubPath, { state });
    expect(await screen.findByRole("region", { name: "선택한 회차" })).toHaveTextContent("페인트");
    expect(screen.queryByRole("link", { name: returnName })).toBeNull();
  });

  it("separates a failed session read from a session that is no longer listed", async () => {
    api.operations.mockResolvedValue(snapshot([]));
    api.risks.mockRejectedValue(failure(503));
    renderAt(clubPath, { state: origin({}) });
    expect(await screen.findByText(/선택한 회차를 불러오지 못했어요/)).toBeVisible();
    expect(screen.queryByText(/현재 목록에서 선택한 회차/)).toBeNull();
    expect(screen.getByRole("link", { name: returnName })).toBeVisible();

    api.risks.mockResolvedValue(riskList([]));
    const selected = screen.getByRole("region", { name: "선택한 회차" });
    await userEvent.click(within(selected).getByRole("button", { name: "다시 확인" }));
    expect(await screen.findByText(/현재 목록에서 선택한 회차를 확인할 수 없어요/)).toBeVisible();
    expect(screen.queryByText(/선택한 회차를 불러오지 못했어요/)).toBeNull();
  });

  it("keeps the return when the club operations cannot be read", async () => {
    api.operations.mockRejectedValue(failure(503));
    renderAt(clubPath, { state: origin({}) });
    expect(await screen.findByText(/운영 현황을 불러오지 못했습니다/)).toBeVisible();
    expect(screen.getByRole("link", { name: returnName })).toHaveAttribute("href", todayPath);
  });
});
