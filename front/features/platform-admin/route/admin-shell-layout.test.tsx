import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider, useInfiniteQuery } from "@tanstack/react-query";
import { MemoryRouter, Navigate, Routes, Route, useSearchParams } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  PlatformAdminClubListResponse,
  PlatformAdminSummaryResponse,
} from "@/features/platform-admin/model/platform-admin-domain-types";
import type { AdminOperationCasesResponse } from "@/features/platform-admin/api/platform-admin-operations-contracts";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import {
  platformAdminClubsQuery,
  platformAdminSummaryQuery,
} from "@/features/platform-admin/queries/platform-admin-queries";
import { todaySearch } from "@/features/platform-admin/model/platform-admin-operations-model";
import { platformAdminOperationCasePagesQuery } from "@/features/platform-admin/queries/platform-admin-operations-queries";
import { findUnnamedInteractiveElements } from "@/shared/testing/accessibility-checks";

vi.mock("@/shared/auth/session-api", () => ({
  logoutCurrentSession: vi.fn(),
}));

vi.mock("@/features/platform-admin/api/platform-admin-operations-api", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/features/platform-admin/api/platform-admin-operations-api")
  >()),
  fetchAdminOperationCases: vi.fn(),
}));

import { logoutCurrentSession } from "@/shared/auth/session-api";
import { fetchAdminOperationCases } from "@/features/platform-admin/api/platform-admin-operations-api";
import { AdminShellLayout } from "./admin-shell-layout";

const summary: PlatformAdminSummaryResponse = {
  platformRole: "OWNER",
  activeClubCount: 1,
  domainActionRequiredCount: 0,
  domainsRequiringAction: [],
};

const clubs: PlatformAdminClubListResponse = { items: [] };

const operations: AdminOperationCasesResponse = {
  schema: "admin.operation_cases.v1",
  generatedAt: "2026-08-04T10:00:00Z",
  counts: { open: 8, critical: 1, assignedToMe: 2, snoozed: 1 },
  sources: [
    {
      sourceType: "NOTIFICATION",
      status: "AVAILABLE",
      generatedAt: "2026-08-04T10:00:00Z",
      lastSuccessfulAt: "2026-08-04T10:00:00Z",
      authoritative: true,
    },
  ],
  items: [],
  nextCursor: null,
};

const auth = {
  authenticated: true,
  userId: "platform-owner-user",
  membershipId: null,
  clubId: null,
  email: "owner@example.com",
  displayName: "OWNER admin",
  accountName: "OWNER admin",
  role: null,
  membershipStatus: null,
  approvalState: "INACTIVE",
  currentMembership: null,
  joinedClubs: [
    {
      clubId: "club-reading-sai",
      clubSlug: "reading-sai",
      clubName: "읽는사이",
      membershipId: "membership-host",
      role: "HOST",
      status: "ACTIVE",
      primaryHost: null,
    },
  ],
  platformAdmin: { userId: "platform-owner-user", email: "owner@example.com", role: "OWNER" },
  recommendedAppEntryUrl: "/admin",
} satisfies AuthMeResponse;

