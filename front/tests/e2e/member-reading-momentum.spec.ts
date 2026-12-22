import { expect, test, type Page, type Route } from "@playwright/test";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";

const memberAuth: AuthMeResponse = {
  authenticated: true,
  userId: "member-user",
  membershipId: "member-membership",
  clubId: "club-one",
  email: "member@example.com",
  displayName: "멤버",
  accountName: "이수현",
  role: "MEMBER",
  membershipStatus: "ACTIVE",
  approvalState: "ACTIVE",
  currentMembership: {
    membershipId: "member-membership",
    clubId: "club-one",
    clubSlug: "club-one",
    displayName: "멤버",
    avatarKey: "cloud-green-book",
    role: "MEMBER",
    membershipStatus: "ACTIVE",
    approvalState: "ACTIVE",
  },
  joinedClubs: [],
  platformAdmin: null,
  recommendedAppEntryUrl: "/app",
};

async function json(route: Route, status: number, body: unknown): Promise<void> {
  await route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
}

async function routeMemberShell(page: Page): Promise<void> {
  await page.route("**/api/bff/api/auth/me**", async (route) => {
    await json(route, 200, memberAuth);
  });
}

async function routeCurrentSession(page: Page): Promise<void> {
  await page.route("**/api/bff/api/sessions/session-7/round**", route =>
    json(route, 200, { sessionId: "session-7", phase: "READY", version: 0, current: null }));
  await page.route("**/api/bff/api/sessions/current**", async (route) => {
    await json(route, 200, {
      currentSession: {
        sessionId: "session-7",
        sessionNumber: 7,
        title: "7회차 모임 · 테스트 책",
        bookTitle: "테스트 책",
        bookAuthor: "테스트 저자",
        bookLink: null,
        bookImageUrl: null,
        date: "2026-05-20",
        startTime: "20:00",
        endTime: "22:00",
        locationLabel: "온라인",
        meetingUrl: null,
        meetingPasscode: null,
        questionDeadlineAt: "2026-05-19T14:59:00Z",
        myRsvpStatus: "NO_RESPONSE",
        myCheckin: null,
        myQuestions: [],
        myOneLineReview: null,
        myLongReview: null,
        board: { questions: [], longReviews: [] },
        attendees: [{
          membershipId: memberAuth.membershipId,
          avatarKey: memberAuth.currentMembership?.avatarKey,
          accountName: memberAuth.accountName,
          displayName: memberAuth.displayName,
          role: "MEMBER",
          rsvpStatus: "NO_RESPONSE",
          attendanceStatus: "UNKNOWN",
          participationStatus: "ACTIVE",
        }],
      },
    });
  });
}

async function routeMemberHomeFeeds(page: Page): Promise<void> {
  await page.route("**/api/bff/api/archive/sessions**", route => json(route, 200, {
    items: [{ sessionId: "session-6", sessionNumber: 6, bookTitle: "지난 책", date: "2026-04-15" }],
    nextCursor: null,
  }));
  await page.route("**/api/bff/api/notes/feed**", async (route) => {
    await json(route, 200, {
      items: [
        {
          sessionId: "session-6",
          sessionNumber: 6,
          bookTitle: "지난 책",
          date: "2026-04-15",
          authorName: "이수현",
          authorShortName: "수현",
          kind: "ONE_LINE_REVIEW",
          text: "지난 모임 기록입니다.",
        },
      ],
      nextCursor: null,
    });
  });
  await page.route("**/api/bff/api/sessions/upcoming**", async (route) => {
    await json(route, 200, []);
  });
}

async function expectNoMemberPrivateSentinels(page: Page): Promise<void> {
  await expect(page.getByText("private.example.com")).toHaveCount(0);
  await expect(page.getByText("ADMIN_ROUTE")).toHaveCount(0);
  await expect(page.getByText("{\"")).toHaveCount(0);
}

