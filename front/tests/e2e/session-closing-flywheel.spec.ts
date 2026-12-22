import { expect, test, type Page, type Route } from "@playwright/test";
import { fulfillHostAuth, routeHostEditorShell } from "./aigen-test-fixtures";

const SESSION_ID = "11111111-1111-1111-1111-111111111111";
const CLUB_SLUG = "club-a";

async function json(route: Route, status: number, body: unknown): Promise<void> {
  await route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
}

async function routeHostClosing(page: Page): Promise<void> {
  await routeHostEditorShell(page, CLUB_SLUG);
  await page.route("**/api/bff/api/auth/me**", async (route) => fulfillHostAuth(route, CLUB_SLUG));
  await page.route(`**/api/bff/api/host/sessions/${SESSION_ID}/closing-status**`, async (route) => {
    await json(route, 200, {
      schema: "host.session_closing_status.v1",
      session: {
        sessionId: SESSION_ID,
        sessionNumber: 7,
        bookTitle: "E2E 책",
        meetingDate: "2026-06-18",
        state: "PUBLISHED",
        recordVisibility: "PUBLIC",
      },
      overall: { state: "PUBLISHED", label: "발행 완료", primaryAction: "REVIEW_PUBLIC_PAGE" },
      checklist: [
        { id: "SESSION_CLOSED", state: "DONE", label: "모임 종료", detail: "닫힘", href: `/app/host/sessions/${SESSION_ID}/edit` },
        { id: "RECORD_PACKAGE_SAVED", state: "DONE", label: "기록 패키지 저장", detail: "저장됨", href: `/app/host/sessions/${SESSION_ID}/edit?records=json` },
        { id: "FEEDBACK_DOCUMENT_READY", state: "DONE", label: "피드백 문서 준비", detail: "준비됨", href: `/app/host/sessions/${SESSION_ID}/edit?records=json` },
        { id: "MEMBER_NOTIFICATION_SENT", state: "DONE", label: "멤버 알림 발송", detail: "발송됨", href: "/app/host/notifications" },
        { id: "PUBLIC_RECORD_VISIBLE", state: "DONE", label: "공개 기록 노출", detail: "노출됨", href: `/clubs/${CLUB_SLUG}/sessions/${SESSION_ID}` },
        { id: "PUBLIC_SHOWCASE_READY", state: "DONE", label: "공개 쇼케이스 확인", detail: "확인 가능", href: `/clubs/${CLUB_SLUG}/sessions/${SESSION_ID}` },
      ],
      evidence: {
        summaryPublished: true,
        highlightCount: 2,
        oneLinerCount: 1,
        feedbackDocumentState: "AVAILABLE",
        latestNotificationEvent: {
          eventType: "FEEDBACK_DOCUMENT_PUBLISHED",
          status: "PUBLISHED",
          createdAt: "2026-06-18T10:00:00Z",
        },
        publicRecordHref: `/clubs/${CLUB_SLUG}/sessions/${SESSION_ID}`,
        memberReflectionHref: `/clubs/${CLUB_SLUG}/app/sessions/${SESSION_ID}`,
      },
    });
  });
}

async function routeMemberNotifications(page: Page): Promise<{ readRequestIds: string[] }> {
  const readRequestIds: string[] = [];

  await page.unroute("**/api/bff/api/auth/me**");
  await page.route("**/api/bff/api/auth/me**", async (route) => {
    await json(route, 200, {
      authenticated: true,
      userId: "member-user",
      membershipId: "member-a",
      clubId: "club-a-id",
      email: "member@example.com",
      displayName: "E2E 멤버",
      accountName: "E2E 멤버",
      role: "MEMBER",
      membershipStatus: "ACTIVE",
      approvalState: "ACTIVE",
      currentMembership: {
        membershipId: "member-a",
        clubId: "club-a-id",
        clubSlug: CLUB_SLUG,
        displayName: "E2E 멤버",
        role: "MEMBER",
        membershipStatus: "ACTIVE",
        approvalState: "ACTIVE",
      },
      joinedClubs: [],
      recommendedAppEntryUrl: `/clubs/${CLUB_SLUG}/app`,
    });
  });
  await page.route("**/api/bff/api/me/notifications**", async (route) => {
    await json(route, 200, {
      unreadCount: 1,
      nextCursor: null,
      items: [
        {
          id: "notification-1",
          eventType: "FEEDBACK_DOCUMENT_PUBLISHED",
          title: "No.07 모임 기록이 준비되었습니다",
          body: "지난 모임의 기록과 피드백을 이어 볼 수 있습니다.",
          deepLinkPath: `/sessions/${SESSION_ID}`,
          readAt: null,
          createdAt: "2026-06-18T10:00:00Z",
        },
        {
          id: "notification-2",
          eventType: "FEEDBACK_DOCUMENT_PUBLISHED",
          title: "No.07 회고 다시 보기",
          body: "이미 읽은 지난 모임 기록과 피드백을 다시 확인합니다.",
          deepLinkPath: `/sessions/${SESSION_ID}`,
          readAt: "2026-06-18T10:05:00Z",
          createdAt: "2026-06-18T10:00:00Z",
        },
      ],
    });
  });
  await page.route("**/api/bff/api/me/notifications/*/read**", async (route) => {
    const match = new URL(route.request().url()).pathname.match(/\/notifications\/([^/]+)\/read$/);
    readRequestIds.push(match?.[1] ?? "unknown");
    await json(route, 200, {});
  });

  return { readRequestIds };
}

