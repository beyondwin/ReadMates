import { expect, test, type Page, type Route } from "@playwright/test";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import type { PlatformAdminRole } from "@/features/platform-admin/api/platform-admin-contracts";
import { routeEmptyAdminOperations } from "./admin-operations-e2e-fixtures";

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
    platformAdmin: {
      userId: `platform-${role.toLowerCase()}-user`,
      email,
      role,
    },
    recommendedAppEntryUrl: "/admin",
  };
}

async function json(route: Route, status: number, body: unknown): Promise<void> {
  await route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
}

async function routePlatformAdminShell(page: Page, role: PlatformAdminRole): Promise<void> {
  await routeEmptyAdminOperations(page);
  await page.route("**/api/bff/api/auth/me**", async (route) => {
    await json(route, 200, platformAdminAuth(role));
  });
  await page.route("**/api/bff/api/admin/summary", async (route) => {
    await json(route, 200, {
      platformRole: role,
      activeClubCount: 1,
      domainActionRequiredCount: 0,
      domains: [],
      domainsRequiringAction: [],
    });
  });
  await page.route("**/api/bff/api/admin/clubs", async (route) => {
    await json(route, 200, { items: [] });
  });
}

async function routeNotifications(page: Page): Promise<void> {
  await page.route("**/api/bff/api/admin/notifications/snapshot", async (route) => {
    await json(route, 200, {
      generatedAt: "2026-05-27T00:00:00Z",
      outboxSummary: { pending: 3, active: 0, failed: 1, dead: 1, sentOrPublishedLast24h: 7 },
      deliverySummary: { pending: 1, active: 0, failed: 1, dead: 1, sentOrPublishedLast24h: 6 },
      relaySummary: { publishing: 0, sending: 0, stalePublishing: 1, staleSending: 0 },
      failureClusters: [{ safeErrorCode: "mailbox_unavailable", status: "DEAD", count: 2, latestAt: "2026-05-27T00:00:00Z" }],
      clubHealth: [],
      recentManualDispatches: [],
    });
  });
  await page.route("**/api/bff/api/admin/notifications/events**", async (route) => {
    await json(route, 200, {
      items: [
        {
          eventId: "event-1",
          club: { clubId: "club-1", slug: "reading-sai", name: "읽는사이" },
          eventType: "SESSION_REMINDER_DUE",
          source: "AUTOMATIC",
          status: "FAILED",
          attemptCount: 2,
          nextAttemptAt: null,
          createdAt: "2026-05-27T00:00:00Z",
          updatedAt: "2026-05-27T00:01:00Z",
          safeErrorCode: "mailbox_unavailable",
          manualDispatch: null,
        },
      ],
      nextCursor: null,
    });
  });
  await page.route("**/api/bff/api/admin/notifications/deliveries**", async (route) => {
    await json(route, 200, {
      items: [
        {
          deliveryId: "delivery-1",
          eventId: "event-1",
          club: { clubId: "club-1", slug: "reading-sai", name: "읽는사이" },
          channel: "EMAIL",
          status: "DEAD",
          maskedRecipient: "m***@example.com",
          attemptCount: 2,
          createdAt: "2026-05-27T00:00:00Z",
          updatedAt: "2026-05-27T00:01:00Z",
          safeErrorCode: "mailbox_unavailable",
        },
      ],
      nextCursor: null,
    });
  });
  await page.route("**/api/bff/api/admin/notifications/replay-preview", async (route) => {
    await json(route, 200, {
      previewId: "preview-1",
      selectionHash: "a".repeat(64),
      matchedCount: 2,
      excludedCount: 0,
      estimatedByStatus: { DEAD: 2 },
      warnings: [],
      expiresAt: new Date(Date.now() + 600000).toISOString(),
    });
  });
  await page.route("**/api/bff/api/admin/notifications/replay-outcome?**", route => json(route, 200, {
    confirmedAt: "2026-05-27T00:01:00Z", replayedCount: 2, skippedCount: 0,
    pending: 0, sending: 0, sent: 1, failed: 0, dead: 1, skipped: 0, unknown: 0,
  }));
  await page.route("**/api/bff/api/admin/notifications/replay-confirm", async (route) => {
    await json(route, 200, {
      replayedCount: 2,
      skippedCount: 0,
      selectionHash: "a".repeat(64),
    });
  });
}

test("owner operates admin notification ledgers and replay", async ({ page }) => {
  await routePlatformAdminShell(page, "OWNER");
  await routeNotifications(page);

  await page.goto("/admin/notifications?focus=outbox_backlog");

  await expect(page.getByRole("heading", { name: "알림 발송" })).toBeVisible();
  await expect(page.getByText(/발송 지연이 감지/)).toBeVisible();
  await expect(page.getByText("발송 대기")).toBeVisible();
  await expect(page.getByText(/읽는사이 · 모임 알림/)).toBeVisible();
  await expect(page.getByText(/m\*\*\*@example.com/)).toBeVisible();
  await expect(page.getByText("member1@example.com")).toHaveCount(0);

  await expect(page.getByRole("button", { name: "재처리 확정" })).toHaveCount(0);
  await page.getByRole("button", { name: "대상 확인" }).click();
  await expect(page.getByText(/대상 2건/)).toBeVisible();
  await expect(page.getByRole("button", { name: "재처리 확정" })).toBeDisabled();
  await page.getByLabel("처리 사유").fill("provider recovered");
  await expect(page.getByRole("button", { name: "재처리 확정" })).toBeEnabled();
  await page.getByRole("button", { name: "재처리 확정" }).click();
  const receipt = page.getByRole("region", { name: "재처리 결과 · 전체 클럽" });
  await expect(receipt.getByText(/접수 2건/)).toBeVisible();
  await expect(receipt.getByText("발송 완료", {exact:true})).toBeVisible();
  await expect(receipt.getByText("재시도 중단")).toBeVisible();
  await expect(receipt.getByText(/수신함 도착 여부/)).toBeVisible();
  await page.reload();
  await expect(receipt.getByText(/접수 2건/)).toBeVisible();
});

