import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  cleanupGeneratedSessions,
  createOpenSessionFixture,
  loginWithGoogleFixture,
  resetSeedGoogleLogins,
  runMysql,
} from "./readmates-e2e-db";

const clubSlug = "reading-sai";
const clubBase = `/clubs/${clubSlug}`;
const appBase = `${clubBase}/app`;
const emptyClubAppBase = "/clubs/sample-book-club/app";
const seededArchiveSessionId = "00000000-0000-0000-0000-000000000301";
const seededArchivePath = `${appBase}/sessions/${seededArchiveSessionId}`;

test.describe.configure({ mode: "serial" });

test.beforeEach(() => {
  cleanupGeneratedSessions();
  const sessionId = createOpenSessionFixture({ accessScope: "GUEST_READABLE" });
  runMysql(`
    insert into session_participants (id, club_id, session_id, membership_id, rsvp_status, attendance_status, participation_status)
    select uuid(), s.club_id, s.id, m.id, 'NO_RESPONSE', 'UNKNOWN', 'ACTIVE'
    from sessions s join memberships m on m.club_id=s.club_id join users u on u.id=m.user_id
    where s.id='${sessionId}' and u.email='member1@example.com'
  `);
  resetSeedGoogleLogins(["member1@example.com"]);
});

test.afterEach(() => {
  cleanupGeneratedSessions();
  resetSeedGoogleLogins(["member1@example.com"]);
});

async function expectNoHorizontalOverflow(page: Page) {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    .toBe(true);
}

async function expectNoPersistentGuestConversion(page: Page) {
  await expect(page.getByRole("link", { name: "공개 홈으로 나가기" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "멤버로 시작", exact: true })).toHaveCount(0);
}

async function expectTapTarget(locator: Locator) {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.width).toBeGreaterThanOrEqual(44);
  expect(box!.height).toBeGreaterThanOrEqual(44);
}

async function expectWithinViewport(locator: Locator, page: Page) {
  await expect(locator).toBeVisible();
  await expect
    .poll(async () => locator.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return rect.left >= 0 && rect.right <= window.innerWidth + 1;
    }))
    .toBe(true);
  await expectNoHorizontalOverflow(page);
}

async function expectMobileNavigationClearance(page: Page, target: Locator) {
  await expect(target).toBeVisible();
  await target.evaluate((element) => element.scrollIntoView({ block: "center" }));
  const tabbar = page.locator(".m-tabbar");
  await expect(tabbar).toBeVisible();
  const targetBox = await target.boundingBox();
  const tabbarBox = await tabbar.boundingBox();
  expect(targetBox).not.toBeNull();
  expect(tabbarBox).not.toBeNull();
  expect(targetBox!.y + targetBox!.height).toBeLessThanOrEqual(tabbarBox!.y);
  expect(tabbarBox!.y + tabbarBox!.height).toBeLessThanOrEqual((await page.viewportSize())!.height + 1);
  for (const tab of await tabbar.locator(".m-tab").all()) await expectTapTarget(tab);
}

test("guest app headers omit persistent conversion and public-home actions", async ({ page }) => {
  for (const width of [390, 1366]) {
    await page.setViewportSize({ width, height: width < 720 ? 844 : 900 });
    await page.goto(`${appBase}/archive?view=report#sessions`);

    const header = page.locator(".nr-guest-shell .nr-header");
    await expect(header).toBeVisible();
    await expect(header.getByLabel("게스트 계정")).toHaveCount(0);
    await expect(header.getByRole("link", { name: "공개 홈으로 나가기" })).toHaveCount(0);
    await expect(header.getByRole("link", { name: "멤버로 시작", exact: true })).toHaveCount(0);
  }
});