function renderShell(
  initialEntry: string,
  opts: { auth?: typeof auth | null; operations?: AdminOperationCasesResponse } = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } },
  });
  queryClient.setQueryData(platformAdminSummaryQuery().queryKey, summary);
  queryClient.setQueryData(platformAdminClubsQuery().queryKey, clubs);
  // Today's page shares its unresolved list with the shell. Other tabs read every state.
  for (const filter of [{}, todaySearch(new URLSearchParams()).filter]) {
    queryClient.setQueryData(
      platformAdminOperationCasePagesQuery(filter).queryKey,
      { pages: [opts.operations ?? operations], pageParams: [null] },
    );
  }
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/admin/*" element={<AdminShellLayout auth={opts.auth ?? auth} />}>
            <Route path="today" element={<div>today content</div>} />
            <Route path="clubs" element={<div>clubs content</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
);
}

function TodayList() {
  const [searchParams] = useSearchParams();
  const list = useInfiniteQuery(
    platformAdminOperationCasePagesQuery(todaySearch(searchParams).filter, { active: true }),
  );
  return <div>{list.isSuccess ? "list ready" : "list loading"}</div>;
}

function renderUnseededShell(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } },
  });
  queryClient.setQueryData(platformAdminSummaryQuery().queryKey, summary);
  queryClient.setQueryData(platformAdminClubsQuery().queryKey, clubs);
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/admin" element={<AdminShellLayout auth={auth} />}>
            <Route index element={<Navigate to="today" replace />} />
            <Route path="today" element={<TodayList />} />
            <Route path="clubs" element={<div>clubs content</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("AdminShellLayout", () => {
  beforeEach(() => {
    vi.mocked(logoutCurrentSession).mockReset();
    vi.mocked(fetchAdminOperationCases).mockReset();
  });

  it.each([
    ["/admin", { states: ["OPEN", "ACKNOWLEDGED", "SNOOZED"] }],
    ["/admin/", { states: ["OPEN", "ACKNOWLEDGED", "SNOOZED"] }],
    ["/admin/today", { states: ["OPEN", "ACKNOWLEDGED", "SNOOZED"] }],
    ["/admin/today/", { states: ["OPEN", "ACKNOWLEDGED", "SNOOZED"] }],
    ["/admin/today/?state=resolved", { states: ["RESOLVED"] }],
    ["/admin/today?case=case-1", {}],
    ["/admin/today/?case=case-1", {}],
  ])("shares one list request with today's page at %s", async (path, filter) => {
    vi.mocked(fetchAdminOperationCases).mockResolvedValue(operations);
    const { container } = renderUnseededShell(path);

    expect(await screen.findByText("list ready")).toBeInTheDocument();
    expect(container.querySelector(".admin-command-status")).toHaveTextContent("전체 미해결 8건");
    expect(screen.getByRole("navigation", { name: "현재 위치" })).not.toBeEmptyDOMElement();
    expect(fetchAdminOperationCases).toHaveBeenCalledExactlyOnceWith(filter);
  });

  it("does not read another tab's search as a case filter", async () => {
    vi.mocked(fetchAdminOperationCases).mockResolvedValue(operations);
    const { container } = renderUnseededShell("/admin/clubs?state=open");

    await waitFor(() => {
      expect(container.querySelector(".admin-command-status")).toHaveTextContent("전체 미해결 8건");
    });
    expect(fetchAdminOperationCases).toHaveBeenCalledExactlyOnceWith({});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders the command status, ledger navigation, and breadcrumb", () => {
    const { container } = renderShell("/admin/today");
    expect(screen.getAllByText("소유자").length).toBeGreaterThan(0);
    expect(container.querySelector(".admin-command-status")).toHaveTextContent(
      "전체 신호 정상 · 전체 미해결 8건 · 19:00 기준",
    );
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByText("운영 현황")).toBeInTheDocument();
    expect(screen.getByText("today content")).toBeInTheDocument();
    expect(screen.queryByText("조치 필요 클럽")).not.toBeInTheDocument();
    expect(screen.queryByText("공개 준비")).not.toBeInTheDocument();
    expect(screen.queryByText("도메인 조치")).not.toBeInTheDocument();
  });

  it.each([
    [0, "전체 신호 확인 불가 · 미해결 건수 확인 불가 · 19:00 기준"],
    [3, "전체 신호 확인 불가 · 확인된 미해결 3건 · 19:00 기준"],
  ])("keeps only a positive open count when every source is unavailable (%s)", (open, text) => {
    const { container } = renderShell("/admin/today", {
      operations: {
        ...operations,
        counts: { open, critical: 0, assignedToMe: 0, snoozed: 0 },
        sources: operations.sources.map((source) => ({ ...source, status: "UNAVAILABLE", authoritative: false })),
      },
    });
    expect(container.querySelector(".admin-command-status")).toHaveTextContent(text);
  });

  it("preserves the shell and route content when an operations summary is unavailable", async () => {
    vi.mocked(fetchAdminOperationCases).mockRejectedValue(new Error("operations unavailable"));
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    queryClient.setQueryData(platformAdminSummaryQuery().queryKey, summary);
    queryClient.setQueryData(platformAdminClubsQuery().queryKey, clubs);

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/admin/today"]}>
          <Routes>
            <Route path="/admin/*" element={<AdminShellLayout auth={auth} />}>
              <Route path="today" element={<div>today content</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByText("today content")).toBeInTheDocument();
    expect(screen.getByText("운영 현황")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        "운영 신호 확인 불가 · 잠시 후 다시 확인",
      );
    });
  });

  it("renders the new-club button for OWNER role", () => {
    renderShell("/admin/today");
    expect(screen.getByRole("link", { name: /새 클럽/ })).toBeInTheDocument();
  });

  it("closes workspace and navigation in order and returns keyboard focus", () => {
    renderShell("/admin/today");
    const menu = screen.getByRole("button", { name: "메뉴" });
    fireEvent.click(menu);
    const workspace = screen.getByRole("button", { name: "내 공간" });
    fireEvent.click(workspace);
    fireEvent.keyDown(workspace, { key: "Escape" });
    expect(workspace).toHaveAttribute("aria-expanded", "false");
    expect(menu).toHaveAttribute("aria-expanded", "true");
    fireEvent.keyDown(screen.getByRole("link", { name: "클럽 목록" }), { key: "Escape" });
    expect(menu).toHaveAttribute("aria-expanded", "false");
    expect(menu).toHaveFocus();
  });

  it("keeps the operating wordmark and role badge", () => {
    renderShell("/admin/today");
    expect(screen.getByText("ReadMates · 운영")).toBeInTheDocument();
    expect(screen.getByText("소유자", { selector: ".admin-shell__role-badge" })).toBeInTheDocument();
  });

  it("shows the onboarding modal when ?onboarding=1 is present", () => {
    renderShell("/admin/today?onboarding=1");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("does not show the onboarding modal without the query param", () => {
    renderShell("/admin/today");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("exposes navigation and main landmarks with a skip link to main content", () => {
    const { container } = renderShell("/admin/today");
    expect(screen.getByRole("navigation", { name: "플랫폼 관리 메뉴" })).toBeInTheDocument();
    expect(screen.getAllByRole("navigation").map((nav) => nav.getAttribute("aria-label"))).toEqual([
      "현재 위치",
      "플랫폼 관리 메뉴",
    ]);
    const main = screen.getByRole("main");
    expect(main).toHaveAttribute("id", "admin-main");
    expect(main).toHaveAttribute("tabindex", "-1");
    const skipLink = screen.getByRole("link", { name: "본문으로 건너뛰기" });
    expect(skipLink).toHaveAttribute("href", "#admin-main");
    fireEvent.click(skipLink);
    expect(main).toHaveFocus();
    expect(findUnnamedInteractiveElements(container)).toEqual([]);
  });

  it("replaces the member-space link with current-account workspace destinations", () => {
    renderShell("/admin/today");

    expect(screen.queryByRole("link", { name: /멤버 공간/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "내 공간" }));

    expect(screen.getByRole("link", { name: "읽는사이 호스트 공간" })).toHaveAttribute(
      "href",
      "/clubs/reading-sai/app/host",
    );
    expect(screen.getByRole("link", { name: "읽는사이 멤버 공간" })).toHaveAttribute(
      "href",
      "/clubs/reading-sai/app",
    );
  });

  it("sends other-account login through logout and a safe admin return path", async () => {
    vi.mocked(logoutCurrentSession).mockResolvedValue(new Response(null, { status: 204 }));
    const assign = vi.fn();
    vi.stubGlobal("location", { assign });

    renderShell("/admin/clubs?filter=ready#top");
    fireEvent.click(screen.getByRole("button", { name: "내 공간" }));
    fireEvent.click(screen.getByRole("button", { name: "다른 계정으로 로그인" }));

    await waitFor(() => {
      expect(logoutCurrentSession).toHaveBeenCalledTimes(1);
      expect(assign).toHaveBeenCalledWith("/login?returnTo=%2Fadmin%2Fclubs%3Ffilter%3Dready%23top");
    });
  });
});
