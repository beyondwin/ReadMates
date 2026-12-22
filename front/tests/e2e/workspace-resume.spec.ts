import { expect, test, type Page } from "@playwright/test";

const CLUB = "reading-sai";
const CLUB_APP = `/clubs/${CLUB}/app`;
const HOST_MEMBERS = `${CLUB_APP}/host/members`;
const AUTH_PATH = "/api/bff/api/auth/me";

async function loginAs(page: Page, account: string, landing: RegExp) {
  await page.goto("/login");
  await page.getByText("개발 계정으로 로그인").click();
  await page.getByRole("button", { name: account }).click();
  await page.waitForURL(landing);
}

const loginAsOwner = (page: Page) => loginAs(page, "플랫폼 관리자 · OWNER", /\/admin\b/);

/** The login page has no button for the seeded operator, so this uses the endpoint behind those buttons. */
async function loginAsOperator(page: Page, origin: string) {
  const response = await page.request.post(origin + "/api/bff/api/dev/login", {
    headers: { Origin: origin },
    data: { email: "admin-operator@example.com" },
  });
  expect(response.status()).toBe(200);
}

/**
 * Headless tabs do not reliably lose and regain focus, so this sends the event of a tab restored by the browser.
 * It is the only signal the tab gets: the tests never call bringToFront, reload or navigate after the account changes.
 */
async function resume(page: Page) {
  await page.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
  });
}

const accountMenu = (page: Page) => page.getByRole("button", { name: /계정 메뉴$/ });
/** The loading screen is also a main element, so it must not count as the page itself. */
const content = (page: Page) => page.locator("main:visible:not(.rm-route-loading)").first();
const appTabs = (page: Page) => page.getByRole("navigation", { name: "앱 탭" });

test("다른 탭에서 OPERATOR로 바뀐 뒤 복귀하면 이동 없이 OWNER 권한이 사라진다", async ({ page, context }, testInfo) => {
  const grantHint = "권한을 발급하려면 먼저 클럽을 선택하세요.";
  const role = (tab: Page) => tab.locator(".admin-shell__role-badge");
  const title = (tab: Page) => tab.getByRole("heading", { name: "지원 권한", level: 1, exact: true });
  const ownerHint = (tab: Page) => tab.getByText(grantHint, { exact: true });

  await page.setViewportSize({ width: 390, height: 844 });
  await loginAsOwner(page);
  await page.goto("/admin/support");
  await expect(title(page)).toBeVisible();
  await expect(role(page)).toHaveText("소유자");
  // Only an OWNER can issue support access, so only an OWNER sees this step.
  await expect(ownerHint(page)).toBeVisible();

  // Tabs of one context share the session cookie. The new tab proves that the account has changed.
  const otherTab = await context.newPage();
  await loginAsOperator(otherTab, new URL(page.url()).origin);
  await otherTab.goto("/admin/support");
  await expect(title(otherTab)).toBeVisible();
  await expect(role(otherTab)).toHaveText("운영자");
  await expect(ownerHint(otherTab)).toHaveCount(0);
  // The original tab still shows the old role, so the change below can only come from resuming.
  await expect(role(page)).toHaveText("소유자");
  await expect(ownerHint(page)).toBeVisible();

  const visited: string[] = [];
  page.on("framenavigated", (frame) => {
    if (frame === page.mainFrame()) visited.push(new URL(frame.url()).pathname);
  });
  await resume(page);

  await expect(role(page)).toHaveText("운영자");
  await expect(title(page)).toBeVisible();
  await expect(page.getByRole("heading", { name: "지원 대상 검색" })).toBeVisible();
  await expect(ownerHint(page)).toHaveCount(0);
  expect(new URL(page.url()).pathname).toBe("/admin/support");
  expect(visited.filter((path) => path !== "/admin/support")).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath("admin-changed.png") });
});