test("anonymous visitors enter from public surfaces and browse guest-readable club records", async ({ page }) => {
  const nonPublicRequests: string[] = [];
  const runtimeErrors: string[] = [];
  const failedResponses: string[] = [];
  page.on("pageerror", (error) => runtimeErrors.push(error.stack ?? error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) failedResponses.push(`${response.status()} ${response.url()}`);
  });
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/api/bff/api/")) {
      const allowed = path.startsWith("/api/bff/api/public/")
        || path === "/api/bff/api/auth/me";
      if (!allowed) nonPublicRequests.push(request.url());
    }
  });

  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto(clubBase);
  await expect(page.getByRole("link", { name: "둘러보기", exact: true }).first()).toHaveAttribute("href", appBase);
  await expect(page.getByRole("link", { name: "멤버로 시작", exact: true }).first()).toHaveAttribute(
    "href",
    `/login?returnTo=${encodeURIComponent(appBase)}`,
  );

  await page.getByRole("link", { name: "둘러보기", exact: true }).first().click();
  await expect(page).toHaveURL(new RegExp(`${appBase}/?$`));
  await expect.poll(() => runtimeErrors).toEqual([]);
  await expect(failedResponses).toEqual([]);
  await expect(page.locator(".nr-visit").getByRole("heading", { name: "E2E 현재 세션 책" })).toBeVisible();
  await expect(page.locator(".nr-visit").getByRole("link", { name: /모임 질문/ })).toBeVisible();
  const recent = page.locator(".nr-visit .nr-guest-book");
  await expect(recent).toHaveCount(2);
  const destinations = await recent.evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  expect(new Set(destinations).size).toBe(2);
  for (const href of destinations) expect(href).toContain(appBase + "/sessions/");
  const desktopHeader = page.locator(".nr-guest-shell .nr-header");
  await expect(desktopHeader.getByRole("link", { name: "읽는사이" })).toHaveAttribute("href", clubBase + "/about");
  await expect(page.locator(".m-tabbar")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "받은 초대장 여는 법" })).toBeVisible();
  await expect(desktopHeader.getByLabel("게스트 계정")).toHaveCount(0);
  await expectNoPersistentGuestConversion(page);

  const nav = page.getByRole("navigation", { name: "앱 내비게이션" });
  await expect(nav.getByRole("link", { name: "노트" })).toBeVisible();
  await expect(page.getByRole("link", { name: "모임 기록 보기" })).toHaveAttribute("href", appBase + "/archive");

  await page.goto(`${appBase}/session/current`);
  await expect(page.getByRole("heading", { name: "E2E 현재 세션 책" })).toBeVisible();
  await expect(page.getByRole("region", { name: "모임 질문" })).toBeVisible();
  await expect(page.getByRole("region", { name: "서평" })).toBeVisible();
  await expect(page.locator("main input, main textarea, main [role=slider]")).toHaveCount(0);
  await expect(page.getByText(/모임 준비|내 준비|읽기 전용|참석 의사/)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "모임 기록 보기" })).toHaveAttribute("href", appBase + "/archive");
  await expectNoPersistentGuestConversion(page);

  await page.goto(`${appBase}/notes`);
  await expect(page.getByRole("heading",{ name: "클럽 노트" })).toBeVisible();
  await expectNoPersistentGuestConversion(page);

  await page.goto(`${appBase}/archive`);
  await expect(page.getByRole("heading", { name: "모임 기록",level:1 })).toBeVisible();
  await expect(page.getByRole("group", { name: "책등" })).toBeVisible();
  await expect(page.getByRole("link", { name: "기록 읽기" })).toHaveAttribute("href", new RegExp(appBase + "/sessions/"));
  await page.getByRole("link", { name: "피드백 모아보기" }).click();
  await expect(page.getByRole("heading", { name: "모임 피드백" })).toBeVisible();
  await page.getByRole("link", { name: "모임 기록 보기" }).click();
  await page.getByRole("button", { name: "목록", exact: true }).click();
  await expect(page.getByRole("link", { name: /No\.1 .* 열기/ }).first()).toBeVisible();
  await page.getByRole("button", { name: "책장", exact: true }).click();
  await expect(page.getByRole("group", { name: "책등" })).toBeVisible();
  await expectNoPersistentGuestConversion(page);

  await page.goto(seededArchivePath);
  await expect(page.getByRole("heading", { name: "그날의 질문" })).toBeVisible();
  await expect(page.getByRole("button", { name: "피드백 보기", exact: true })).toBeVisible();
  await expectNoPersistentGuestConversion(page);

  await page.goto(`${appBase}/feedback/${seededArchiveSessionId}`);
  await expect(page.getByRole("heading", { name: "모임 피드백" })).toBeVisible();
  await expect(page.getByRole("link", { name: "멤버로 시작", exact: true })).toHaveCount(1);

  await page.goto(`${appBase}/me`);
  await expect(page.getByRole("heading", { name: "내 공간" })).toBeVisible();
  await expect(page.getByRole("link", { name: "멤버로 시작", exact: true })).toHaveCount(1);

  await page.goto(`${appBase}/host`);
  await expect(page).toHaveURL(new RegExp(`${appBase}/?$`));
  await expect(page.locator(".nr-visit").getByRole("heading", { name: "E2E 현재 세션 책" })).toBeVisible();
  await expectNoPersistentGuestConversion(page);

  await page.goto(`/clubs/sample-book-club/app/sessions/${seededArchiveSessionId}`);
  await expect(page.getByRole("heading", { name: "페이지를 찾을 수 없습니다." })).toBeVisible();
  expect(nonPublicRequests).toEqual([]);

  const guestHeader = page.getByRole("banner");
  await expect(guestHeader).toBeVisible();
  await expect(guestHeader.locator("button, .rm-account-menu, .rm-workspace-switch")).toHaveCount(0);
  await expect(guestHeader.getByRole("link")).toHaveCount(2);
  await expect(guestHeader.getByRole("link", {name: "둘러보기"})).toHaveAttribute("href", emptyClubAppBase);
  await expect(guestHeader.getByRole("link", {name: "로그인"})).toHaveAttribute(
    "href", `/login?returnTo=${encodeURIComponent(emptyClubAppBase + "/sessions/" + seededArchiveSessionId)}`,
  );
  await expectNoHorizontalOverflow(page);
});

