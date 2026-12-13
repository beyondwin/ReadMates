import { expect, test, type Page, type Route } from "@playwright/test";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import { routeEmptyAdminOperations } from "./admin-operations-e2e-fixtures";

const CLUB_ID = "club-1";
const SUBJECT_ID = "support-1";

function platformAdminAuth(): AuthMeResponse {
  return {
    authenticated: true,
    userId: "owner-1",
    membershipId: null,
    clubId: null,
    email: "owner@example.com",
    displayName: "Owner admin",
    accountName: "Owner admin",
    role: null,
    membershipStatus: null,
    approvalState: "INACTIVE",
    currentMembership: null,
    joinedClubs: [],
    platformAdmin: { userId: "owner-1", email: "owner@example.com", role: "OWNER" },
    recommendedAppEntryUrl: "/admin",
  };
}

async function json(route: Route, status: number, body: unknown): Promise<void> {
  await route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
}

async function routeSupport(page: Page): Promise<void> {
  await routeEmptyAdminOperations(page);
  await page.route("**/api/bff/api/auth/me**", async (route) => json(route, 200, platformAdminAuth()));
  await page.route("**/api/bff/api/admin/summary", async (route) => json(route, 200, {
    platformRole: "OWNER",
    activeClubCount: 1,
    domainActionRequiredCount: 0,
    domains: [],
    domainsRequiringAction: [],
  }));
  await page.route("**/api/bff/api/admin/clubs", async (route) => json(route, 200, {
    items: [{
      clubId: CLUB_ID,
      slug: "reading-sai",
      name: "읽는사이",
      tagline: "",
      about: "",
      status: "ACTIVE",
      publicVisibility: "PUBLIC",
      domainCount: 0,
      domainActionRequiredCount: 0,
      firstHostOnboardingState: "ASSIGNED",
    }],
  }));
  await page.route("**/api/bff/api/admin/support/search**", async (route) => json(route, 200, [{
    subjectId: SUBJECT_ID,
    displayName: "지원관리자",
    maskedEmail: "a***@example.com",
    kind: "PLATFORM_ADMIN",
    platformAdminRole: "SUPPORT",
    platformAdminStatus: "ACTIVE",
    clubMembershipSummary: [],
    grantEligible: true,
    grantBlockedReason: null,
  }]));
  let revoked = false;
  await page.route("**/api/bff/api/admin/support/grants**", async (route) => {
    if (route.request().method() === "DELETE") {
      await route.fallback();
      return;
    }
    if (route.request().method() === "POST") {
      await json(route, 200, {
        id: "grant-1",
        clubId: CLUB_ID,
        grantedByUserId: "owner-1",
        granteeUserId: SUBJECT_ID,
        scope: "HOST_SUPPORT_READ",
        reason: "ticket",
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
        revokedAt: null,
        createdAt: "2026-05-27T10:00:00Z",
      });
      return;
    }
    await json(route, 200, revoked ? [] : [{
      grantId: "grant-1",
      clubId: CLUB_ID,
      clubName: "읽는사이",
      granteeUserId: SUBJECT_ID,
      granteeDisplayName: "지원관리자",
      granteeMaskedEmail: "a***@example.com",
      scope: "HOST_SUPPORT_READ",
      reason: "ticket",
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
      createdAt: "2026-05-27T10:00:00Z",
      revokedAt: null,
      status: "ACTIVE",
      createdByRole: "OWNER",
    }]);
  });
  await page.route("**/api/bff/api/admin/support/grants/grant-1", async (route) => {
    revoked = true;
    await route.fulfill({ status: 204 });
  });
}

test("owner searches support subject then creates and revokes grant", async ({ page }) => {
  await routeSupport(page);

  await page.goto(`/admin/support?clubId=${CLUB_ID}`);

  await page.getByPlaceholder("이름 또는 이메일").fill("admin-support@example.com");
  await page.getByRole("button", { name: "검색" }).click();
  await expect(page.getByRole("button", { name: /지원관리자/ })).toBeVisible();
  await expect(page.getByText("admin-support@example.com")).toHaveCount(0);

  await page.getByRole("button", { name: /지원관리자/ }).click();
  await page.getByRole("textbox", { name: "사유" }).fill("ticket");
  await page.getByRole("button", { name: "발급" }).click();
  await expect(page.getByRole("button", { name: "권한 취소" })).toBeVisible();
  await page.getByRole("button", { name: "권한 취소" }).click();
  await page.getByRole("button", { name: "권한 취소 확정" }).click();
  await expect(page.getByText("지원 권한을 취소했습니다.")).toBeVisible();
  await expect(page.getByRole("button", { name: "권한 취소" })).toHaveCount(0);
});

