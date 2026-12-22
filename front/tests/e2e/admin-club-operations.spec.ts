import { expect, test, type Page, type Route } from "@playwright/test";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import type { PlatformAdminRole } from "@/features/platform-admin/api/platform-admin-contracts";
import { routeEmptyAdminOperations } from "./admin-operations-e2e-fixtures";

const CLUB_ID = "club-1";

function platformAdminAuth(role: PlatformAdminRole): AuthMeResponse {
  const email = `${role.toLowerCase()}@example.com`;
  return {
    authenticated: true,
    userId: `platform-${role.toLowerCase()}-user`,
    membershipId: null,
    clubId: null,
    email,
    displayName: `${role} admin`,
    accountName: `${role} admin`,
    role: null,
    membershipStatus: null,
    approvalState: "INACTIVE",
    currentMembership: null,
    joinedClubs: [],
    platformAdmin: { userId: `platform-${role.toLowerCase()}-user`, email, role },
    recommendedAppEntryUrl: "/admin",
  };
}

async function json(route: Route, status: number, body: unknown): Promise<void> {
  await route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
}

async function routePlatformAdminShell(page: Page): Promise<void> {
  await routeEmptyAdminOperations(page);
  await page.route("**/api/bff/api/auth/me**", async (route) => {
    await json(route, 200, platformAdminAuth("OWNER"));
  });
  await page.route("**/api/bff/api/admin/summary", async (route) => {
    await json(route, 200, {
      platformRole: "OWNER",
      activeClubCount: 1,
      domainActionRequiredCount: 0,
      domains: [],
      domainsRequiringAction: [],
    });
  });
  await page.route("**/api/bff/api/admin/clubs", async (route) => {
    await json(route, 200, {
      items: [
        {
          clubId: CLUB_ID,
          slug: "reading-sai",
          name: "읽는사이",
          tagline: "함께 읽는 클럽",
          about: "공개 소개",
          status: "ACTIVE",
          publicVisibility: "PUBLIC",
          domainCount: 1,
          domainActionRequiredCount: 0,
          firstHostOnboardingState: "ASSIGNED",
        },
      ],
    });
  });
  await page.route(`**/api/bff/api/admin/support-access-grants?clubId=${CLUB_ID}`, async (route) => {
    await json(route, 200, [{ id: "grant-1" }]);
  });
  await page.route(`**/api/bff/api/admin/clubs/${CLUB_ID}/operations`, async (route) => {
    await json(route, 200, {
      schema: "admin.club_operations_snapshot.v1",
      generatedAt: "2026-05-27T00:00:00Z",
      club: { clubId: CLUB_ID, slug: "reading-sai", name: "읽는사이", status: "ACTIVE", publicVisibility: "PUBLIC" },
      readiness: { state: "READY", blockingReasons: [], nextAction: null },
      memberActivity: { activeCount: 8, dormantCount: 1, pendingViewerCount: 2, hostCount: 1 },
      sessionProgress: { upcomingCount: 2, currentOpenCount: 1, closedCount: 5, publishedRecordCount: 4, incompleteRecordCount: 1 },
      notificationHealth: { pending: 1, failed: 1, dead: 0, lastSuccessAt: null, failureClusters: [], recentFailed7d: 4, priorFailed7d: 1 },
      aiUsage: { activeJobs: 0, failedRecentJobs: 1, staleCandidates: 0, costEstimateUsd: "0.1200", state: "HAS_ACTIVITY", priorFailedJobs7d: 0 },
      closingRisks: {
        incompleteCount: 2,
        blockedCount: 1,
        readyCount: 1,
        items: [
          {
            sessionId: "session-7",
            sessionNumber: 7,
            bookTitle: "페인트",
            meetingDate: "2026-06-18",
            overallState: "BLOCKED",
            primaryBlocker: "FEEDBACK_DOCUMENT_INVALID",
            hostClosingHref: "/clubs/reading-sai/app/host/sessions/session-7/closing",
          },
          {
            sessionId: "RAW_MEMBER_EMAIL_SENTINEL PRIVATE_DOMAIN_SENTINEL RAW_JSON_SENTINEL ADMIN_ROUTE_SENTINEL",
            sessionNumber: 8,
            bookTitle: "긴긴밤",
            meetingDate: "2026-06-25",
            overallState: "RAW_JSON_SENTINEL",
            primaryBlocker: "RAW_MEMBER_EMAIL_SENTINEL PRIVATE_DOMAIN_SENTINEL ADMIN_ROUTE_SENTINEL",
            hostClosingHref: "/clubs/reading-sai/app/host/sessions/session-8/closing",
          },
        ],
      },
      safeLinks: [
        { label: "Host app", href: "/clubs/reading-sai/app", kind: "HOST_ROUTE" },
        { label: "알림 운영", href: `/admin/notifications?clubId=${CLUB_ID}`, kind: "ADMIN_ROUTE" },
      ],
    });
  });
}

