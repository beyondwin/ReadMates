import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import {
  platformAdminAiGenerationCapabilitiesQuery,
  platformAdminAiOpsJobsQuery,
  platformAdminAiOpsSummaryQuery,
} from "@/features/platform-admin/queries/platform-admin-ai-ops-queries";
import { platformAdminSummaryQuery } from "@/features/platform-admin/queries/platform-admin-queries";
import { findUnnamedInteractiveElements } from "@/shared/testing/accessibility-checks";
import { AdminAiOpsRoute } from "./admin-ai-ops-route";

function renderRoute(initialEntry = "/admin/ai-ops", enabled = true) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  queryClient.setQueryDefaults(platformAdminAiGenerationCapabilitiesQuery().queryKey, { refetchOnMount: false });
  queryClient.setQueryData(platformAdminAiGenerationCapabilitiesQuery().queryKey, { enabled });
  queryClient.setQueryData(platformAdminSummaryQuery().queryKey, {
    platformRole: "OWNER",
    activeClubCount: 0,
    domainActionRequiredCount: 0,
    domainsRequiringAction: [],
  });
  queryClient.setQueryData(platformAdminAiOpsSummaryQuery("30d").queryKey, {
    activeJobCount: 0,
    failedLast24h: 0,
    monthToDateCostEstimateUsd: "0",
    failureCodes: [{ code: "PROVIDER_RATE_LIMITED", count: 2 }],
    providerCosts: [],
    staleCandidateCount: 0,
    costTrend: {
      window: "30d",
      currentCostUsd: "0.0000",
      priorCostUsd: "0.0000",
      currentJobCount: 0,
      priorJobCount: 0,
      deltaDirection: "NONE",
      availability: "NOT_ENOUGH_DATA",
    },
  });
  queryClient.setQueryData(platformAdminAiOpsJobsQuery().queryKey, { items: [], nextCursor: null });
  queryClient.setQueryData(platformAdminAiOpsJobsQuery({ errorCode: "PROVIDER_RATE_LIMITED" }).queryKey, {
    items: [],
    nextCursor: null,
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AdminAiOpsRoute />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("AdminAiOpsRoute", () => {
  it("does not show cached costs or actions while generation is off", () => {
    renderRoute("/admin/ai-ops", false);
    expect(screen.getByText("AI 생성이 꺼져 있습니다")).toBeVisible();
    expect(screen.getByRole("button", { name: "설정 다시 확인" })).toBeEnabled();
    expect(screen.queryByText("PROVIDER_RATE_LIMITED")).toBeNull();
  });
  it("renders the AI 작업 heading and delegates to PlatformAdminAiOps", () => {
    const { container } = renderRoute();
    expect(screen.getByRole("heading", { name: /AI 작업/, level: 1 })).toBeInTheDocument();
    expect(screen.getAllByRole("heading").length).toBeGreaterThan(0);
    expect(findUnnamedInteractiveElements(container)).toEqual([]);
  });

  it("selecting a failure code pushes the errorCode filter to the URL", async () => {
    renderRoute();
    await userEvent.click(screen.getByRole("button", { name: /PROVIDER_RATE_LIMITED/ }));
    expect(await screen.findByRole("button", { name: "오류 필터 해제" })).toBeInTheDocument();
  });

  it("renders the active filter banner when navigated with an errorCode", () => {
    renderRoute("/admin/ai-ops?errorCode=PROVIDER_RATE_LIMITED");
    const banner = screen.getByRole("status");
    expect(within(banner).getByText(/PROVIDER_RATE_LIMITED/)).toBeInTheDocument();
    expect(within(banner).getByRole("button", { name: "오류 필터 해제" })).toBeInTheDocument();
  });
});