test("guest note session links keep public route continuity without opening a conversion lock", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${appBase}/notes?filter=highlights`);

  const nextSession = page.getByRole("link", { name: "No.05 지대넓얕 무한 모임 보기" });
  await expect(nextSession).toBeVisible();
  await nextSession.click();

  await expect(page).toHaveURL(
    `${appBase}/notes?sessionId=00000000-0000-0000-0000-000000000305&filter=highlights`,
  );
  await expect(page.getByRole("heading", { level: 2, name: "지대넓얕 무한" })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "정식 멤버에게 열립니다" })).toHaveCount(0);
  await expectNoPersistentGuestConversion(page);
});

test("a rate-limited guest shell keeps mobile navigation and recovers notes on retry", async ({ page }, testInfo) => {
  const shellPath = `/api/bff/api/public/clubs/${clubSlug}/browse`;
  const nonPublicRequests: string[] = [];
  const shellStatuses: number[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (!path.startsWith("/api/bff/") || (request.method() === "POST" && path === "/api/bff/observability/frontend-events")) return;
    if (!path.startsWith("/api/bff/api/public/") && path !== "/api/bff/api/auth/me") nonPublicRequests.push(path);
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${appBase}/archive`);
  await expect(page.getByRole("heading", { name: "모임 기록", level: 1 })).toBeVisible();

  // 문서가 다시 로드되면 사라지는 표시로 SPA 이동과 제자리 복구를 확인합니다.
  await page.evaluate(() => { document.documentElement.dataset.guestRetryDocument = "kept"; });
  const originalDocument = page.locator("html[data-guest-retry-document='kept']");
  page.on("response", (response) => {
    if (new URL(response.url()).pathname === shellPath) shellStatuses.push(response.status());
  });
  await page.route(
    (url) => url.pathname === shellPath,
    (route) => route.fulfill({
      status: 429,
      headers: { "Retry-After": "0" },
      contentType: "application/json",
      body: '{"error":"rate limited"}',
    }),
    { times: 1 },
  );

  const navigation = page.getByRole("navigation", { name: "앱 탭" });
  await navigation.getByRole("link", { name: "노트", exact: true }).click();

  await expect(page).toHaveURL(`${appBase}/notes`);
  const failure = page.getByRole("status").filter({ hasText: "공개 기록을 불러오지 못했습니다." });
  await expect(failure.getByText("지금 다시 시도할 수 있어요.")).toBeVisible();
  const retry = failure.getByRole("button", { name: "다시 시도", exact: true });
  await expect(retry).toBeEnabled();
  await expect(navigation.getByRole("link", { name: "노트", exact: true })).toHaveAttribute("aria-current", "page");
  await expectMobileNavigationClearance(page, retry);
  await expectNoHorizontalOverflow(page);
  expect(shellStatuses).toEqual([429]);
  await page.screenshot({ path: testInfo.outputPath("guest-retry.png"), fullPage: true });

  await retry.click();

  await expect(page.getByRole("heading", { name: "클럽 노트", level: 1 })).toBeVisible();
  await expect(failure).toHaveCount(0);
  await expect(navigation).toBeVisible();
  await expect(page).toHaveURL(`${appBase}/notes`);
  await expect(originalDocument).toHaveCount(1);
  expect(shellStatuses.slice(1)).toContain(200);
  await expectNoHorizontalOverflow(page);
  await page.screenshot({ path: testInfo.outputPath("guest-recovered.png"), fullPage: true });
  expect(nonPublicRequests).toEqual([]);
});

