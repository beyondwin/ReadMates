import { expect, test, type Page, type Route } from "@playwright/test";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import type { PlatformAdminRole } from "@/features/platform-admin/api/platform-admin-contracts";
import { routeEmptyAdminOperations } from "./admin-operations-e2e-fixtures";

function platformAdminAuth(role: PlatformAdminRole): AuthMeResponse {
  const email = `${role.toLowerCase()}@example.com`;
  return {
    authenticated: true,
    userId: `platform-${role.toLowerCase()}-user`,
    membershipId: null,
    clubId: null,
    email,
    displayName: `${role} admin`,
    accountName: `${role} admin`,
    role: null,
    membershipStatus: null,
    approvalState: "INACTIVE",
    currentMembership: null,
    joinedClubs: [],
    platformAdmin: {
      userId: `platform-${role.toLowerCase()}-user`,
      email,
      role,
    },
    recommendedAppEntryUrl: "/admin",
  };
}

async function json(route: Route, status: number, body: unknown): Promise<void> {
  await route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
}

async function routePlatformAdminShell(page: Page, role: PlatformAdminRole): Promise<void> {
  await routeEmptyAdminOperations(page);
  await page.route("**/api/bff/api/auth/me**", async (route) => {
    await json(route, 200, platformAdminAuth(role));
  });

  await page.route("**/api/bff/api/admin/summary", async (route) => {
    await json(route, 200, {
      platformRole: role,
      activeClubCount: 1,
      domainActionRequiredCount: 0,
      domains: [],
      domainsRequiringAction: [],
    });
  });

  await page.route("**/api/bff/api/admin/clubs", async (route) => {
    await json(route, 200, { items: [] });
  });

  await page.route("**/api/bff/api/admin/ai-generation/capabilities", (route) => route.fulfill({ json: { enabled: true } }));
  await page.route("**/api/bff/api/admin/ai-generation/summary**", async (route) => {
    const requestedWindow = new URL(route.request().url()).searchParams.get("window");
    const costTrend =
      requestedWindow === "7d"
        ? {
            window: "7d",
            currentCostUsd: "0.0000",
            priorCostUsd: "0.0000",
            currentJobCount: 0,
            priorJobCount: 0,
            deltaDirection: "NONE",
            availability: "NOT_ENOUGH_DATA",
          }
        : {
            window: "30d",
            currentCostUsd: "2.0000",
            priorCostUsd: "1.0000",
            currentJobCount: 5,
            priorJobCount: 4,
            deltaDirection: "UP",
            availability: "AVAILABLE",
          };
    await json(route, 200, {
      activeJobCount: 1,
      failedLast24h: 0,
      monthToDateCostEstimateUsd: "0.1200",
      failureCodes: [],
      providerCosts: [{ provider: "OPENAI", model: "gpt-model", costEstimateUsd: "0.1200" }],
      staleCandidateCount: 1,
      costTrend,
    });
  });

  await page.route("**/api/bff/api/admin/ai-generation/jobs", async (route) => {
    await json(route, 200, {
      items: [
        {
          jobId: "job-1",
          club: { clubId: "club-1", slug: "reading-sai", name: "읽는사이" },
          session: { sessionId: "session-1", number: 7, bookTitle: "Book" },
          status: "RUNNING",
          stage: "GENERATING_SUMMARY",
          provider: "OPENAI",
          model: "gpt-model",
          errorCode: null,
          safeErrorMessage: null,
          costEstimateUsd: "0.1200",
          createdAt: "2026-05-18T00:00:00Z",
          lastUpdatedAt: "2026-05-18T00:01:00Z",
          expiresAt: "2026-05-18T06:00:00Z",
          staleCandidate: true,
          availableActions: ["FORCE_CANCEL"],
        },
        {
          jobId: "job-2",
          club: { clubId: "club-1", slug: "reading-sai", name: "읽는사이" },
          session: { sessionId: "session-2", number: 8, bookTitle: "Stuck Volume" },
          status: "COMMIT_RETRY",
          stage: "READY",
          provider: "OPENAI",
          model: "gpt-model",
          errorCode: null,
          safeErrorMessage: null,
          costEstimateUsd: "0.1500",
          createdAt: "2026-05-18T00:00:00Z",
          lastUpdatedAt: "2026-05-18T00:02:00Z",
          expiresAt: "2026-05-18T06:00:00Z",
          staleCandidate: true,
          revision: 2,
          cleanupPending: true,
          availableActions: ["RETRY_COMMIT"],
        },
      ],
      nextCursor: null,
    });
  });
}

test("platform support can read AI 작업 but cannot force cancel", async ({ page }) => {
  await routePlatformAdminShell(page, "SUPPORT");

  await page.goto("/admin/ai-ops");

  await expect(page.getByRole("heading", { name: "생성과 비용" })).toBeVisible();
  await expect(page.getByText("Book")).toBeVisible();
  await expect(page.getByRole("button", { name: "강제 취소" })).toHaveCount(0);
});