test("replay is scoped to the reviewed club and a failed request cannot be confirmed again", async ({ page }) => {
  await routePlatformAdminShell(page, "OWNER");
  await routeNotifications(page);
  await page.route("**/api/bff/api/admin/clubs", route => json(route, 200, { items: [
    {clubId: "club-1", name: "읽는사이"}, {clubId: "club-2", name: "저녁 독서"},
  ] }));
  await page.route("**/api/bff/api/admin/notifications/replay-confirm", route => json(route, 409, {}));
  await page.route("**/api/bff/api/admin/notifications/replay-outcome?**", route => json(route, 404, {}));
  await page.goto("/admin/notifications?clubId=club-1");
  const preview = page.getByRole("button", { name: "대상 확인" });
  const confirm = page.getByRole("button", { name: "재처리 확정" });
  await preview.click();
  await page.getByLabel("처리 사유").fill("복구 확인");
  await expect(confirm).toBeEnabled();
  await page.getByLabel("처리할 클럽").selectOption("club-2");
  await expect(page.getByLabel("처리 사유")).toHaveCount(0);
  await expect(confirm).toHaveCount(0);
  await preview.click();
  await expect(page.getByLabel("처리 사유")).toHaveValue("");
  await page.getByLabel("처리 사유").fill("전달 실패 확인");
  await confirm.click();
  await expect(page.getByText(/재처리 결과를 확인하지 못했습니다/)).toBeVisible();
  await expect(confirm).toHaveCount(0);
  await page.getByRole("button", { name: "결과 닫기" }).click();
  await expect(confirm).toHaveCount(0);
});

test("an expired replay preview is cleared and never sent", async ({page}) => {
  await routePlatformAdminShell(page, "OWNER");
  await routeNotifications(page);
  await page.route("**/api/bff/api/admin/notifications/replay-preview", route => json(route, 200, {
    previewId: "expired", matchedCount: 1, excludedCount: 0, warnings: [], expiresAt: new Date(0).toISOString(),
  }));
  await page.goto("/admin/notifications");
  await page.getByRole("button", {name: "대상 확인"}).click();
  await expect(page.getByText(/확인 시간이 지났습니다/)).toBeVisible();
  await expect(page.getByRole("button", {name: "재처리 확정"})).toHaveCount(0);
});

test("an interrupted confirmation recovers by reading the scoped receipt without a second send", async ({page}) => {
  await page.setViewportSize({width: 320, height: 700});
  await routePlatformAdminShell(page, "OPERATOR");
  await routeNotifications(page);
  await page.route("**/api/bff/api/admin/clubs", route => json(route, 200, {items: [{clubId: "club-1", name: "읽는사이"}]}));
  let posts = 0;
  await page.route("**/api/bff/api/admin/notifications/replay-confirm", route => {
    posts++;
    return route.abort();
  });
  let reads = 0;
  await page.route("**/api/bff/api/admin/notifications/replay-outcome?**", route => {
    expect(route.request().method()).toBe("GET");
    const params = new URL(route.request().url()).searchParams;
    expect(params.get("previewId")).toBe("preview-1");
    expect(params.get("clubId")).toBe("club-1");
    return ++reads === 1 ? json(route, 503, {}) : json(route, 200, {
      confirmedAt: "2026-05-27T00:01:00Z", replayedCount: 1, skippedCount: 1,
      pending: 0, sending: 0, sent: 0, failed: 0, dead: 0, skipped: 0, unknown: 1,
    });
  });
  await page.goto("/admin/notifications?clubId=club-1");
  await page.getByRole("button", {name: "대상 확인"}).click();
  await page.getByLabel("처리 사유").fill("메일 서비스 복구 확인");
  await page.getByRole("button", {name: "재처리 확정"}).click();
  await expect(page.getByText(/접수 여부를 조회/)).toBeVisible();
  await page.getByRole("button", {name: "결과 다시 확인"}).click();
  await expect(page.getByText(/접수 1건 · 확정 시 제외 1건/)).toBeVisible();
  await expect(page.getByText("미확인")).toBeVisible();
  await expect(page.getByText("발송 완료")).toHaveCount(0);
  await page.getByLabel("처리할 클럽").selectOption("");
  await expect(page.getByText("미확인")).toHaveCount(0);
  await expect(page).not.toHaveURL(/replay=/);
  expect(posts).toBe(1);
});