test("public club without an open guest session renders the normal empty state", async ({ page }) => {
  await page.goto(`${emptyClubAppBase}/session/current`);

  await expect(page.getByRole("heading", { name: "아직 열린 모임이 없습니다" })).toBeVisible();
  await expect(page.getByText("페이지를 불러오지 못했습니다")).toHaveCount(0);
});

test("멤버로 시작 OAuth 오류가 안전한 ReadMates 복구 화면으로 이어진다", async ({ page }) => {
  await page.route("**/api/bff/api/auth/oauth/join-intent", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        intent: "browser-issued-intent-000000000000000",
        expiresAt: "2026-08-02T02:00:00Z",
      }),
    });
  });
  await page.route("**/oauth2/authorization/google**", async (route) => {
    await route.fulfill({
      status: 302,
      headers: {
        Location:
          "/auth/error?kind=oauth_unavailable&returnTo=%2Fclubs%2Fsample-book-club%2Fapp",
      },
    });
  });

  for (const width of [320, 1366]) {
    await page.setViewportSize({ width, height: width < 720 ? 844 : 900 });
    await page.goto("/clubs/sample-book-club");
    await page.getByRole("link", { name: "멤버로 시작", exact: true }).first().click();

    await expect(page).toHaveURL(
      "/auth/error?kind=oauth_unavailable&returnTo=%2Fclubs%2Fsample-book-club%2Fapp",
    );
    await expect(
      page.getByRole("heading", { level: 1, name: "로그인을 시작할 수 없습니다." }),
    ).toBeVisible();
    await expect(page.getByText("입력하거나 변경한 내용은 없습니다.")).toBeVisible();
    const primaryAction = page.getByRole("link", { name: "클럽으로 돌아가기" });
    await expect(primaryAction).toHaveAttribute("href", "/clubs/sample-book-club/app");
    await expect(page.getByRole("link", { name: "공개 홈" })).toHaveAttribute("href", "/");
    await expectTapTarget(primaryAction);
    await expectNoHorizontalOverflow(page);

    await primaryAction.focus();
    const focusStyle = await primaryAction.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        outlineStyle: style.outlineStyle,
        outlineWidth: Number.parseFloat(style.outlineWidth),
      };
    });
    expect(focusStyle.outlineStyle).toBe("solid");
    expect(focusStyle.outlineWidth).toBeGreaterThanOrEqual(2);
    await expect(page.locator("body")).not.toContainText(
      /\{\s*"|Whitelabel|ECONNREFUSED|joinIntent|browser-issued-intent/,
    );
  }
});