async function routeMemberReflectionSurfaces(page: Page): Promise<void> {
  await page.route("**/api/bff/api/notes/feed**", async (route) => {
    await json(route, 200, { items: [], nextCursor: null });
  });

  await page.route(`**/api/bff/api/archive/sessions/${SESSION_ID}**`, async (route) => {
    await json(route, 200, {
      sessionId: SESSION_ID,
      sessionNumber: 7,
      title: "7회차 모임 · E2E 책",
      bookTitle: "E2E 책",
      bookAuthor: "저자",
      bookImageUrl: null,
      date: "2026-06-18",
      state: "CLOSED",
      locationLabel: "온라인",
      attendance: 2,
      total: 2,
      myAttendanceStatus: "ATTENDED",
      isHost: false,
      publicSummary: "멤버가 다시 읽을 수 있는 기록입니다.",
      publicHighlights: [],
      clubQuestions: [],
      clubOneLiners: [],
      publicOneLiners: [],
      myQuestions: [],
      myCheckin: { readingProgress: 100 },
      myOneLineReview: null,
      myLongReview: null,
      feedbackDocument: {
        available: true,
        readable: true,
        lockedReason: null,
        title: "독서모임 7차 피드백",
        uploadedAt: "2026-06-18T10:00:00Z",
      },
    });
  });

  await page.route(`**/api/bff/api/sessions/${SESSION_ID}/feedback-document**`, async (route) => {
    await json(route, 200, {
      sessionId: SESSION_ID,
      sessionNumber: 7,
      title: "독서모임 7차 피드백",
      subtitle: "E2E 책",
      bookTitle: "E2E 책",
      date: "2026-06-18",
      fileName: "session-7-feedback.md",
      uploadedAt: "2026-06-18T10:00:00Z",
      metadata: [],
      observerNotes: ["공개-safe 피드백입니다."],
      participants: [],
    });
  });
}

async function routePublicRecords(page: Page): Promise<void> {
  await page.route(`**/api/bff/api/public/clubs/${CLUB_SLUG}`, async (route) => {
    await json(route, 200, {
      clubName: "읽는사이",
      tagline: "같이 읽는 모임",
      about: "공개 소개",
      stats: { sessions: 1, books: 1, members: 6 },
      recentSessions: [
        {
          sessionId: SESSION_ID,
          sessionNumber: 7,
          bookTitle: "E2E 책",
          bookAuthor: "저자",
          bookImageUrl: null,
          date: "2026-06-18",
          summary: "공개 가능한 요약입니다.",
          highlightCount: 2,
          oneLinerCount: 1,
        },
      ],
    });
  });
  await page.route(`**/api/bff/api/public/clubs/${CLUB_SLUG}/sessions/${SESSION_ID}`, async (route) => {
    await json(route, 200, {
      sessionId: SESSION_ID,
      sessionNumber: 7,
      bookTitle: "E2E 책",
      bookAuthor: "저자",
      bookImageUrl: null,
      date: "2026-06-18",
      summary: "공개 가능한 요약입니다.",
      highlights: [{ text: "남은 문장", sortOrder: 1, authorName: "독자A", authorShortName: "A" }],
      oneLiners: [{ authorName: "독자B", authorShortName: "B", text: "한줄평" }],
    });
  });
}