test("member current-session captures reading prep visual evidence", async ({ page }, testInfo) => {
  await routeMemberShell(page);
  await routeCurrentSession(page);

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/app/session/current");
  const desktopSession = page.locator("main.rm-current-session-desktop");
  await expect(desktopSession.getByRole("heading", { name: /읽는 중/ })).toBeVisible();
  await expect(desktopSession.getByRole("textbox", { name: "질문 1 내용" })).toHaveCount(0);
  await desktopSession.locator(".nr-prep-tools > summary").click();
  await expect(desktopSession.getByText("모임 준비", { exact: true })).toBeVisible();
  await expect(
    desktopSession.getByText("참석 여부를 알려 주세요."),
  ).toBeVisible();
  await expectNoMemberPrivateSentinels(page);
  const desktopScreenshot = await page.screenshot({
    path: testInfo.outputPath("member-current-session-reading-prep-desktop.png"),
    fullPage: true,
  });
  expect(desktopScreenshot.byteLength).toBeGreaterThan(10_000);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/app/session/current");
  const mobileSession = page.getByTestId("current-session-mobile");
  await expect(mobileSession.getByRole("heading", { name: /읽는 중/ })).toBeVisible();
  await expect(mobileSession.getByRole("textbox", { name: "질문 1 내용" })).toHaveCount(0);
  await mobileSession.locator(".nr-prep-tools > summary").click();
  await expect(mobileSession.getByText("모임 준비", { exact: true })).toBeVisible();
  await expect(mobileSession.getByRole("button", { name: "참석", exact: true })).toBeVisible();
  await expectNoMemberPrivateSentinels(page);
  const mobileScreenshot = await page.screenshot({
    path: testInfo.outputPath("member-current-session-reading-prep-mobile.png"),
    fullPage: true,
  });
  expect(mobileScreenshot.byteLength).toBeGreaterThan(10_000);
});

test("member home captures notes continuity visual evidence", async ({ page }, testInfo) => {
  await routeMemberShell(page);
  await routeCurrentSession(page);
  await routeMemberHomeFeeds(page);

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/clubs/club-one/app");
  const desktopHome = page.locator(".rm-member-home-desktop");
  await expect(page.locator(".nr-table").getByText("모임 질문")).toBeVisible();
  await expect(page.locator(".nr-table").getByRole("button",{name:"참석 응답"})).toBeVisible();
  await expect(page.locator(".nr-table").getByRole("link", { name: /《/ })).toHaveAttribute(
    "href",
    "/clubs/club-one/app/session/current",
  );
  const recent = page.getByRole("region", { name: "최근 모임 기록" });
  await expect(recent.getByRole("link", { name: "모임 기록 보기" })).toHaveAttribute("href", "/clubs/club-one/app/sessions/session-6");
  await expect(recent.getByRole("link", { name: "피드백 문서 보기" })).toHaveCount(0);
  await expect(desktopHome.getByText("지난 모임 기록입니다.")).toBeHidden();
  await page.getByText("클럽 노트와 다음 모임", { exact: true }).click();
  await expect(desktopHome.getByText("지난 모임 기록입니다.")).toBeVisible();
  await expectNoMemberPrivateSentinels(page);
  const desktopScreenshot = await page.screenshot({
    path: testInfo.outputPath("member-home-reading-momentum-desktop.png"),
    fullPage: true,
  });
  expect(desktopScreenshot.byteLength).toBeGreaterThan(10_000);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/clubs/club-one/app");
  const mobileHome = page.locator(".rm-member-home-mobile");
  await expect(page.locator(".nr-table").getByRole("link",{name:"질문 쓰기"})).toBeVisible();
  await expect(page.locator(".nr-table").getByRole("button",{name:"참석 응답"})).toBeVisible();
  await expect(mobileHome.getByText("지난 모임 기록입니다.")).toBeHidden();
  await page.getByText("클럽 노트와 다음 모임", { exact: true }).click();
  await expect(mobileHome.getByText("지난 모임 기록입니다.")).toBeVisible();
  await expectNoMemberPrivateSentinels(page);
  const mobileScreenshot = await page.screenshot({
    path: testInfo.outputPath("member-home-reading-momentum-mobile.png"),
    fullPage: true,
  });
  expect(mobileScreenshot.byteLength).toBeGreaterThan(10_000);
});