test("authenticated users keep public browse and explicit target join actions", async ({ page }) => {
  await loginWithGoogleFixture(page, "member1@example.com");
  let issuedIntentRequests = 0;
  let oauthStartUrl = "";
  await page.route("**/api/bff/api/auth/oauth/join-intent", async (route) => {
    issuedIntentRequests += 1;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ intent: "browser-issued-intent-000000000000000", expiresAt: "2026-08-02T02:00:00Z" }),
    });
  });
  await page.route("**/oauth2/authorization/google**", async (route) => {
    oauthStartUrl = route.request().url();
    await route.fulfill({ status: 204 });
  });

  await page.goto(`${clubBase}/about`);
  const intro = page.getByRole("main");
  await expect(intro.getByRole("link")).toHaveCount(2);
  await expect(intro.getByRole("link", {name:"지난 이야기 읽기"})).toHaveAttribute("href", clubBase + "/records");
  await expect(intro.getByRole("link", {name:"모임으로 가기"})).toHaveAttribute("href", appBase);

  for (const path of [`${clubBase}/records`, `${clubBase}/sessions/${seededArchiveSessionId}`]) {
    await page.goto(path);
    await expect(page.getByRole("link", { name: "모임으로 가기" }).first()).toHaveAttribute("href", appBase);
    await expect(page.getByRole("link", { name: /멤버로 시작|로그인|게스트로 둘러보기/ })).toHaveCount(0);
  }

  await page.goto("/clubs/sample-book-club");
  await expect(page.getByRole("link", { name: "둘러보기", exact: true })).toHaveAttribute("href", emptyClubAppBase);
  await page.getByRole("link", { name: "이 클럽 참여 신청", exact: true }).first().click();
  await expect.poll(() => issuedIntentRequests).toBe(1);
  await expect.poll(() => oauthStartUrl).toContain("joinClub=sample-book-club");
  expect(oauthStartUrl).toContain("joinIntent=browser-issued-intent-000000000000000");
});

