import { routeEmptyRecentChanges } from "./admin-operations-e2e-fixtures";
import { expect, test, type Route } from "@playwright/test";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";

const GENERATED_AT = "2026-08-04T10:00:00Z";

function platformAdminAuth(): AuthMeResponse {
  return {
    authenticated: true,
    userId: "platform-owner",
    membershipId: null,
    clubId: null,
    email: "owner@example.test",
    displayName: "OWNER admin",
    accountName: "OWNER admin",
    role: null,
    membershipStatus: null,
    approvalState: "INACTIVE",
    currentMembership: null,
    joinedClubs: [],
    platformAdmin: { userId: "platform-owner", email: "owner@example.test", role: "OWNER" },
    recommendedAppEntryUrl: "/admin",
  };
}

async function json(route: Route, status: number, body: unknown): Promise<void> {
  await route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
}

for (const width of [1360, 390, 320]) {
  test(`returns from club closing to the same case with its latest state at ${width}px`, async ({ page }) => {
    const clubId = "club-reading-room";
    const sessionId = "00000000-0000-4000-8000-000000000026";
    const hostClosingHref = `/clubs/reading-room/app/host/sessions/${sessionId}/closing`;
    const source = {
      sourceType: "CLOSING_RISK", status: "AVAILABLE", generatedAt: GENERATED_AT,
      lastSuccessfulAt: GENERATED_AT, authoritative: true,
    };
    const open = {
      id: "case-closing-risk", sourceType: "CLOSING_RISK", clubId, state: "OPEN", severity: "WARNING",
      summaryCode: "SESSION_CLOSING_BLOCKED", firstObservedAt: "2026-08-01T10:00:00Z", lastObservedAt: GENERATED_AT,
      snoozedUntil: null, resolvedAt: null, assignedToMe: true, reopenCount: 0, version: 2, impactCount: 1,
      detailHref: hostClosingHref, allowedActions: ["ACKNOWLEDGE", "SNOOZE", "RESOLVE"], source,
    };
    const risk = {
      sessionId, sessionNumber: 7, bookTitle: "페인트", meetingDate: "2026-08-01", overallState: "BLOCKED",
      primaryBlocker: "FEEDBACK_DOCUMENT_INVALID", hostClosingHref, ledgerState: "ACTIVE",
    };
    let resolved = false;

    await page.route("**/api/bff/api/auth/me**", (route) => json(route, 200, platformAdminAuth()));
    await page.route("**/api/bff/api/admin/summary", (route) => json(route, 200, {
      platformRole: "OWNER", activeClubCount: 1, domainActionRequiredCount: 0, domains: [], domainsRequiringAction: [],
    }));
    await routeEmptyRecentChanges(page);
    await page.route("**/api/bff/api/admin/clubs", (route) => json(route, 200, { items: [{
      clubId, slug: "reading-room", name: "골목 독서회", tagline: "책으로 만나는 이웃", about: "한 달에 한 권",
      status: "ACTIVE", publicVisibility: "PUBLIC", domainCount: 0, domainActionRequiredCount: 0,
      firstHostOnboardingState: "ASSIGNED",
    }] }));
    await page.route("**/api/bff/api/admin/support-access-grants**", (route) => json(route, 200, []));
    await page.route(`**/api/bff/api/admin/clubs/${clubId}/operations`, (route) => json(route, 200, {
      schema: "admin.club_operations_snapshot.v1", generatedAt: GENERATED_AT,
      club: { clubId, slug: "reading-room", name: "골목 독서회", status: "ACTIVE", publicVisibility: "PUBLIC" },
      readiness: { state: "READY", blockingReasons: [], nextAction: null },
      memberActivity: { activeCount: 8, dormantCount: 0, pendingViewerCount: 0, hostCount: 1 },
      sessionProgress: { upcomingCount: 0, currentOpenCount: 1, closedCount: 5, publishedRecordCount: 4, incompleteRecordCount: 1 },
      notificationHealth: { pending: 0, failed: 0, dead: 0, lastSuccessAt: null, failureClusters: [], recentFailed7d: 0, priorFailed7d: 0 },
      aiUsage: { activeJobs: 0, failedRecentJobs: 0, staleCandidates: 0, costEstimateUsd: "0.0000", state: "NO_RECENT_USAGE", priorFailedJobs7d: 0 },
      closingRisks: { incompleteCount: 1, blockedCount: 1, readyCount: 0, items: [risk] },
      safeLinks: [],
    }));
    await page.route("**/api/bff/api/admin/today/closing-risks?sessionId=*", (route) => json(route, 200, {
      schema: "admin.today_closing_risks.v1", generatedAt: GENERATED_AT,
      items: resolved ? [] : [{ ...risk, clubId, clubSlug: "reading-room", clubName: "골목 독서회" }],
    }));
    await page.route("**/api/bff/api/admin/operations/cases**", (route) => {
      const item = resolved ? { ...open, state: "RESOLVED", resolvedAt: GENERATED_AT, version: 3, allowedActions: [] } : open;
      return json(route, 200, new URL(route.request().url()).pathname.endsWith("/cases/" + open.id)
        ? { schema: "admin.operation_cases.v1", item, history: [] }
        : {
            schema: "admin.operation_cases.v1", generatedAt: GENERATED_AT, sources: [source], nextCursor: null,
            items: resolved ? [] : [open],
            counts: { open: resolved ? 0 : 1, critical: 0, assignedToMe: resolved ? 0 : 1, snoozed: 0 },
          });
    });

    const search = "?" + new URLSearchParams({ case: open.id, state: "open,acknowledged", source: "closing_risk" });
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/admin/today" + search);
    await expect(page.getByRole("heading", { name: "7회 · 페인트" })).toBeVisible();
    await page.getByRole("link", { name: "마감 운영에서 확인" }).click();

    await expect(page.getByRole("region", { name: "선택한 회차" })).toContainText("페인트");
    const back = page.getByRole("link", { name: "오늘의 운영 업무로 돌아가기" });
    await expect(back).toBeInViewport();
    expect((await back.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    resolved = true;
    // Arrival focuses the closing section, so the return is the next stop.
    await page.keyboard.press("Tab");
    await expect(back).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(page.getByText(/현재 목록에 없는 업무입니다/)).toBeVisible();
    await expect(page.getByRole("region", { name: "처리할 일 상세" })).toContainText("현재 상태 · 해결됨");
    expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe("/admin/today" + search);
    await expect(width > 600
      ? page.getByRole("link", { name: "마감 운영에서 확인" })
      : page.getByRole("button", { name: "목록으로" })).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test("owner without host membership sees the affected book and opens club operations",async ({ page }, testInfo) => {
  const source = {
    sourceType: "CLOSING_RISK",
    status: "AVAILABLE",
    generatedAt: GENERATED_AT,
    lastSuccessfulAt: GENERATED_AT,
    authoritative: true,
  } as const;
  const item = {
    id: "case-closing-risk",
    sourceType: "CLOSING_RISK",
    clubId: "club-reading-room",
    state: "OPEN",
    severity: "WARNING",
    summaryCode: "SESSION_CLOSING_BLOCKED",
    firstObservedAt: "2026-08-01T10:00:00Z",
    lastObservedAt: GENERATED_AT,
    snoozedUntil: null,
    resolvedAt: null,
    assignedToMe: true,
    reopenCount: 0,
    version: 2,
    impactCount: 1,
    detailHref: "/clubs/reading-room/app/host/sessions/00000000-0000-0000-0000-000000000026/closing",
    allowedActions: ["ACKNOWLEDGE", "SNOOZE", "RESOLVE"],
    source,
  };

  await page.route("**/api/bff/api/auth/me**", (route) => json(route, 200, platformAdminAuth()));
  await page.route("**/api/bff/api/admin/summary", (route) => json(route, 200, {
    platformRole: "OWNER",
    activeClubCount: 1,
    domainActionRequiredCount: 0,
    domains: [],
    domainsRequiringAction: [],
  }));
  await routeEmptyRecentChanges(page);
  await page.route("**/api/bff/api/admin/clubs", (route) => json(route, 200, { items: [{
    clubId: item.clubId, slug: "reading-room", name: "골목 독서회", tagline: "책으로 만나는 이웃",
    about: "한 달에 한 권", status: "ACTIVE", publicVisibility: "PUBLIC", domainCount: 1,
    domainActionRequiredCount: 0, firstHostOnboardingState: "ASSIGNED",
  }] }));
  const second = { ...item, id: "case-second", detailHref: item.detailHref.replace("026", "027") };
  const riskUrl = "**/api/bff/api/admin/today/closing-risks?sessionId=*";
  const requests: string[][] = [];
  await page.route(riskUrl, route => {
    const ids = new URL(route.request().url()).searchParams.get("sessionId")?.split(",") ?? [];
    requests.push(ids.sort());
    return json(route, 200, {
      items: [item, second].map((row, index) => ({
        sessionId: row.detailHref.split("/").at(-2), clubId: row.clubId, clubSlug: "reading-room",
        overallState: "BLOCKED", primaryBlocker: index ? "MEMBER_NOTIFICATION_REQUIRED" : "FEEDBACK_DOCUMENT_INVALID",
        hostClosingHref: row.detailHref, sessionNumber: index + 7, bookTitle: index ? "모모" : "페인트",
      })),
    });
  });
  await page.route("**/api/bff/api/admin/operations/cases**", (route) => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname.endsWith("/cases/case-closing-risk")) {
      return json(route, 200, {
        schema: "admin.operation_cases.v1",
        item,
        history: [{
          fromState: null,
          toState: "OPEN",
          action: null,
          reasonCode: "SIGNAL_OPENED",
          occurredAt: "2026-08-01T10:00:00Z",
          caseVersion: 1,
        }],
      });
    }
    return json(route, 200, {
      schema: "admin.operation_cases.v1",
      generatedAt: GENERATED_AT,
      counts: { open: 2, critical: 0, assignedToMe: 2, snoozed: 0 },
      sources: [source],
      items: [item, second],
      nextCursor: null,
    });
  });


  const unavailable = (route: Route) => json(route, 503, { code: "TEMPORARILY_UNAVAILABLE" });
  await page.route(riskUrl, unavailable);
  await page.goto("/admin/today?case=case-closing-risk");
  await expect(page.getByText("마감할 모임 정보를 불러오지 못했어요.")).toBeVisible();
  await expect(page.getByRole("region", { name: "처리할 일 목록" })).toBeVisible();
  await page.unroute(riskUrl, unavailable);
  await page.getByRole("button", { name: "마감 정보 다시 확인" }).click();

  await expect(page.getByRole("button", { name: /7회 · 페인트/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /8회 · 모모/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /8회 · 모모/ })).toContainText("멤버 알림 확인");
  await expect(page.getByRole("button", { name: /7회 · 페인트/ })).toContainText("피드백 문서 확인 필요");
  expect(requests).toEqual([[item.detailHref.split("/").at(-2), second.detailHref.split("/").at(-2)]]);
  await expect(page.getByRole("link", { name: "마감 운영에서 확인" })).toHaveAttribute(
    "href",
    "/admin/clubs/club-reading-room?closingSession=00000000-0000-0000-0000-000000000026#club-closing",
  );
  await page.setViewportSize({width:1360,height:900});
  await page.screenshot({path:testInfo.outputPath("admin-batch.png")});
  await expect(page.getByText("UNKNOWN_PRIVATE_BLOCKER_CODE")).toHaveCount(0);

  const excluded = {
    ...item, state: "RESOLVED", resolvedAt: GENERATED_AT, version: 3,
    allowedActions: [], outOfScope: true, clubSuspendedAtExclusion: true, closingSessionNumber: 26,
  };
  await page.route("**/api/bff/api/admin/operations/cases**", route => {
    const detail = new URL(route.request().url()).pathname.endsWith("/cases/case-closing-risk");
    return json(route, 200, detail ? {
      schema: "admin.operation_cases.v1", item: excluded, history: [{
        fromState: "OPEN", toState: "RESOLVED", action: null, reasonCode: "CLOSING_CLUB_SUSPENDED",
        occurredAt: GENERATED_AT, caseVersion: 3,
      }],
    } : {
      schema: "admin.operation_cases.v1", generatedAt: GENERATED_AT,
      counts: { open: 0, critical: 0, assignedToMe: 0, snoozed: 0 },
      sources: [source], items: [excluded], nextCursor: null,
    });
  });
  await page.reload();
  await expect(page.getByText("조회 1건 · 해결 0건 · 대상 제외 1건")).toBeVisible();
  await expect(page.getByText("제외 당시 클럽 정지 확인")).toBeVisible();
  await expect(page.getByRole("heading", { name: "26회 · 정지 당시 제외" })).toBeVisible();
  await expect(page.getByRole("link", { name:"클럽 상태 확인" })).toHaveAttribute(
    "href", "/admin/clubs/club-reading-room#club-overview",
  );
  await expect(page.getByRole("button", {name:"해결 확인"})).toHaveCount(0);
  await page.screenshot({path:testInfo.outputPath("excluded.png"), fullPage: true});
  await page.setViewportSize({width:320,height:740});
  await expect(page.getByText("현재 상태 · 대상 제외")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.screenshot({path:testInfo.outputPath("excluded-mobile.png"), fullPage: true});
});
