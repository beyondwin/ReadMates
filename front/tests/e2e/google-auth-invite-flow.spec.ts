import { expect, test } from "@playwright/test";
import {
  loginWithGoogleFixture,
  resetE2eState,
} from "./readmates-e2e-db";

test.describe.configure({ mode: "serial" });

const invitedEmail = "e2e.google.invited@example.com";
const appOrigin = `http://localhost:${process.env.PLAYWRIGHT_PORT ?? 3100}`;

function cleanupGoogleInviteFlowState() {
  resetE2eState({
    cleanupGeneratedSessions: true,
    invitedEmails: [invitedEmail],
    googleLoginEmails: ["host@example.com"],
  });
}

function inviteTokenFromUrl(inviteUrl: string) {
  return new URL(inviteUrl, appOrigin).pathname.split("/").pop() ?? "";
}

function expectedGoogleInviteHref(inviteUrl: string) {
  const url = new URL(inviteUrl, appOrigin);
  const token = inviteTokenFromUrl(inviteUrl);
  return `/oauth2/authorization/google?inviteToken=${encodeURIComponent(token)}&returnTo=${encodeURIComponent(url.pathname)}`;
}

test.beforeEach(() => {
  cleanupGoogleInviteFlowState();
});

test.afterEach(() => {
  cleanupGoogleInviteFlowState();
});

test("host opens a session, invited reader joins and writes a question, host closes it", async ({ context, page }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: appOrigin,
  });
  await loginWithGoogleFixture(page, "host@example.com");

  await page.goto("/app/host/sessions/new");
  await expect(page.getByRole("heading", { name: "다음 회차 초안" })).toBeVisible();
  await page.getByLabel("모임 제목").fill("첫 모임");
  await page.getByLabel("책 제목").fill("초대받은 독자");
  await page.getByLabel("저자").fill("가을");
  await page.getByLabel("모임 날짜").fill(new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10));
  await page.getByRole("button", { name: "모임 정보 저장" }).click();
  await page.waitForURL(/sessions\/.+\/edit/);
  const editor = page.url();
  await page.goto("/app/host");
  await page.locator("main.rm-host-dashboard-desktop details.rm-host-flow > summary").click();
  await Promise.all([
    page.waitForResponse(r => r.url().endsWith("/open") && r.ok()),
    page.getByRole("button", {name: "현재로 시작 · 초대받은 독자"}).click(),
  ]);
  await page.goto("/app/host/invitations");
  const inviteForm = page.locator(".nr-invite-create");
  if (!(await inviteForm.evaluate(element => element.hasAttribute("open")))) {
    await inviteForm.getByText("새 초대장 만들기", { exact: true }).click();
  }
  await expect(page.getByLabel("수락하면 이번 모임에도 추가")).toBeChecked();
  await page.getByLabel("이름").fill("테스트멤버");
  await page.getByLabel("초대 이메일").fill(invitedEmail);
  await page.getByRole("button", { name: "초대 링크 만들기" }).click();

  const displayedInviteUrl = await page.getByLabel("생성된 초대 링크").inputValue();
  await page.getByRole("button", { name: "초대 링크 복사" }).click();
  await expect(page.getByRole("status")).toContainText("초대 링크를 복사했습니다.");
  const inviteUrl = await page.evaluate(() => navigator.clipboard.readText());
  expect(inviteUrl).toBe(displayedInviteUrl);

  await page.evaluate(async () => {
    const response = await fetch("/api/bff/api/auth/logout", { method: "POST" });
    if (!response.ok) {
      throw new Error(`Logout failed: ${response.status}`);
    }
  });
  await page.goto("/app");
  await expect(page).toHaveURL(/\/login/);

  await page.goto("/login?returnTo=https%3A%2F%2Fexternal.example%2Fescape");
  await expect(page.getByRole("link", { name: "Google로 로그인" })).toHaveAttribute(
    "href",
    "/oauth2/authorization/google",
  );

  await page.goto(inviteUrl);
  await expect(page.getByText("테스트멤버").first()).toBeVisible();
  await expect(page.locator(".nr-invite-account")).toContainText("@");
  await expect(page.getByText(invitedEmail, { exact: true })).toHaveCount(0);
  await expect(page.getByText("함께 읽고 이야기를 나눠요. 초대받은 Google 계정으로 수락하면 정식 멤버로 참여해요.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Google로 초대 수락" })).toHaveAttribute(
    "href",
    expectedGoogleInviteHref(inviteUrl),
  );
  await expect(page.getByLabel("비밀번호", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("비밀번호 확인", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "초대 수락" })).toHaveCount(0);

  await loginWithGoogleFixture(page, invitedEmail, { inviteToken: inviteTokenFromUrl(inviteUrl) });
  await page.goto("/app/session/current");
  await page.getByRole("button", { name: "참석 의사", exact: true }).click();
  await expect(page.getByRole("button", { name: "참석", exact: true })).toBeEnabled();
  await expect(page.getByText("둘러보기 멤버")).toHaveCount(0);

  const authMe = await page.evaluate(async () => {
    const response = await fetch("/api/bff/api/auth/me", { cache: "no-store" });
    return response.json() as Promise<{ membershipStatus: string; approvalState: string }>;
  });
  expect(authMe.membershipStatus).toBe("ACTIVE");
  expect(authMe.approvalState).toBe("ACTIVE");

  const question = "이 책에서 처음 누군가에게 말을 건 장면은 어디였나요?";
  await Promise.all([
    page.waitForResponse(r => r.url().includes("/sessions/current/rsvp") && r.ok()),
    page.getByRole("button", { name: "참석", exact: true }).click(),
  ]);
  const desktop = page.locator(".desktop-only");
  await desktop.getByRole("textbox", {name: "질문 1 내용"}).fill(question);
  const saved = page.waitForResponse(r => r.url().includes("/sessions/current/questions") && r.request().method() === "PUT");
  await desktop.getByRole("button", {name: "질문 저장"}).click();
  expect((await saved).ok()).toBe(true);
  await loginWithGoogleFixture(page, "host@example.com");
  await page.goto("/clubs/reading-sai/app");
  await expect(page.getByText(question).first()).toBeVisible();
  await page.goto(editor);
  await page.getByRole("button", { name: "모임 마감", exact: true }).click();
  await expect(page.getByText(/요약이 있는 기록을 반영한 뒤/)).toBeVisible();
  await loginWithGoogleFixture(page, invitedEmail);
  await page.goto("/clubs/reading-sai/app");
  await expect(page.getByRole("link", {name: "질문 쓰기"})).toHaveCount(0);
});
