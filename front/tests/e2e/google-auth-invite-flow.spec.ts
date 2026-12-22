import { expect, test, type Page } from "@playwright/test";
import {
  loginWithGoogleFixture,
  resetE2eState,
} from "./readmates-e2e-db";

test.describe.configure({ mode: "serial" });

const invitedEmail = "e2e.google.invited@example.com";
const appOrigin = `http://localhost:${process.env.PLAYWRIGHT_PORT ?? 3100}`;
const clubSlug = "reading-sai";
const clubName = "읽는사이";
const clubPath = `/clubs/${clubSlug}/app`;
const bookTitle = "초대받은 독자";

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

// The fixture replaces the OAuth round trip, so each person types an address once to land in the club.
async function enterClubAfterLogin(page: Page) {
  await page.goto("/app");
  await expect(page).toHaveURL(clubPath);
}

async function openMenu(page: Page, name: string) {
  await page.getByRole("navigation", { name: "앱 내비게이션" }).getByRole("link", { name, exact: true }).click();
}

function waitForClubApi(page: Page, method: string, path: string) {
  return page.waitForResponse((response) => {
    const url = new URL(response.url());
    return response.request().method() === method
      && url.pathname === `/api/bff/api${path}`
      && url.searchParams.get("clubSlug") === clubSlug;
  });
}

test.beforeEach(() => {
  cleanupGoogleInviteFlowState();
});

test.afterEach(() => {
  cleanupGoogleInviteFlowState();
});

