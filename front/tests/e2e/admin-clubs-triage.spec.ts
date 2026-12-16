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
    platformAdmin: { userId: `platform-${role.toLowerCase()}-user`, email, role },
    recommendedAppEntryUrl: "/admin",
  };
}

async function json(route: Route, status: number, body: unknown): Promise<void> {
  await route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
}

async function routeAdminClubs(page: Page): Promise<void> {
  await routeEmptyAdminOperations(page);
  await page.route("**/api/bff/api/auth/me**", async (route) => {
    await json(route, 200, platformAdminAuth("OWNER"));
  });
  await page.route("**/api/bff/api/admin/summary", async (route) => {
    await json(route, 200, {
      platformRole: "OWNER",
      activeClubCount: 2,
      domainActionRequiredCount: 1,
      domains: [],
      domainsRequiringAction: [],
    });
  });
  await page.route("**/api/bff/api/admin/clubs", async (route) => {
    await json(route, 200, {
      items: [
        {
          clubId: "ok-club", slug: "healthy", name: "Healthy Club",
          tagline: "", about: "", status: "ACTIVE", publicVisibility: "PUBLIC",
          domainCount: 1, domainActionRequiredCount: 0,
          notificationFailureCount: 0, aiFailureCount: 0,
          firstHostOnboardingState: "ASSIGNED",
        },
        {
          clubId: "crit-club", slug: "broken", name: "Broken Club",
          tagline: "", about: "", status: "ACTIVE", publicVisibility: "PRIVATE",
          domainCount: 1, domainActionRequiredCount: 2,
          notificationFailureCount: 2, aiFailureCount: 0,
          firstHostOnboardingState: "ASSIGNED",
        },
      ],
    });
  });
  await page.route("**/api/bff/api/admin/support-access-grants?clubId=*", async (route) => {
    await json(route, 200, [{ id: "grant-1" }]);
  });
  await page.route("**/api/bff/api/admin/clubs/*/operations", async (route) => {
    await json(route, 200, {
      schema: "admin.club_operations_snapshot.v1",
      generatedAt: "2026-05-29T00:00:00Z",
      club: { clubId: "crit-club", slug: "broken", name: "Broken Club", status: "ACTIVE", publicVisibility: "PRIVATE" },
      readiness: { state: "READY", blockingReasons: [], nextAction: null },
      memberActivity: { activeCount: 0, dormantCount: 0, pendingViewerCount: 0, hostCount: 1 },
      sessionProgress: { upcomingCount: 0, currentOpenCount: 0, closedCount: 0, publishedRecordCount: 0, incompleteRecordCount: 0 },
      notificationHealth: { pending: 0, failed: 0, dead: 0, lastSuccessAt: null, failureClusters: [] },
      aiUsage: { activeJobs: 0, failedRecentJobs: 0, staleCandidates: 0, costEstimateUsd: "0.0000", state: "NO_ACTIVITY" },
      safeLinks: [],
    });
  });
}

test.describe("admin clubs triage", () => {
  test("orders at-risk clubs first, filters by severity, and drills into a club", async ({ page }) => {
    await routeAdminClubs(page);

    await page.goto("/admin/clubs");
    await expect(page.getByRole("heading", { name: "클럽 목록" })).toBeVisible();

    // Triage filter toolbar is present.
    await expect(page.getByRole("button", { name: "전체" })).toBeVisible();
    await expect(page.getByRole("button", { name: "긴급" })).toBeVisible();

    // Critical club sorts above the healthy one.
    const rows = page.locator(".admin-clubs__table tbody tr");
    await expect(rows.first()).toContainText("Broken Club");

    const search = page.getByRole("searchbox", { name: "클럽 이름 또는 주소 검색" });
    await search.fill("healthy");
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText("Healthy Club");
    await search.clear();

    // Recent notification failures surface as the leading triage reason.
    await expect(page.getByText("알림 실패 2건")).toBeVisible();

    // Filtering to 긴급 keeps only the critical club.
    await page.getByRole("button", { name: "긴급" }).click();
    await expect(page.getByText("Broken Club")).toBeVisible();
    await expect(page.getByText("Healthy Club")).toHaveCount(0);

    // Reset to 전체 and drill into the first club row.
    await page.getByRole("button", { name: "전체" }).click();
    const firstClubLink = page.locator(".admin-clubs__table tbody tr td a").first();
    await firstClubLink.click();
    await expect(page).toHaveURL(/\/admin\/clubs\/.+/);
    await page.getByRole("main").getByRole("link", {name: "클럽 목록"}).click();
    await search.fill("healthy");
    await page.getByRole("link", {name: "Healthy Club"}).click();
    await page.getByRole("main").getByRole("link", {name: "클럽 목록"}).click();
    await expect(search).toHaveValue("healthy");
    await expect(rows).toHaveCount(1);
  });
});