test("다른 탭에서 일반 멤버로 바뀐 뒤 복귀하면 멤버 관리가 사라지고 클럽 앱으로 돌아간다", async ({ page, context }, testInfo) => {
  const memberRows = page.locator(".nr-member-row");
  const statusTabs = page.getByRole("tablist", { name: "멤버 관리" });
  const invitations = page.getByRole("link", { name: /초대장 관리/ });

  await page.setViewportSize({ width: 390, height: 844 });
  await loginAs(page, "김서우 · 호스트", /\/app\/?$/);
  await page.goto(HOST_MEMBERS);
  await expect(statusTabs).toBeVisible();
  await expect(memberRows.first()).toBeVisible();
  await expect(invitations).toBeVisible();
  await expect(appTabs(page)).toHaveAttribute("data-variant", "host");

  // The new tab proves that the shared session now belongs to a member without host access.
  const otherTab = await context.newPage();
  await otherTab.setViewportSize({ width: 390, height: 844 });
  await loginAs(otherTab, "김하늘", /\/app\/?$/);
  await otherTab.goto(HOST_MEMBERS);
  await otherTab.waitForURL((url) => url.pathname === CLUB_APP);
  await expect(accountMenu(otherTab)).toBeVisible();
  const memberAccount = await accountMenu(otherTab).getAttribute("aria-label");
  expect(memberAccount).toBeTruthy();
  expect(new URL(page.url()).pathname).toBe(HOST_MEMBERS);
  await expect(memberRows.first()).toBeVisible();

  await resume(page);

  await page.waitForURL((url) => url.pathname === CLUB_APP);
  await expect(memberRows).toHaveCount(0);
  await expect(statusTabs).toHaveCount(0);
  await expect(invitations).toHaveCount(0);
  await expect(appTabs(page)).toHaveAttribute("data-variant", "member");
  await expect(content(page)).toBeVisible();
  // The shell must show the new account too, not only a different page for the old one.
  await expect(accountMenu(page)).toHaveAttribute("aria-label", memberAccount!);
  await page.screenshot({ path: testInfo.outputPath("host-lost.png") });
});

test("같은 멤버의 복귀 확인이 한 번 실패해도 다시 확인하면 새로고침 없이 돌아온다", async ({ page }, testInfo) => {
  const retry = page.getByRole("button", { name: /다시 확인/ });
  const isClubAuth = (address: string) => {
    const url = new URL(address);
    return url.pathname === AUTH_PATH && url.searchParams.get("clubSlug") === CLUB;
  };

  await page.setViewportSize({ width: 320, height: 740 });
  await loginAs(page, "김하늘", /\/app\/?$/);
  await page.goto(CLUB_APP);
  await expect(content(page)).toBeVisible();
  await expect(accountMenu(page)).toBeVisible();
  await expect(retry).toHaveCount(0);
  const account = await accountMenu(page).getAttribute("aria-label");
  expect(account).toBeTruthy();

  // Installed after the first load, so the number of auth requests on that load does not matter.
  let failures = 0;
  await page.route((url) => isClubAuth(url.href), async (route) => {
    if (failures > 0) {
      await route.continue();
      return;
    }
    failures += 1;
    await route.fulfill({ status: 503, contentType: "application/json", body: "{}" });
  });
  // A new document would lose this mark.
  await page.evaluate(() => {
    (window as Window & { resumeMark?: boolean }).resumeMark = true;
  });

  await resume(page);

  await expect(retry).toBeVisible();
  await expect(retry).toBeEnabled();
  expect(failures).toBe(1);
  expect(new URL(page.url()).pathname).toBe(CLUB_APP);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.screenshot({ path: testInfo.outputPath("retry.png") });

  const recovered = page.waitForResponse((response) => isClubAuth(response.url()) && response.status() === 200);
  await retry.focus();
  await expect(retry).toBeFocused();
  await retry.press("Enter");
  await recovered;

  await expect(retry).toHaveCount(0);
  await expect(content(page)).toBeVisible();
  await expect(accountMenu(page)).toHaveAttribute("aria-label", account!);
  await expect(appTabs(page)).toHaveAttribute("data-variant", "member");
  expect(new URL(page.url()).pathname).toBe(CLUB_APP);
  expect(await page.evaluate(() => (window as Window & { resumeMark?: boolean }).resumeMark)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("member-returned.png") });
});