test("session closing flywheel links host member and public surfaces", async ({ page }, testInfo) => {
  await routeHostClosing(page);
  await page.goto(`/clubs/${CLUB_SLUG}/app/host/sessions/${SESSION_ID}/closing`);
  await expect(page.getByRole("heading", { name: "No.07 · E2E 책" })).toBeVisible();
  await expect(page.getByText("발행 완료")).toBeVisible();
  await expect(page.getByText("이번 회차 다음 조치")).toBeVisible();
  await expect(page.getByLabel("이번 회차 다음 조치").getByRole("link", { name: "공개 기록 확인" })).toHaveAttribute(
    "href",
    `/clubs/${CLUB_SLUG}/sessions/${SESSION_ID}`,
  );
  await expect(page.getByText("공개 사이트에서 제목과 발췌문, 작성자 표기를 확인해 주세요.")).toBeVisible();
  await expect(page.getByText("마감 단계")).toBeVisible();
  await expect(page.getByText("누가 읽을 수 있나요?")).toBeVisible();
  await expect(page.getByRole("heading", { name: "호스트 문서" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "멤버 회고" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "공개 기록" })).toBeVisible();
  const surfaceStatus = page.getByLabel("열람 범위별 상태");
  await expect(surfaceStatus.getByRole("link", { name: "호스트 문서 확인" })).toHaveAttribute(
    "href",
    `/clubs/${CLUB_SLUG}/app/host/sessions/${SESSION_ID}/edit`,
  );
  await expect(surfaceStatus.getByRole("link", { name: "멤버 회고 확인" })).toHaveAttribute("href", `/clubs/${CLUB_SLUG}/app/sessions/${SESSION_ID}`);
  await expect(surfaceStatus.getByRole("link", { name: "공개 기록 확인" })).toHaveAttribute("href", `/clubs/${CLUB_SLUG}/sessions/${SESSION_ID}`);
  await expect(page.getByText("마감 내역")).toBeVisible();
  await page.getByText("마감 내역", { exact: true }).click();
  await expect(page.getByText("최근 멤버 알림")).toBeVisible();
  await expect(page.getByText("member1@example.com")).toHaveCount(0);
  await expect(page.getByText("ADMIN_ROUTE")).toHaveCount(0);
  const screenshot = await page.screenshot({ path: testInfo.outputPath("session-closing-board.png"), fullPage: true });
  expect(screenshot.byteLength).toBeGreaterThan(10_000);

  const { readRequestIds } = await routeMemberNotifications(page);
  await routeMemberReflectionSurfaces(page);
  await page.goto(`/clubs/${CLUB_SLUG}/app/notifications`);

  await expect(page.getByText("새 알림 1개")).toBeVisible();
  await expect(page.getByText("Past session reflection")).toHaveCount(0);
  await expect(page.getByText("View record")).toHaveCount(0);

  const notificationRow = page.getByRole("link", {
    name: "읽지 않음 · No.07 모임 기록이 준비되었습니다 열기",
  });
  await expect(notificationRow).toBeVisible();
  await expect(notificationRow).toHaveAttribute("data-unread", "true");

  const desktopBodyBox = await page
    .locator(".rm-member-notifications-page__body")
    .boundingBox();
  const desktopRowBox = await notificationRow.boundingBox();
  expect(desktopBodyBox?.width).toBeLessThanOrEqual(880);
  expect(desktopRowBox?.height).toBeGreaterThanOrEqual(56);
  expect(desktopRowBox?.height).toBeLessThanOrEqual(96);

  await notificationRow.focus();
  await expect(notificationRow).toBeFocused();
  const desktopInboxScreenshot = await page.screenshot({
    path: testInfo.outputPath("member-notifications-desktop.png"),
    fullPage: true,
  });
  expect(desktopInboxScreenshot.byteLength).toBeGreaterThan(10_000);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(notificationRow).toBeVisible();
  const mobileRowBox = await notificationRow.boundingBox();
  expect(mobileRowBox?.width).toBeLessThanOrEqual(390);
  expect(mobileRowBox?.height).toBeGreaterThanOrEqual(56);

  const mobileInboxScreenshot = await page.screenshot({
    path: testInfo.outputPath("member-notifications-mobile.png"),
    fullPage: true,
  });
  expect(mobileInboxScreenshot.byteLength).toBeGreaterThan(10_000);

  await page.setViewportSize({ width: 320, height: 844 });
  const largeType = await page.addStyleTag({
    content: ".rm-member-notifications-list__content > span { font-size: 22px !important; }",
  });
  const content = notificationRow.locator(".rm-member-notifications-list__content");
  const title = content.locator(".rm-member-notifications-list__title");
  const meta = content.locator(".rm-member-notifications-list__meta");
  await expect(title).toBeVisible();
  const titleBox = (await title.boundingBox())!;
  const dateBox = (await meta.boundingBox())!;
  expect(titleBox.width).toBeCloseTo((await content.boundingBox())!.width, 0);
  expect(titleBox.y).toBeGreaterThanOrEqual(dateBox.y + dateBox.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await largeType.evaluate(style => { style.parentNode?.removeChild(style); });

  await page.setViewportSize({ width: 1280, height: 720 });
  await notificationRow.click();
  await expect(page).toHaveURL(new RegExp(`/clubs/${CLUB_SLUG}/app/sessions/${SESSION_ID}$`));
  await expect(page.getByRole("link", { name: "지난 모임 회고 돌아가기" })).toBeVisible();
  await expect(page.getByRole("link", { name: "피드백 보기" })).toBeVisible();
  await page.getByRole("link", { name: "피드백 보기" }).click();
  await expect(page).toHaveURL(new RegExp(`/clubs/${CLUB_SLUG}/app/feedback/${SESSION_ID}$`));
  await expect(page.getByRole("link", { name: "지난 모임 회고 돌아가기" })).toBeVisible();
  await page.getByRole("link", { name: "지난 모임 회고 돌아가기" }).click();
  await expect(page).toHaveURL(new RegExp(`/clubs/${CLUB_SLUG}/app/notifications$`));
  expect(readRequestIds).toEqual(["notification-1"]);

  const readReflectionRow = page.getByRole("link", {
    name: "No.07 회고 다시 보기 열기",
  });
  await expect(readReflectionRow).toHaveAttribute("data-unread", "false");
  await readReflectionRow.click();
  await expect(page).toHaveURL(new RegExp(`/clubs/${CLUB_SLUG}/app/sessions/${SESSION_ID}$`));
  await expect(page.getByRole("link", { name: "지난 모임 회고 돌아가기" })).toBeVisible();
  await page.getByRole("link", { name: "지난 모임 회고 돌아가기" }).click();
  await expect(page).toHaveURL(new RegExp(`/clubs/${CLUB_SLUG}/app/notifications$`));
  expect(readRequestIds).toEqual(["notification-1"]);

  await expect(page.getByText("member1@example.com")).toHaveCount(0);
  await expect(page.getByText("ADMIN_ROUTE")).toHaveCount(0);
  await expect(page.getByText("{\"")).toHaveCount(0);

  await routePublicRecords(page);
  await page.goto(`/clubs/${CLUB_SLUG}/records`);
  await expect(page.getByText("기록 준비됨")).toHaveCount(0);
  await expect(page.getByText("요약 중심 기록")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /E2E 책/ })).toBeVisible();
  await expect(page.getByText(/하이라이트|한줄평/)).toHaveCount(0);
  await expect(page.getByText("피드백 문서")).toHaveCount(0);
});