test("owner views aggregate club operations without host-owned commands", async ({ page }) => {
  await routePlatformAdminShell(page);

  await page.goto(`/admin/clubs/${CLUB_ID}`);

  await expect(page.getByRole("heading", { name: "읽는사이", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "읽는사이 운영 현황" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "마감 확인 필요" })).toBeVisible();
  await expect(page.getByText("미완료 2 · 차단 1 · 준비 1")).toBeVisible();
  await expect(page.getByText("No.07 · 페인트")).toBeHidden();
  await page.getByText("회차별 마감 사유 보기").click();
  await expect(page.getByText("No.07 · 페인트")).toBeVisible();
  await expect(page.getByText("2026-06-18")).toBeVisible();
  await expect(page.getByText("피드백 문서 확인 필요")).toBeVisible();
  await expect(page.getByRole("link", { name: "호스트 전용 마감 화면" })).toHaveCount(0);
  await expect(page.getByLabel("읽는사이 운영 현황").getByText("지원 권한")).toBeVisible();
  await page.getByText("알림 발송과 AI 사용량", { exact: true }).click();
  await expect(page.getByRole("link", { name: "발송 이력 보기" })).toHaveAttribute(
    "href",
    `/admin/notifications?clubId=${CLUB_ID}`,
  );
  await expect(page.getByText("알림 실패 (7일)")).toBeVisible();
  await expect(page.getByText(/지난 7일 대비/).first()).toBeVisible();
  await expect(
    page.getByText(/RAW_MEMBER_EMAIL_SENTINEL|PRIVATE_DOMAIN_SENTINEL|RAW_JSON_SENTINEL|ADMIN_ROUTE_SENTINEL/),
  ).toHaveCount(0);
  await expect(page.getByRole("button", { name: /참석 의사|출석|모임 편집|발행|모임 종료|알림 발송/ })).toHaveCount(0);
});

test("owner views club operations closing risks without mobile horizontal overflow", async ({ page }) => {
  await routePlatformAdminShell(page);
  await page.setViewportSize({ width: 390, height: 844 });

  await page.goto(`/admin/clubs/${CLUB_ID}`);
  await expect(page.getByRole("heading", { name: "마감 확인 필요" })).toBeVisible();
  await expect(page.getByText("No.07 · 페인트")).toBeHidden();
  await page.getByText("회차별 마감 사유 보기").click();
  await expect(page.getByText("No.07 · 페인트")).toBeVisible();

  const width = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(width.scrollWidth).toBeLessThanOrEqual(width.clientWidth);
});

test("a linked closing risk outside the club summary stays on the requested club and session", async ({ page }) => {
  await routePlatformAdminShell(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const risk = { sessionId: "session-6", sessionNumber: 6, bookTitle: "겨울의 정원", clubSlug: "reading-sai",
    meetingDate: "2026-06-11", overallState: "BLOCKED", primaryBlocker: "FEEDBACK_DOCUMENT_INVALID" };
  await page.route("**/api/bff/api/admin/today/closing-risks", (route) => json(route, 200, {
    items: [{ ...risk, clubId: "other", bookTitle: "다른 클럽" }, { ...risk, clubId: CLUB_ID }],
  }));
  await page.goto(`/admin/clubs/${CLUB_ID}?closingSession=session-6#club-closing`);
  const selected = page.getByRole("region", { name: "선택한 회차" });
  await expect(selected.getByText("No.06 · 겨울의 정원")).toBeVisible();
  await expect(selected.getByRole("link")).toHaveCount(0);
  await expect(page.getByText("다른 클럽")).toHaveCount(0);
  await page.reload();
  await expect(selected.getByText("No.06 · 겨울의 정원")).toBeVisible();
  await page.goto(`/admin/clubs/${CLUB_ID}?closingSession=not-listed#club-closing`);
  await expect(selected.getByText(/현재 목록에서 선택한 회차를 확인할 수 없어요/)).toBeVisible();
});