test("host opens a session, invited reader joins and writes a question, host closes it", async ({ browser, context, page }) => {
  test.setTimeout(90_000);
  await context.grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: appOrigin,
  });
  await loginWithGoogleFixture(page, "host@example.com");
  await enterClubAfterLogin(page);

  await page.getByRole("link", { name: "호스트 화면" }).click();
  await expect(page).toHaveURL(`${clubPath}/host`);
  await page.getByRole("main").getByRole("link", { name: "새 모임 만들기" }).first().click();
  await expect(page.getByRole("heading", { name: "다음 회차 초안" })).toBeVisible();
  await page.getByLabel("모임 제목").fill("첫 모임");
  await page.getByLabel("책 제목").fill(bookTitle);
  await page.getByLabel("저자").fill("가을");
  await page.getByLabel("모임 날짜").fill(new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10));
  await page.getByRole("button", { name: "모임 정보 저장" }).click();
  await page.waitForURL(/\/sessions\/[^/]+\/edit/);
  const editorPath = new URL(page.url()).pathname;
  const sessionId = editorPath.split("/").at(-2) ?? "";
  expect(editorPath).toBe(`${clubPath}/host/sessions/${sessionId}/edit`);
  await expect(page.getByRole("heading", { name: bookTitle, exact: true })).toBeVisible();

  await openMenu(page, "모임 운영");
  await expect(page).toHaveURL(`${clubPath}/host`);
  await page.getByRole("main").getByText("다음 모임과 운영 흐름", { exact: true }).click();
  const opened = waitForClubApi(page, "POST", `/host/sessions/${sessionId}/open`);
  await page.getByRole("button", { name: `현재로 시작 · ${bookTitle}` }).click();
  expect((await opened).ok()).toBe(true);

  await openMenu(page, "멤버");
  await expect(page).toHaveURL(`${clubPath}/host/members`);
  await page.getByRole("link", { name: "초대장 관리" }).click();
  await expect(page).toHaveURL(`${clubPath}/host/invitations`);
  await expect(page.getByRole("heading", { name: clubName, exact: true })).toBeVisible();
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

  // The reader uses a separate signed-out browser, so the host keeps one login for the whole journey.
  const readerContext = await browser.newContext();
  try {
    const reader = await readerContext.newPage();
    await reader.goto("/app");
    await expect(reader).toHaveURL(/\/login/);

    await reader.goto("/login?returnTo=https%3A%2F%2Fexternal.example%2Fescape");
    await expect(reader.getByRole("link", { name: "Google로 로그인" })).toHaveAttribute(
      "href",
      "/oauth2/authorization/google",
    );

    await reader.goto(inviteUrl);
    await expect(reader.getByRole("heading", { name: `${clubName}에 초대합니다.` })).toBeVisible();
    await expect(reader.getByText("테스트멤버").first()).toBeVisible();
    await expect(reader.locator(".nr-invite-account")).toContainText("@");
    await expect(reader.getByText(invitedEmail, { exact: true })).toHaveCount(0);
    await expect(reader.getByText("함께 읽고 이야기를 나눠요. 초대받은 Google 계정으로 수락하면 정식 멤버로 참여해요.")).toBeVisible();
    await expect(reader.getByRole("link", { name: "Google로 초대 수락" })).toHaveAttribute(
      "href",
      expectedGoogleInviteHref(inviteUrl),
    );
    await expect(reader.getByLabel("비밀번호", { exact: true })).toHaveCount(0);
    await expect(reader.getByLabel("비밀번호 확인", { exact: true })).toHaveCount(0);
    await expect(reader.getByRole("button", { name: "초대 수락" })).toHaveCount(0);

    await loginWithGoogleFixture(reader, invitedEmail, { inviteToken: inviteTokenFromUrl(inviteUrl) });
    const joinedMeeting = waitForClubApi(reader, "GET", "/sessions/current");
    await enterClubAfterLogin(reader);
    expect((await (await joinedMeeting).json()).currentSession).toMatchObject({ sessionId, bookTitle });

    await openMenu(reader, "이번 모임");
    await expect(reader).toHaveURL(`${clubPath}/session/current`);
    await expect(reader.getByRole("heading", { name: bookTitle, exact: true })).toBeVisible();
    await reader.getByRole("button", { name: "참석 의사", exact: true }).click();
    await expect(reader.getByRole("button", { name: "참석", exact: true })).toBeEnabled();
    await expect(reader.getByText("둘러보기 멤버")).toHaveCount(0);

    const authMe = await reader.evaluate(async () => {
      const response = await fetch("/api/bff/api/auth/me", { cache: "no-store" });
      return response.json() as Promise<{ membershipStatus: string; approvalState: string }>;
    });
    expect(authMe.membershipStatus).toBe("ACTIVE");
    expect(authMe.approvalState).toBe("ACTIVE");

    const question = "이 책에서 처음 누군가에게 말을 건 장면은 어디였나요?";
    const attending = waitForClubApi(reader, "PATCH", "/sessions/current/rsvp");
    await reader.getByRole("button", { name: "참석", exact: true }).click();
    const rsvp = await attending;
    expect(rsvp.ok()).toBe(true);
    expect(rsvp.request().postDataJSON()).toMatchObject({ status: "GOING", sessionId });

    const desktop = reader.locator(".desktop-only");
    await desktop.getByRole("textbox", { name: "질문 1 내용" }).fill(question);
    const saving = waitForClubApi(reader, "PUT", "/sessions/current/questions");
    await desktop.getByRole("button", { name: "질문 저장" }).click();
    const saved = await saving;
    expect(saved.ok()).toBe(true);
    expect(saved.request().postDataJSON()).toMatchObject({ sessionId });
    await expect(desktop.getByText("질문 저장됨", { exact: true })).toBeVisible();

    await page.getByRole("link", { name: "멤버 화면으로" }).click();
    await expect(page).toHaveURL(clubPath);
    await expect(page.getByText(question).first()).toBeVisible();

    await page.getByRole("link", { name: "호스트 화면" }).click();
    await expect(page).toHaveURL(`${clubPath}/host`);
    const editMeeting = page.getByRole("main").getByRole("link", { name: "모임 편집", exact: true });
    await expect(editMeeting).toHaveAttribute("href", editorPath);
    await editMeeting.click();
    await expect(page.getByRole("heading", { name: bookTitle, exact: true })).toBeVisible();
    const closing = waitForClubApi(page, "POST", `/host/sessions/${sessionId}/close`);
    await page.getByRole("button", { name: "모임 마감", exact: true }).click();
    expect((await closing).ok()).toBe(true);
    await expect(page.getByText(/요약이 있는 기록을 반영한 뒤/)).toBeVisible();
    await expect(page.getByRole("button", { name: "모임 마감", exact: true })).toHaveCount(0);

    const closedMeeting = waitForClubApi(reader, "GET", "/sessions/current");
    await openMenu(reader, "홈");
    expect((await (await closedMeeting).json()).currentSession).toBeNull();
    await expect(reader).toHaveURL(clubPath);
    await expect(reader.getByRole("heading", { name: /다음 모임을 기다리고 있어요|다음에 읽을 책/ })).toBeVisible();
    await expect(reader.getByRole("link", { name: "질문 쓰기" })).toHaveCount(0);

    await openMenu(reader, "이번 모임");
    await expect(reader.getByRole("heading", { name: "아직 열린 모임이 없습니다" })).toBeVisible();
    await expect(reader.getByRole("link", { name: "질문 쓰기" })).toHaveCount(0);
  } finally {
    await readerContext.close();
  }

  await page.getByRole("button", { name: /계정 메뉴$/ }).click();
  await page.getByRole("button", { name: "로그아웃", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/app");
  await expect(page).toHaveURL(/\/login/);
});
