import { routeAudit } from "./admin-ledger-fixtures";
import { expect, test, type Page, type Route } from "@playwright/test";
import type { PlatformAdminRole } from "@/features/platform-admin/api/platform-admin-contracts";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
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
}

test("owner reviews admin audit ledger without raw private fields", async ({ page }) => {
  await routePlatformAdminShell(page, "OWNER");
  await routeAudit(page);

  await page.goto("/admin/audit");

  await expect(page.getByRole("heading", { name: "감사 기록" })).toBeVisible();
  await expect(page.getByLabel("감사 이벤트 목록").getByText("알림 재처리가 확정되었습니다.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "알림 재처리가 확정되었습니다." })).toBeVisible();
  await expect(page.getByLabel("감사 이벤트 목록").getByText("지원 권한 발급")).toBeVisible();
  await expect(page.getByText("member1@example.com")).toHaveCount(0);
  await expect(page.getByText("{\"")).toHaveCount(0);
});

async function expectNoAuditPrivateSentinels(page: Page): Promise<void> {
  await expect(page.getByText("member1@example.com")).toHaveCount(0);
  await expect(page.getByText("private.example.com")).toHaveCount(0);
  await expect(page.getByText("{\"")).toHaveCount(0);
}

test("owner captures audit operation summary visual evidence on desktop and mobile", async ({ page }, testInfo) => {
  await routePlatformAdminShell(page, "OWNER");
  await routeAudit(page);

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/admin/audit");
  await expect(page.getByRole("heading", { name: "감사 기록" })).toBeVisible();
  await expect(page.getByText("운영 판단")).toBeVisible();
  await expectNoAuditPrivateSentinels(page);
  const desktopScreenshot = await page.screenshot({
    path: testInfo.outputPath("admin-audit-desktop.png"),
    fullPage: true,
  });
  expect(desktopScreenshot.byteLength).toBeGreaterThan(10_000);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/audit");
  await expect(page.getByRole("heading", { name: "감사 기록" })).toBeVisible();
  await page.getByRole("button", { name: /지원 권한 발급.*실패/ }).click();
  await expect(page.getByText("확인 필요")).toBeVisible();
  await expect(page.getByRole("heading", { name: "지원 권한 발급" })).toBeVisible();
  await expect(page.getByText(/support grant/)).toHaveCount(0);
  await expectNoAuditPrivateSentinels(page);
  const mobileScreenshot = await page.screenshot({
    path: testInfo.outputPath("admin-audit-mobile.png"),
    fullPage: true,
  });
  expect(mobileScreenshot.byteLength).toBeGreaterThan(10_000);
});