test("guest lock dialog stays compact and accessible across mobile and desktop", async ({ page }) => {
  for (const width of [320, 390, 1366]) {
    const height = width < 720 ? 844 : 900;
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(seededArchivePath);

    const feedbackAction = page.getByRole("button", { name: "피드백 보기", exact: true });
    await feedbackAction.scrollIntoViewIfNeeded();
    await expect(feedbackAction).toBeVisible();
    await expectTapTarget(feedbackAction);
    await expectNoHorizontalOverflow(page);
    expect(await feedbackAction.evaluate((element) => getComputedStyle(element).textAlign)).toBe("left");

    if (width < 720) {
      await expect(page.locator(".m-tabbar")).toHaveCount(0);
      const actionBox = await feedbackAction.boundingBox();
      expect(actionBox).not.toBeNull();
      expect(actionBox!.y).toBeGreaterThanOrEqual(0);
      expect(actionBox!.y + actionBox!.height).toBeLessThanOrEqual(height);
      expect(await feedbackAction.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        const parentRect = element.parentElement!.getBoundingClientRect();
        return Math.abs(rect.width - parentRect.width);
      })).toBeLessThanOrEqual(1);
    }

    await feedbackAction.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "정식 멤버에게 열립니다" });
    const close = dialog.getByRole("button", { name: "닫기" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAccessibleDescription(/피드백을 읽을 수 있어요/);
    await expect(dialog.getByText("모임 피드백")).toBeVisible();
    expect(await dialog.evaluate((el) => getComputedStyle(el).backgroundColor)).toEqual(
      await page.locator(".nr-guest-shell").evaluate((el) => getComputedStyle(el).backgroundColor),
    );
    await expect(close).toBeFocused();
    await expectTapTarget(close);
    const dialogBox = await dialog.boundingBox();
    expect(dialogBox).not.toBeNull();
    if (width < 720) {
      expect(Math.abs(dialogBox!.width - width)).toBeLessThanOrEqual(1);
      expect(Math.abs(dialogBox!.y + dialogBox!.height - height)).toBeLessThanOrEqual(1);
      expect(dialogBox!.height).toBeLessThan(360);
    } else {
      expect(dialogBox!.width).toBeLessThanOrEqual(420);
      expect(dialogBox!.height).toBeLessThan(320);
      expect(Math.abs(dialogBox!.x + dialogBox!.width / 2 - width / 2)).toBeLessThanOrEqual(1);
    }
    await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe("hidden");
    expect(await close.evaluate((element) => getComputedStyle(element).outlineWidth)).not.toBe("0px");
    const animationDurationSeconds = await dialog.evaluate((element) =>
      Number.parseFloat(getComputedStyle(element).animationDuration),
    );
    expect(animationDurationSeconds).toBeLessThanOrEqual(0.001);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(feedbackAction).toBeFocused();
    await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe("");

    await feedbackAction.click();
    await expect(dialog).toBeVisible();
    await page.locator(".rm-guest-lock-dialog-backdrop").click({ position: { x: 4, y: 4 } });
    await expect(dialog).toBeHidden();
    await expect(feedbackAction).toBeFocused();

    await feedbackAction.click();
    await expect(dialog).toBeVisible();
    const conversion = dialog.getByRole("link", { name: "멤버로 시작", exact: true });
    await expect(conversion).toHaveCount(1);
    await conversion.scrollIntoViewIfNeeded();
    await expect(conversion).toHaveAttribute(
      "href",
      `/login?returnTo=${encodeURIComponent(`${appBase}/feedback/${seededArchiveSessionId}`)}`,
    );
    await expectTapTarget(conversion);
  }
});

test("public entry and every guest reading surface remain responsive at mobile and desktop widths", async ({ page }) => {
  const surfaces = [
    { path: clubBase, target: () => page.getByRole("link", { name: "둘러보기", exact: true }).first(), clearanceTarget: () => page.getByRole("link", { name: "둘러보기", exact: true }).first(), app: false },
    { path: appBase, target: () => page.locator(".nr-visit h1").first(), clearanceTarget: () => page.locator(".nr-visit h1").first(), app: true },
    { path: `${appBase}/session/current`, target: () => page.getByRole("heading", { name: "E2E 현재 세션 책" }), clearanceTarget: () => page.getByRole("heading", { name: "E2E 현재 세션 책" }), app: true },
    { path: `${appBase}/notes`, target: () => page.getByRole("heading",{ name: "클럽 노트" }), clearanceTarget: () => page.getByRole("link", { name: "회차별 노트" }).or(page.getByRole("button", { name: /^전체/ })).first(), app: true },
    { path: `${appBase}/archive`, target: () => page.locator(".nr-shelf h1:visible"), clearanceTarget: () => page.getByRole("link", { name: "기록 읽기" }), app: true },
    { path: seededArchivePath, target: () => page.getByRole("button", { name: "피드백 보기", exact: true }), clearanceTarget: () => page.getByRole("button", { name: "피드백 보기", exact: true }), app: true },
  ];

  for (const width of [320, 390, 1366]) {
    await page.setViewportSize({ width, height: width < 720 ? 844 : 900 });
    for (const surface of surfaces) {
      await page.goto(surface.path);
      const target = surface.target();
      await expectWithinViewport(target, page);
      const tagName = await target.evaluate((element) => element.tagName);
      if (tagName === "A" || tagName === "BUTTON") {
        await target.focus();
        expect(await target.evaluate((element) => getComputedStyle(element).outlineWidth)).not.toBe("0px");
      }
      if (surface.path === appBase) {
        await expect(page.locator(".m-tabbar")).toHaveCount(0);
        await expectTapTarget(page.getByRole("button", { name: "받은 초대장 여는 법" }));
      } else if (surface.path === appBase + "/session/current") {
        await expect(page.locator(".m-tabbar")).toHaveCount(0);
        await expect(page.getByRole("banner").getByRole("link", { name: "둘러보기" })).toHaveAttribute("href", appBase);
      } else if (surface.path === seededArchivePath) {
        await expect(page.locator(".m-tabbar")).toHaveCount(0);
        await expect(page.getByRole("banner").getByRole("link", { name: "둘러보기" })).toHaveAttribute("href", appBase);
      } else if (surface.app && width < 720) {
        await expectMobileNavigationClearance(page, surface.clearanceTarget());
      }
    }
  }
});

