import { expect, test, type Page } from "@playwright/test";
import { loginWithGoogleFixture, resetE2eState } from "./readmates-e2e-db";

test.describe.configure({ mode: "serial" });

const invitedEmail = "e2e.invited@example.com";
const appOrigin = `http://localhost:${process.env.PLAYWRIGHT_PORT ?? 3100}`;

function resetSessionFlowState() {
  resetE2eState({
    cleanupGeneratedSessions: true,
    invitedEmails: [invitedEmail],
    googleLoginEmails: ["host@example.com", "member1@example.com", "member5@example.com"],
  });
}

function expectedGoogleInviteHref(inviteUrl: string) {
  const url = new URL(inviteUrl, appOrigin);
  const token = url.pathname.split("/").pop() ?? "";
  return `/oauth2/authorization/google?inviteToken=${encodeURIComponent(token)}&returnTo=${encodeURIComponent(url.pathname)}`;
}

async function loginAsDevAccount(page: Page, accountName: RegExp) {
  await page.goto("/login");
  await page.getByText("개발 계정으로 로그인").click();
  await page.getByRole("button", { name: accountName }).click();
  await expect(page).toHaveURL(/\/app\/?$/);
}

async function startUpcomingSession(page: Page, bookTitle: string) {
  await page.goto("/app/host");
  await page.locator("main.rm-host-dashboard-desktop details.rm-host-flow > summary").click();
  const openResponse = page.waitForResponse(
    (response) => response.url().includes("/api/bff/api/host/sessions/") && response.url().includes("/open") && response.status() === 200,
  );
  await page.getByRole("button", { name: new RegExp(`현재로 시작 · ${bookTitle}`) }).click();
  await openResponse;
  await page.goto("/app/session/current");
}

test.beforeEach(() => {
  resetSessionFlowState();
});

test.afterEach(() => {
  resetSessionFlowState();
});

test("host creates member-visible upcoming session then starts it", async ({ page }) => {
  await loginAsDevAccount(page, /호스트/);
  await page.goto("/app/host");

  await page.getByRole("link", { name: "새 모임 만들기" }).first().click();
  await expect(page.getByRole("heading", { name: "다음 회차 초안" })).toBeVisible();
  await page.getByLabel("모임 제목").fill("7회차 · E2E 예정 책");
  await page.getByLabel("책 제목").fill("E2E 예정 책");
  await page.getByLabel("저자").fill("E2E 저자");
  await page.getByLabel("모임 날짜").fill("2026-05-20");
  await page.getByRole("button", { name: "모임 정보 저장" }).click();

  await expect(page).toHaveURL(/\/app\/host\/sessions\/.+\/edit/);
  await page.goto("/app/host");
  await page.locator("main.rm-host-dashboard-desktop details.rm-host-flow > summary").click();
  const visibilityResponse = page.waitForResponse(
    (response) => response.url().includes("/api/bff/api/host/sessions/") && response.url().includes("/access-scope") && response.status() === 200,
  );
  await page.getByRole("button", { name: /E2E 예정 책 게스트 접근을 게스트 공개로 변경/ }).click();
  await visibilityResponse;
  await expect(page.getByRole("dialog", { name: "알림 보내기" })).toBeVisible();
  await page.getByRole("button", { name: "이번에는 보내지 않기" }).click();

  await loginAsDevAccount(page, /안도윤/);
  await page.goto("/app");
  await expect(page.locator(".nr-between").getByText("E2E 예정 책")).toBeVisible();

  await loginAsDevAccount(page, /호스트/);
  await page.goto("/app/host");
  await page.locator("main.rm-host-dashboard-desktop details.rm-host-flow > summary").click();
  const openResponse = page.waitForResponse(
    (response) => response.url().includes("/api/bff/api/host/sessions/") && response.url().includes("/open") && response.status() === 200,
  );
  await page.getByRole("button", { name: /현재로 시작 · E2E 예정 책/ }).click();
  await openResponse;

  await page.goto("/app/session/current");
  await expect(
    page.locator(".rm-current-session-desktop").getByRole("heading", { level: 1, name: "E2E 예정 책" }),
  ).toBeVisible();

  await loginAsDevAccount(page, /안도윤/);
  await page.goto("/app");
  await expect(page.locator(".nr-table").getByRole("button",{name:"참석 응답"})).toBeVisible();
  await page.goto("/app/session/current");
  const currentSessionDesktop = page.locator(".rm-current-session-desktop");
  await expect(currentSessionDesktop.getByRole("heading", { name: /읽는 중/ })).toBeVisible();
  await expect(currentSessionDesktop.getByRole("textbox", { name: "질문 1 내용" })).toHaveCount(0);
  await currentSessionDesktop.locator(".nr-prep-tools > summary").click();
  await expect(currentSessionDesktop.getByText("모임 준비", { exact: true })).toBeVisible();
  await expect(currentSessionDesktop.getByText("참석 여부를 알려 주세요.")).toBeVisible();
});

