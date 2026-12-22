import { expect, test, type Page } from "@playwright/test";
import {
  cleanupGeneratedSessions,
  createOpenSessionFixture,
  resetSeedGoogleLogins,
  runMysql,
  setMembershipStatus,
} from "./readmates-e2e-db";

const clubSlug = "reading-sai";
const home = `/clubs/${clubSlug}/app`;
const authPath = "/api/bff/api/auth/me";
const first = { email: "member1@example.com", label: "안도윤" };
const second = { email: "member2@example.com", label: "최유진" };
const emails = [first.email, second.email];
const draft = "복귀해도 남아야 하는 저장 전 문장";

test.beforeEach(() => {
  cleanupGeneratedSessions();
  resetSeedGoogleLogins(emails);
  emails.forEach((email) => setMembershipStatus(email, "ACTIVE"));
  const sessionId = createOpenSessionFixture({ bookTitle: "화면 복귀 확인용 책" });
  runMysql(`
    insert into session_participants (id,club_id,session_id,membership_id,rsvp_status,attendance_status,participation_status)
    select uuid(),s.club_id,s.id,m.id,'GOING','UNKNOWN','ACTIVE'
    from sessions s join memberships m on m.club_id=s.club_id join users u on u.id=m.user_id
    where s.id='${sessionId}' and u.email in ('${emails.join("','")}');
  `);
});

test.afterEach(() => {
  cleanupGeneratedSessions();
  resetSeedGoogleLogins(emails);
});

// Both accounts use the dev login so they replace each other in the same servlet session.
async function devLogin(tab: Page, account: typeof first) {
  await tab.goto("/login");
  await tab.getByText("개발 계정으로 로그인").click();
  await tab.getByRole("button", { name: account.label, exact: true }).click();
  await expect(tab).toHaveURL(/\/app\/?$/);
  const response = await tab.request.get(`${authPath}?clubSlug=${clubSlug}`);
  const me = (await response.json()) as { email: string; displayName: string; membershipStatus: string };
  expect(me).toMatchObject({ email: account.email, membershipStatus: "ACTIVE" });
  return me.displayName;
}

function resume(page: Page) {
  return page.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
  });
}

function focusedControl(page: Page) {
  return page.evaluate(() => {
    const element = document.activeElement;
    if (!element || element === document.body) return "";
    return element.id || element.getAttribute("aria-label") || element.textContent?.trim() || "";
  });
}

test("returning to an open one-line draft holds it until the same reader is confirmed", async ({ page, context }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const writes: string[] = [];
  context.on("request", (request) => {
    if (request.method() !== "GET" && request.url().includes("/one-line-reviews")) writes.push(request.url());
  });
  const capture = (name: string) => page.screenshot({ path: testInfo.outputPath(name), animations: "disabled" });
  const isScopedAuth = (url: URL) => url.pathname === authPath && url.searchParams.get("clubSlug") === clubSlug;
  const sameDocument = () => page.evaluate(() => "sameDocument" in window);

  const table = page.locator(".nr-table");
  const editor = page.getByRole("dialog", { name: "나의 한줄평" });
  const field = editor.getByRole("textbox", { name: "한줄평 내용" });
  // By id, because the held editor may be hidden from the accessibility tree.
  const heldField = page.locator("#quick-one-line-review");
  const recheck = page.getByRole("button", { name: "다시 확인", exact: true });
  const account = (name: string) => page.getByRole("button", { name: new RegExp(`${name} 계정 메뉴$`) });

  const firstName = await devLogin(page, first);
  await page.goto(home);
  await expect(account(firstName)).toBeVisible();
  // Lost on any document load.
  await page.evaluate(() => {
    Object.assign(window, { sameDocument: true });
  });
  await table.getByRole("button", { name: "한줄평", exact: true }).click();
  await table.getByRole("button", { name: "한줄평 쓰기", exact: true }).click();
  await field.fill(draft);
  await expect(field).toBeFocused();
  await capture("draft-before.png");

  // Only the first check after returning fails; the retry reaches the real server.
  let failedChecks = 0;
  await page.route(isScopedAuth, async (route) => {
    failedChecks += 1;
    await route.fulfill({ status: 503, contentType: "application/json", body: "{}" });
  }, { times: 1 });
  await resume(page);

  await expect(recheck).toBeInViewport({ ratio: 1 });
  // A trial click fails when the native dialog still covers the notice.
  await recheck.click({ trial: true });
  expect(failedChecks).toBe(1);
  await expect(heldField).toHaveValue(draft);
  await capture("draft-held.png");

  await page.keyboard.press("Escape");
  await expect(recheck).toBeVisible();
  const stops = [await focusedControl(page)];
  for (const key of ["Tab", "Shift+Tab"]) {
    for (let step = 0; step < 6; step += 1) {
      await page.keyboard.press(key);
      stops.push(await focusedControl(page));
    }
  }
  for (const control of ["quick-one-line-review", "한줄평 저장", "닫기"]) expect(stops).not.toContain(control);

  for (let step = 0; step < 6 && (await focusedControl(page)) !== "다시 확인"; step += 1) {
    await page.keyboard.press("Tab");
  }
  await expect(recheck).toBeFocused();
  const confirmed = page.waitForResponse((response) => isScopedAuth(new URL(response.url())));
  await page.keyboard.press("Enter");
  expect((await confirmed).status()).toBe(200);

  await expect(recheck).toHaveCount(0);
  await expect(editor).toBeVisible();
  await expect(field).toHaveValue(draft);
  await expect(field).toBeFocused();
  expect(await sameDocument()).toBe(true);
  expect(writes).toEqual([]);
  await capture("draft-restored.png");

  const otherTab = await context.newPage();
  const secondName = await devLogin(otherTab, second);
  expect(secondName).not.toBe(firstName);

  // The other tab stays open and the draft is still here, so only the next pageshow can replace it.
  await expect(field).toHaveValue(draft);
  expect(await sameDocument()).toBe(true);
  await resume(page);

  await expect(account(secondName)).toBeVisible({ timeout: 15_000 });
  await expect(account(firstName)).toHaveCount(0);
  await expect(page).toHaveURL(home);
  await expect(heldField).toHaveCount(0);
  await expect(editor).toHaveCount(0);
  await expect(page.getByText(draft)).toHaveCount(0);
  expect(await sameDocument()).toBe(false);
  await capture("other-reader.png");
  expect(writes).toEqual([]);
});