test("closing opens only this club and session's dispatch history", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await routeHostClosing(page);
  const requests: URL[] = [];
  await page.route("**/api/bff/api/host/notifications/manual/dispatches**", async (route) => {
    requests.push(new URL(route.request().url()));
    await json(route, 200, { items: [], nextCursor: null });
  });
  const closing = `/clubs/${CLUB_SLUG}/app/host/sessions/${SESSION_ID}/closing`;
  await page.goto(closing);
  await page.getByRole("link", { name: "멤버 알림 발송 내역" }).click();
  await expect(page).toHaveURL(new RegExp(closing + "[?]view=notifications$"));
  await expect(page.getByText("아직 수동 발송 기록이 없습니다.")).toBeVisible();
  expect(requests[0].searchParams.get("sessionId")).toBe(SESSION_ID);
  expect(requests[0].searchParams.get("clubSlug")).toBe(CLUB_SLUG);
  await expect(page.getByRole("button", { name: "알림 미리보기" })).toHaveCount(0);
  await page.getByRole("link", { name: "← 마감과 공개" }).click();
  await expect(page).toHaveURL(new RegExp(closing + "$"));
});

test("a malformed feedback document can be retried without showing a network failure", async ({ page }) => {
  await routeHostClosing(page);
  await routeMemberNotifications(page);
  await routeMemberReflectionSurfaces(page);
  await page.route(`**/api/bff/api/sessions/${SESSION_ID}/feedback-document**`, async (route) => {
    await route.fulfill({ status: 422 });
  }, { times: 1 });
  await page.goto(`/clubs/${CLUB_SLUG}/app/feedback/${SESSION_ID}`);
  await expect(page.getByRole("heading", { name: "피드백 문서 형식을 확인해야 해요." })).toBeVisible();
  await page.getByRole("button", { name: "다시 불러오기" }).click();
  await expect(page.getByRole("heading", { name: "피드백 문서 형식을 확인해야 해요." })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /독서모임 7차 피드백/ })).toBeVisible();
});