test("host creates session seven and member sees current session", async ({ page }) => {
  await loginWithGoogleFixture(page, "host@example.com");

  await page.goto("/app/host/sessions/new");
  await expect(page.getByRole("heading", { name: "다음 회차 초안" })).toBeVisible();
  await page.getByLabel("모임 제목").fill("7회차 모임 · 테스트 책");
  await page.getByLabel("책 제목").fill("테스트 책");
  await page.getByLabel("저자").fill("테스트 저자");
  await page.getByLabel("모임 날짜").fill("2026-05-20");
  await page.getByRole("button", { name: "모임 정보 저장" }).click();

  await expect(page).toHaveURL(/\/app\/host\/sessions\/.+\/edit/);
  await startUpcomingSession(page, "테스트 책");
  await expect(page.getByRole("heading", { level: 1, name: "테스트 책" })).toBeVisible();
  await expect(page.getByRole("link", { name: "호스트 화면" })).toHaveAttribute("href", "/app/host");

  await page.getByRole("link", { name: "호스트 화면" }).click();
  await expect(page).toHaveURL(/\/app\/host$/);
  await page.getByRole("link", { name: "멤버 화면으로" }).first().click();
  await expect(page).toHaveURL(/\/app$/);

  await loginWithGoogleFixture(page, "member5@example.com");
  await page.goto("/app/session/current");
  await expect(page.getByRole("heading", { level: 1, name: "테스트 책" })).toBeVisible();
  await page.getByRole("button", { name: "참석 의사", exact: true }).click();
  const rsvpResponse = page.waitForResponse(
    (response) => response.url().includes("/api/bff/api/sessions/current/rsvp") && response.status() === 200,
  );
  await page.getByRole("button", { name: "참석", exact: true }).click();
  await rsvpResponse;
});

test("host invites a new member and invite page uses Google acceptance", async ({ page }) => {
  await loginWithGoogleFixture(page, "host@example.com");

  await page.goto("/app/host/sessions/new");
  await expect(page.getByRole("heading", { name: "다음 회차 초안" })).toBeVisible();
  await page.getByLabel("모임 제목").fill("7회차 모임 · 초대 테스트 책");
  await page.getByLabel("책 제목").fill("초대 테스트 책");
  await page.getByLabel("저자").fill("초대 테스트 저자");
  await page.getByLabel("모임 날짜").fill("2026-05-20");
  await page.getByRole("button", { name: "모임 정보 저장" }).click();
  await expect(page).toHaveURL(/\/app\/host\/sessions\/.+\/edit/);
  await startUpcomingSession(page, "초대 테스트 책");

  await page.goto("/app/host/invitations");
  const inviteForm = page.locator(".nr-invite-create");
  if (!(await inviteForm.evaluate(element => element.hasAttribute("open")))) {
    await inviteForm.getByText("새 초대장 만들기", { exact: true }).click();
  }
  await page.getByLabel("이름").fill("초대테스트");
  await page.getByLabel("초대 이메일").fill(invitedEmail);
  await page.getByRole("button", { name: "초대 링크 만들기" }).click();
  const inviteUrl = await page.getByLabel("생성된 초대 링크").inputValue();
  // The list must show the new invitation without a page reload.
  await expect(page.getByText(`${invitedEmail} · 만료`)).toBeVisible();

  await page.evaluate(async () => {
    const response = await fetch("/api/bff/api/auth/logout", { method: "POST" });
    if (!response.ok) {
      throw new Error(`Logout failed: ${response.status}`);
    }
  });

  await page.goto(inviteUrl);
  await expect(page.getByText("초대테스트")).toBeVisible();
  await expect(page.locator(".nr-invite-account")).toContainText("@");
  await expect(page.getByText(invitedEmail, { exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Google로 초대 수락" })).toHaveAttribute(
    "href",
    expectedGoogleInviteHref(inviteUrl),
  );
  await expect(page.getByLabel("비밀번호", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("비밀번호 확인", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "초대 수락" })).toHaveCount(0);

  await loginWithGoogleFixture(page, "host@example.com");
  await page.goto("/app/host/invitations");
  await expect(page.getByText("초대테스트")).toBeVisible();
  await expect(page.getByText(invitedEmail)).toBeVisible();
  await expect(page.getByText(`${invitedEmail} · 만료`)).toBeVisible();
});
