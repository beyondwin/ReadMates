import { expect, test } from "@playwright/test";
import {
  cleanupGeneratedSessions,
  cleanupViewerGoogleUserFixtures,
  createOpenSessionFixture,
  loginWithGoogleFixture,
  resetSeedGoogleLogins,
} from "./readmates-e2e-db";

const seededFeedbackSessionId = "00000000-0000-0000-0000-000000000301";
const viewerEmails: string[] = [];

test.describe.configure({ mode: "serial" });

test.beforeEach(() => {
  viewerEmails.length = 0;
  cleanupGeneratedSessions();
  createOpenSessionFixture();
  resetSeedGoogleLogins(["host@example.com"]);
});

test.afterEach(() => {
  if (viewerEmails.length > 0) {
    cleanupViewerGoogleUserFixtures(viewerEmails);
  }
  cleanupGeneratedSessions();
  resetSeedGoogleLogins(["host@example.com"]);
});

test("bare login member action issues a reading-sai join intent before OAuth", async ({ page }) => {
  let issuedIntentRequests = 0;
  let issuedIntentBody: unknown;
  let oauthStartUrl = "";
  await page.route("**/api/bff/api/auth/oauth/join-intent", async (route) => {
    issuedIntentRequests += 1;
    issuedIntentBody = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        intent: "bare-login-intent-00000000000000000000",
        expiresAt: "2026-08-03T12:00:00Z",
      }),
    });
  });
  await page.route("**/oauth2/authorization/google**", async (route) => {
    oauthStartUrl = route.request().url();
    await route.fulfill({ status: 204 });
  });

  await page.goto("/login");
  await page.getByRole("link", { name: "Google로 로그인" }).click();

  await expect.poll(() => issuedIntentRequests).toBe(1);
  expect(issuedIntentBody).toEqual({
    clubSlug: "reading-sai",
    returnTo: "/clubs/reading-sai/app",
  });
  await expect.poll(() => oauthStartUrl).toContain("/oauth2/authorization/google");
  const oauthStart = new URL(oauthStartUrl);
  expect(oauthStart.searchParams.get("returnTo")).toBe("/clubs/reading-sai/app");
  expect(oauthStart.searchParams.get("joinClub")).toBe("reading-sai");
  expect(oauthStart.searchParams.get("joinIntent")).toBe("bare-login-intent-00000000000000000000");
});

test("public to Google fixture login to host smoke flow", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "같은 책, 다른 질문.", level: 1 })).toBeVisible();

  await page.goto("/login");
  await expect(page.getByRole("link", { name: "게스트로 둘러보기" })).toHaveAttribute(
    "href",
    "/clubs/reading-sai/app",
  );
  await expect(page.getByRole("link", { name: "Google로 로그인" })).toHaveAttribute(
    "href",
    "/login?returnTo=%2Fclubs%2Freading-sai%2Fapp",
  );
  await expect(page.getByLabel("비밀번호", { exact: true })).toHaveCount(0);

  await loginWithGoogleFixture(page, "host@example.com");

  await page.goto("/app/host");
  await expect(
    page.locator("main.rm-host-dashboard-desktop").getByRole("heading", { name: "모임 운영" }),
  ).toBeVisible();

  await page.goto(`/app/feedback/${seededFeedbackSessionId}/print`);
  await expect(page.getByRole("heading", { name: /독서모임 1차 피드백/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "인쇄" })).toHaveCount(0);
});

test("host activates viewer into full member", async ({ page }) => {
  const viewerEmail = `viewer.activate.${Date.now()}@example.com`;
  viewerEmails.push(viewerEmail);

  await loginWithGoogleFixture(page, viewerEmail);
  await page.goto("/");
  await page.evaluate(async () => {
    const response = await fetch("/api/bff/api/auth/logout", { method: "POST" });
    if (!response.ok) {
      throw new Error(`Logout failed: ${response.status}`);
    }
  });

  await loginWithGoogleFixture(page, "host@example.com");
  await page.goto("/app/host/members");
  await page.getByRole("tab", { name: "둘러보기 멤버" }).click();

  const viewerRow = page.getByRole("article").filter({ hasText: viewerEmail });
  await expect(viewerRow).toContainText("둘러보기 멤버");

  const activateResponse = page.waitForResponse(
    (response) => response.url().includes("/api/bff/api/host/members/") && response.url().includes("/activate") && response.status() === 200,
  );
  await viewerRow.getByRole("button", { name: "정식 멤버로 전환" }).click();
  const confirm = page.getByRole("dialog", { name: "정식 멤버로 승인할까요?" });
  await confirm.getByRole("button", { name: "돌아가기" }).click();
  await expect(viewerRow.getByRole("button", { name: "정식 멤버로 전환" })).toBeFocused();
  await viewerRow.getByRole("button", { name: "정식 멤버로 전환" }).click();
  await confirm.getByRole("button", { name: "변경 확인" }).click();
  await activateResponse;

  await expect(page.getByRole("status")).toContainText("정식 멤버로 전환했습니다.");
  await page.getByRole("tab", { name: "활성 멤버" }).click();
  await expect(page.getByRole("article").filter({ hasText: viewerEmail })).toContainText("정식 멤버");

  await page.evaluate(async () => {
    const response = await fetch("/api/bff/api/auth/logout", { method: "POST" });
    if (!response.ok) {
      throw new Error(`Logout failed: ${response.status}`);
    }
  });

  await loginWithGoogleFixture(page, viewerEmail);
  await page.goto("/app/session/current");
  await expect(page.getByRole("heading", { name: "E2E 현재 세션 책" })).toBeVisible();
  await expect(page.getByRole("button", { name: "참석" })).toBeEnabled();
  await expect(page.getByText("둘러보기 멤버")).toHaveCount(0);

  const memberState = await page.evaluate(async () => {
    const [authResponse, currentSessionResponse] = await Promise.all([
      fetch("/api/bff/api/auth/me", { cache: "no-store" }),
      fetch("/api/bff/api/sessions/current", { cache: "no-store" }),
    ]);

    return {
      authStatus: authResponse.status,
      auth: await authResponse.json(),
      currentSessionStatus: currentSessionResponse.status,
      currentSession: await currentSessionResponse.json(),
    };
  });
  expect(memberState.authStatus).toBe(200);
  expect(memberState.auth.membershipStatus).toBe("ACTIVE");
  expect(memberState.auth.approvalState).toBe("ACTIVE");
  expect(memberState.currentSessionStatus).toBe(200);
  expect(memberState.currentSession.currentSession?.bookTitle).toBe("E2E 현재 세션 책");
  expect(
    memberState.currentSession.currentSession?.attendees.some(
      (attendee: { membershipId: string }) => attendee.membershipId === memberState.auth.membershipId,
    ),
  ).toBe(true);

  await page.getByRole("button", { name: "참석 의사", exact: true }).click();
  const rsvpResponse = page.waitForResponse(
    (response) => response.url().includes("/api/bff/api/sessions/current/rsvp") && response.status() === 200,
  );
  await page.getByRole("button", { name: "참석", exact: true }).click();
  await rsvpResponse;
});