async function expectNoSupportPrivateSentinels(page: Page): Promise<void> {
  await expect(page.getByText("member1@example.com")).toHaveCount(0);
  await expect(page.getByText("private.example.com")).toHaveCount(0);
  await expect(page.getByText("{\"")).toHaveCount(0);
}

test("owner captures support grant risk visual evidence on desktop and mobile", async ({ page }, testInfo) => {
  await routeSupport(page);

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/admin/support?clubId=${CLUB_ID}`);
  await page.getByPlaceholder("이름 또는 이메일").fill("admin-support@example.com");
  await page.getByRole("button", { name: "검색" }).click();
  await page.getByRole("button", { name: /지원관리자/ }).click();
  await expect(page.getByRole("heading", { name: "지원 접근 검토" })).toBeVisible();
  await page.getByRole("button", { name: "고객 문의 재현 지원" }).click();
  await expect(page.getByText("지원 접근 권한을 발급할 준비가 되었습니다.")).toBeVisible();
  await expectNoSupportPrivateSentinels(page);
  const desktopScreenshot = await page.screenshot({
    path: testInfo.outputPath("admin-support-desktop.png"),
    fullPage: true,
  });
  expect(desktopScreenshot.byteLength).toBeGreaterThan(10_000);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/admin/support?clubId=${CLUB_ID}`);
  await page.getByPlaceholder("이름 또는 이메일").fill("admin-support@example.com");
  await page.getByRole("button", { name: "검색" }).click();
  await page.getByRole("button", { name: /지원관리자/ }).click();
  await expect(page.getByRole("heading", { name: "지원 접근 검토" })).toBeVisible();
  await page.getByRole("button", { name: "고객 문의 재현 지원" }).click();
  await expect(page.getByText("지원 접근 권한을 발급할 준비가 되었습니다.")).toBeVisible();
  await expectNoSupportPrivateSentinels(page);
  const mobileScreenshot = await page.screenshot({
    path: testInfo.outputPath("admin-support-mobile.png"),
    fullPage: true,
  });
  expect(mobileScreenshot.byteLength).toBeGreaterThan(10_000);
});

test("changing the club clears the grant recipient, search and reason", async ({ page }) => {
  await routeSupport(page);
  await page.goto(`/admin/support?clubId=${CLUB_ID}`);
  await page.getByPlaceholder("이름 또는 이메일").fill("지원");
  await page.getByRole("button", {name: "검색"}).click();
  await page.getByRole("button", {name: /지원관리자/}).click();
  await page.getByRole("textbox", {name: "사유"}).fill("문의 확인");
  await page.getByRole("combobox", { name: "클럽" }).selectOption("");
  await expect(page.getByPlaceholder("이름 또는 이메일")).toHaveValue("");
  await expect(page.getByRole("button", {name: "발급"})).toHaveCount(0);
  await expect(page.getByRole("textbox", {name: "사유"})).toHaveCount(0);
});

test("expiry closes a pending revoke confirmation without sending a request", async ({page}) => {
  await page.clock.install();
  await routeSupport(page);
  const expiresAt = new Date(Date.now() + 120000).toISOString();
  let deletes = 0;
  await page.route("**/api/bff/api/admin/support/grants**", route => {
    if (route.request().method() === "DELETE") deletes++;
    return json(route, 200, [{
      grantId: "grant-1", clubId: CLUB_ID, clubName: "읽는사이", granteeDisplayName: "지원관리자",
      expiresAt, revokedAt: null, status: "ACTIVE", reason: "문의 확인",
    }]);
  });
  await page.goto(`/admin/support?clubId=${CLUB_ID}`);
  await page.getByRole("button", {name:"권한 취소"}).click();
  await expect(page.getByRole("button", {name:"권한 취소 확정"})).toBeVisible();
  await page.clock.fastForward(121000);
  await expect(page.getByText(/· 만료 ·/)).toBeVisible();
  await expect(page.getByRole("button", {name:"권한 취소 확정"})).toHaveCount(0);
  expect(deletes).toBe(0);
});