test("a mounted production read expiry preserves content and offers exact-route guest continuation", async ({ page }) => {
  await loginWithGoogleFixture(page, "member1@example.com");
  const returnPath = `${appBase}/sessions/${seededArchiveSessionId}?view=summary#questions`;
  await page.goto(returnPath);
  await expect(page.getByRole("heading", { name: "그날의 질문" })).toBeVisible();

  let expiredMountedReads = 0;
  await page.route(
    new RegExp(`/api/bff/api/archive/sessions/${seededArchiveSessionId}(?:\\?|$)`),
    (route) => {
      expiredMountedReads += 1;
      return route.fulfill({ status: 401, contentType: "application/json", body: '{"error":"session expired"}' });
    },
  );
  await page.evaluate(() => {
    const now = Date.now();
    Date.now = () => now + 31_000;
    window.dispatchEvent(new Event("offline"));
    window.dispatchEvent(new Event("online"));
  });

  const recovery = page.getByRole("status").filter({ hasText: "로그인 시간이 만료되었습니다" });
  await expect(recovery).toBeVisible();
  expect(expiredMountedReads).toBeGreaterThan(0);
  await expect(page.getByRole("heading", { name: "그날의 질문" })).toBeVisible();
  await expect(recovery.getByRole("link", { name: "재로그인" })).toHaveAttribute(
    "href",
    `/login?returnTo=${encodeURIComponent(returnPath)}`,
  );
  const continueAsGuest = recovery.getByRole("button", { name: "게스트로 계속 보기" });
  await expect(continueAsGuest).toBeVisible();
  for (const width of [320, 390, 1366]) {
    await page.setViewportSize({ width, height: width < 720 ? 844 : 900 });
    await expectWithinViewport(recovery, page);
    await expectTapTarget(recovery.getByRole("link", { name: "재로그인" }));
    await expectTapTarget(continueAsGuest);
    if (width < 720) await expectMobileNavigationClearance(page, recovery);
  }
  await continueAsGuest.click();

  await expect(page).toHaveURL(new RegExp(`${seededArchiveSessionId}\\?view=summary#questions$`));
  await expect(page.getByRole("heading", { name: "그날의 질문" })).toBeVisible();
  const guestHeader = page.locator(".desktop-only .topnav");
  await expect(guestHeader.getByLabel("게스트 계정")).toHaveCount(0);
  await expect(guestHeader.getByRole("link", { name: "공개 홈으로 나가기" })).toHaveCount(0);
  await expect(guestHeader.getByRole("link", { name: "멤버로 시작", exact: true })).toHaveCount(0);
  await expect(recovery).toBeHidden();
});

test("a default protected loader 401 forces login recovery with the exact return target", async ({ page }) => {
  await loginWithGoogleFixture(page, "member1@example.com");
  let expiredLoaderReads = 0;
  await page.route(/\/api\/bff\/api\/archive\/sessions(?:\?|$)/, async (route) => {
    expiredLoaderReads += 1;
    await route.fulfill({
      status: 401,
      contentType: "application/json",
      body: '{"error":"session expired"}',
    });
  });

  const target = `${appBase}/archive?view=reviews#latest`;
  await page.goto(target);

  await expect(page).toHaveURL(`/login?returnTo=${encodeURIComponent(target)}`);
  expect(expiredLoaderReads).toBeGreaterThan(0);
});