test("saving the introduction and publishing a club are separate confirmed changes", async ({ page }) => {
  await routeAdminClubs(page);
  const patches: unknown[] = [];
  const club = {
    clubId: "crit-club", slug: "broken", name: "Broken Club", about: "", tagline: "",
    status: "ACTIVE", publicVisibility: "PRIVATE", firstHostOnboardingState: "ASSIGNED",
    domainCount: 1, domainActionRequiredCount: 2, notificationFailureCount: 2, aiFailureCount: 0,
  };
  await page.route("**/api/bff/api/admin/clubs/crit-club", async route => {
    expect(route.request().method()).toBe("PATCH");
    const patch = route.request().postDataJSON();
    patches.push(patch);
    await json(route, 200, Object.assign(club, patch));
  });
  await page.goto("/admin/clubs/crit-club");
  await page.getByText("소개와 공개 설정").click();
  await page.getByLabel("한 줄 소개").fill("목요일 독서");
  await page.getByRole("textbox", { name: "클럽 소개", exact: true }).fill("격주로 만납니다.");
  await page.getByRole("button", {name: "소개 저장"}).click();
  await expect(page.getByText("클럽 소개를 저장했습니다.")).toBeVisible();
  await page.getByRole("button", {name: "공개로 변경"}).click();
  expect(patches).toEqual([{tagline: "목요일 독서", about: "격주로 만납니다."}]);
  await page.getByRole("button", {name: "클럽 공개 확정"}).click();
  await expect(page.getByText("클럽을 공개했습니다.")).toBeVisible();
  expect(patches[1]).toEqual({publicVisibility: "PUBLIC"});
});

test("domain registration requires review and never replaces the primary address", async ({page}) => {
  await routeAdminClubs(page);
  const requests: unknown[] = [];
  await page.route("**/api/bff/api/admin/clubs/crit-club/domains", async route => {
    const body = route.request().postDataJSON();
    requests.push(body);
    await json(route, 200, { ...body, id: "domain-1", clubId: "crit-club", status: "REQUESTED", desiredState: "ENABLED" });
  });
  await page.goto("/admin/clubs/crit-club");
  await page.getByText("도메인 추가").click();
  await page.getByLabel("도메인 이름").fill("reading..example.org");
  await page.getByRole("button", { name: "주소 검토" }).click();
  await expect(page.getByText(/도메인 이름만 입력/)).toBeVisible();
  await page.getByLabel("도메인 이름").fill("Reading.Example.org.");
  await page.getByRole("button", { name: "주소 검토" }).click();
  await expect(page.getByText(/기존 대표 주소는 유지/)).toBeVisible();
  expect(requests).toHaveLength(0);
  await page.getByRole("button", { name: "연결 요청" }).click();
  await expect(page.getByText("reading.example.org 연결을 요청했습니다.")).toBeVisible();
  expect(requests).toEqual([{hostname: "reading.example.org", kind: "CUSTOM_DOMAIN", isPrimary: false}]);
});

test("support sees club activity without creation, publication or domain controls", async ({page}) => {
  await routeAdminClubs(page);
  await page.route("**/api/bff/api/auth/me**", route => json(route, 200, platformAdminAuth("SUPPORT")));
  await page.route("**/api/bff/api/admin/summary", route => json(route, 200, {
    platformRole: "SUPPORT", activeClubCount: 2, domainActionRequiredCount: 0, domains: [], domainsRequiringAction: [],
  }));
  await page.goto("/admin/clubs/crit-club?onboarding=1");
  await expect(page.getByRole("heading", {name: "Broken Club 운영 현황"})).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("소개와 공개 설정")).toHaveCount(0);
  await expect(page.getByText("도메인 추가")).toHaveCount(0);
  await expect(page.getByRole("link", {name: "새 클럽"})).toHaveCount(0);
});