test("platform owner sees AI 작업 action affordance when job is actionable", async ({ page }) => {
  await routePlatformAdminShell(page, "OWNER");

  await page.goto("/admin/ai-ops");

  await expect(page.getByRole("heading", { name: "생성과 비용" })).toBeVisible();
  await expect(page.getByRole("button", { name: "강제 취소" })).toBeVisible();
});

test("platform owner sees retry-commit affordance on a committing job", async ({ page }) => {
  await routePlatformAdminShell(page, "OWNER");

  await page.goto("/admin/ai-ops");

  await expect(page.getByText("Stuck Volume")).toBeVisible();
  await expect(page.getByText("버전 2 · 정리 대기")).toBeVisible();
  await expect(page.getByRole("button", { name: "저장 재시도" })).toBeVisible();
});

test("platform support cannot retry-commit", async ({ page }) => {
  await routePlatformAdminShell(page, "SUPPORT");

  await page.goto("/admin/ai-ops");

  await expect(page.getByText("Stuck Volume")).toBeVisible();
  await expect(page.getByRole("button", { name: "저장 재시도" })).toHaveCount(0);
});

test("cost window toggle updates the rendered trend", async ({ page }) => {
  await routePlatformAdminShell(page, "SUPPORT");

  await page.goto("/admin/ai-ops");

  const windowGroup = page.getByRole("group", { name: "비용 조회 기간" });
  await expect(windowGroup).toBeVisible();

  const trend = page.getByLabel("비용 추이");
  await expect(trend.getByText("$2.0000")).toBeVisible();
  await expect(trend.getByLabel("비용 증감")).toHaveText("▲");

  await windowGroup.getByRole("button", { name: "7일" }).click();

  await expect(page).toHaveURL(/window=7d/);
  await expect(trend.getByText("데이터 부족")).toBeVisible();
});

test("operator reviews the selected job, can back out and gets a clear failure on conflict", async ({ page }) => {
  await routePlatformAdminShell(page, "OPERATOR");
  let requests = 0;
  await page.route("**/api/bff/api/admin/ai-generation/jobs/job-1/force-cancel", async route => {
    requests++;
    await json(route, 409, {});
  });
  await page.goto("/admin/ai-ops");
  const cancel = page.getByRole("button", {name: "강제 취소"});
  await cancel.click();
  await page.getByRole("button", {name: "돌아가기"}).click();
  expect(requests).toBe(0);
  await cancel.click();
  await page.getByRole("button", {name: "작업 취소 확정"}).click();
  await expect(page.getByText(/요청 결과를 확인하지 못했습니다/)).toBeVisible();
  expect(requests).toBe(1);
});

test("disabled AI and failed settings checks skip jobs and cost requests, including loader prefetch", async ({ page }) => {
  await routePlatformAdminShell(page, "OWNER");
  const requests: string[] = [];
  await page.route("**/api/bff/api/admin/ai-generation/**", async (route) => {
    const resource = new URL(route.request().url()).pathname.split("/").pop()!;
    requests.push(resource);
    await json(route, requests.length === 1 ? 503 : 200, { enabled: false });
  });
  await page.goto("/admin/ai-ops");
  await expect(page.getByRole("heading", { name: "AI 설정을 확인할 수 없습니다" })).toBeVisible();
  await page.getByRole("button", { name: "설정 다시 확인" }).click();
  await expect(page.getByRole("heading", { name: "AI 생성이 꺼져 있습니다" })).toBeVisible();
  expect(requests).toEqual(["capabilities", "capabilities"]);
});

test("a changed AI job must be reviewed again before a destructive action", async ({ page }) => {
  await routePlatformAdminShell(page, "OWNER");
  await page.goto("/admin/ai-ops");
  await page.getByRole("button", {name: "강제 취소"}).click();
  let posts = 0;
  await page.route("**/api/bff/api/admin/ai-generation/jobs/job-1/force-cancel", route => {
    posts++;
    return json(route, 409, {});
  });
  await page.route("**/api/bff/api/admin/ai-generation/jobs", route => json(route, 200, {items: [], nextCursor: null}));
  await page.getByRole("button", {name: "작업 취소 확정"}).click();
  await expect(page.getByText(/작업 상태가 달라졌습니다/)).toBeVisible();
  expect(posts).toBe(0);
});

test("admin recovery distinguishes saving an AI draft from sharing it", async ({page}) => {
  await routePlatformAdminShell(page, "OPERATOR");
  await page.route("**/api/bff/api/admin/ai-generation/jobs/job-2/retry-commit", route =>
    json(route, 200, { jobId: "job-2", previousStatus: "COMMIT_RETRY", nextStatus: "COMMITTED" }));
  await page.goto("/admin/ai-ops");
  await page.getByRole("button", {name: "저장 재시도"}).click();
  await page.getByRole("button", {name: "저장 재시도 확정"}).click();
  await expect(page.getByText(/작업 초안으로 저장했습니다. 멤버에게 공유하려면/)).toBeVisible();
});