test("failed guest conversion places its desktop error on a clean full-width row", async ({ page }) => {
  await loginWithGoogleFixture(page, "member1@example.com");
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto(seededArchivePath);
  await expect(page.getByRole("heading", { name: "그날의 질문" })).toBeVisible();

  await page.route(
    new RegExp(`/api/bff/api/archive/sessions/${seededArchiveSessionId}(?:\\?|$)`),
    (route) => route.fulfill({ status: 401, contentType: "application/json", body: '{"error":"session expired"}' }),
  );
  await page.route(/\/api\/bff\/api\/auth\/logout$/, (route) =>
    route.fulfill({ status: 500, contentType: "application/json", body: '{"error":"logout failed"}' }),
  );
  await page.evaluate(() => {
    const now = Date.now();
    Date.now = () => now + 31_000;
    window.dispatchEvent(new Event("offline"));
    window.dispatchEvent(new Event("online"));
  });

  const recovery = page.getByRole("status", { name: "로그인 세션 만료" });
  await recovery.getByRole("button", { name: "게스트로 계속 보기" }).click();
  const error = recovery.getByRole("alert");
  await expect(error).toBeVisible();

  const [bannerBox, copyBox, actionsBox, errorBox] = await Promise.all([
    recovery.boundingBox(),
    recovery.locator(".rm-session-expiry__copy").boundingBox(),
    recovery.locator(".rm-session-expiry__actions").boundingBox(),
    error.boundingBox(),
  ]);
  expect(bannerBox).not.toBeNull();
  expect(copyBox).not.toBeNull();
  expect(actionsBox).not.toBeNull();
  expect(errorBox).not.toBeNull();
  expect(errorBox!.y).toBeGreaterThanOrEqual(
    Math.max(copyBox!.y + copyBox!.height, actionsBox!.y + actionsBox!.height) - 1,
  );
  expect(errorBox!.width).toBeGreaterThanOrEqual(bannerBox!.width - 40);
});

test("write 401 preserves the current-session draft and only offers reauthentication", async ({ page }) => {
  await loginWithGoogleFixture(page, "member1@example.com");
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto(`${appBase}/session/current`);
  await expect(page.getByRole("heading", { name: "E2E 현재 세션 책" })).toBeVisible();

  await page.route(/\/api\/bff\/api\/sessions\/current\/questions(?:\?|$)/, async (route) => {
    if (route.request().method() === "PUT") {
      await route.fulfill({ status: 401, contentType: "application/json", body: '{"error":"session expired"}' });
      return;
    }
    await route.continue();
  });

  await page.locator(".nr-prep-tools:visible > summary").click();
  const question = page.locator(".desktop-only").getByRole("textbox", { name: "질문 1 내용" });
  await question.fill("만료 뒤에도 남아야 하는 질문");
  await page.locator(".desktop-only").getByRole("button", { name: "질문 저장" }).click();

  const recovery = page.getByRole("status").filter({ hasText: "로그인 시간이 만료되었습니다" });
  await expect(recovery).toBeVisible();
  await expect(question).toHaveValue("만료 뒤에도 남아야 하는 질문");
  await expect(recovery.getByRole("link", { name: "재로그인" })).toBeVisible();
  await expect(recovery.getByRole("button", { name: "게스트로 계속 보기" })).toHaveCount(0);
  for (const width of [320, 390, 1366]) {
    await page.setViewportSize({ width, height: width < 720 ? 844 : 900 });
    await expectWithinViewport(recovery, page);
    await expectTapTarget(recovery.getByRole("link", { name: "재로그인" }));
    if (width < 720) await expectMobileNavigationClearance(page, recovery);
  }
});
