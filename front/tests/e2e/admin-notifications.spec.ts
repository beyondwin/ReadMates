import { routeNotificationPreview } from "./admin-ledger-fixtures";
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
  await routeNotificationPreview(page);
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
  const reviewed = page.getByRole("group", { name: "재처리 대상 확인" });
  await expect(reviewed).toBeFocused();
  await expect(reviewed.getByText(/대상 2건/)).toBeVisible();
  await page.getByRole("button", { name: "검토 취소" }).click();
  await expect(page.getByRole("button", { name: "대상 확인" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(reviewed).toBeFocused();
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

test("a selected dispatch never falls back to replaying the whole club on an older server", async ({ page }) => {
  await routePlatformAdminShell(page, "OWNER");
  await routeNotifications(page);
  await page.route("**/api/bff/api/admin/clubs", route => json(route, 200, {
    items: [{ clubId: "club-1", slug: "reading-sai", name: "읽는사이" }],
  }));
  let broad = 0;
  let selected = 0;
  await page.route("**/api/bff/api/admin/notifications/replay-preview", route => {
    broad++;
    return route.abort();
  });
  await page.route("**/api/bff/api/admin/notifications/event-replay-preview", route => {
    selected++;
    expect(route.request().postDataJSON()).toEqual({ clubId: "club-1", eventId: "event-1" });
    return json(route, 404, {});
  });
  await page.goto("/admin/notifications");
  await page.getByRole("button", { name: "이 요청만 보기" }).first().click();
  await expect(page).toHaveURL(/clubId=club-1&eventId=event-1/);
  await page.getByRole("button", { name: "대상 확인" }).click();
  await expect(page.getByRole("alert")).toContainText("이 요청의 대상");
  await expect(page.getByRole("button", { name: "재처리 확정" })).toHaveCount(0);
  expect(selected).toBe(1);
  expect(broad).toBe(0);
  await page.goto("/admin/notifications?eventId=event-1");
  await expect(page.getByRole("alert")).toContainText("발송 요청");
  await expect(page.getByRole("button", { name: "대상 확인" })).toBeDisabled();
});

test("closing inspection cannot broaden a stopped-only recovery on an older server", async ({ page }) => {
  await routePlatformAdminShell(page, "OWNER");
  await routeNotifications(page);
  await page.route("**/api/bff/api/admin/clubs", route => json(route, 200, {
    items: [{ clubId: "club-1", slug: "reading-sai", name: "읽는사이" }],
  }));
  const attempts: string[] = [];
  await page.route("**/api/bff/api/admin/notifications/*replay-preview", route => {
    attempts.push(new URL(route.request().url()).pathname.split("/").at(-1)!);
    expect(route.request().postDataJSON()).toEqual({ clubId: "club-1", eventId: "event-1" });
    return json(route, 404, {});
  });
  const url = "/admin/notifications?clubId=club-1&eventId=event-1&review=";
  for (const mode of ["inspect", "stopped&review=inspect", "unsupported"]) {
    await page.goto(url + mode);
    await expect(page.getByText(/전달 내역만 확인/)).toBeVisible();
    await expect(page.getByRole("button", { name: "대상 확인" })).toHaveCount(0);
  }
  await page.goto(url + "stopped");
  await expect(page.getByRole("heading", { name: /중단된 메일만 다시 보내기/ })).toBeVisible();
  await page.getByRole("button", { name: "대상 확인" }).click();
  await expect(page.getByRole("alert")).toContainText("이 요청의 대상");
  await expect(page.getByRole("button", { name: "재처리 확정" })).toHaveCount(0);
  expect(attempts).toEqual(["stopped-event-replay-preview"]);
});

test("held queue rejects a legacy unfiltered page and recovers without offering replay", async ({ page }) => {
  await routePlatformAdminShell(page, "OWNER");
  await routeNotifications(page);
  await page.setViewportSize({ width: 320, height: 820 });
  await page.goto("/admin/notifications");
  const request = page.waitForRequest(req => {
    const url = new URL(req.url());
    return url.pathname.endsWith("/notifications/deliveries") && url.searchParams.has("heldOnly");
  });
  await page.getByRole("button", { name: "대조 대기 메일" }).click();
  const params = new URL((await request).url()).searchParams;
  expect(params.get("heldOnly")).toBe("true");
  expect(params.get("status")).toBe("DEAD");
  expect(params.get("channel")).toBe("EMAIL");
  await expect(page.getByText(/보류 메일을 구분할 수 없습니다/)).toBeVisible();
  await expect(page.getByText("m***@example.com", { exact: false })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "대상 확인" })).toHaveCount(0);
  await page.route("**/api/bff/api/admin/notifications/deliveries**", route =>
    json(route, 200, { items: [], nextCursor: null }));
  await page.getByRole("button", { name: "대조 대기 다시 시도" }).click();
  await expect(page.getByText("대조를 기다리는 메일이 없습니다.")).toBeVisible();
  await expect(page.getByText(/보류 메일을 구분할 수 없습니다/)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("waiting list checks delivery evidence and stays scoped when returning from a request", async ({ page }) => {
  await routePlatformAdminShell(page, "OWNER");
  await routeNotifications(page);
  await page.route("**/api/bff/api/admin/clubs", route => json(route, 200, {
    items: [{ clubId: "club-1", slug: "reading-sai", name: "읽는사이" }],
  }));
  await page.setViewportSize({ width: 320, height: 860 });
  await page.goto("/admin/notifications");
  await page.getByRole("button", { name: "전달 시작 대기", exact: true }).click();
  await expect(page.getByText(/전달 대기 요청을 구분할 수 없습니다/)).toBeVisible();
  await expect(page.getByRole("button", { name: "이 요청만 보기" })).toHaveCount(0);

  const waiting = {
    eventId: "waiting-1", source: "MANUAL", eventType: "FEEDBACK_DOCUMENT_PUBLISHED", status: "PUBLISHED",
    club: { clubId: "club-1", slug: "reading-sai", name: "읽는사이" }, attemptCount: 1,
    waitingSeconds: 125, createdAt: "2026-05-27T00:00:00Z", updatedAt: "2026-05-27T00:00:00Z",
  };
  const listRequests: URL[] = [];
  await page.route("**/api/bff/api/admin/notifications/events**", route => {
    const url = new URL(route.request().url());
    if (!url.searchParams.has("eventId")) listRequests.push(url);
    return json(route, 200, { items: [waiting], nextCursor: null });
  });
  await page.route("**/api/bff/api/admin/notifications/deliveries**", route =>
    json(route, 200, { items: [], nextCursor: null }));
  await page.getByRole("button", { name: "전달을 기다리는 요청 다시 시도" }).click();
  await expect(page.getByText("전달 지연 · 2분 경과")).toBeVisible();
  await page.getByRole("button", { name: "이 요청만 보기" }).click();
  await expect(page.getByRole("region", { name: "선택한 발송 요청" })).toContainText("전달 지연");
  await expect(page.getByRole("button", { name: "대상 확인" })).toHaveCount(0);
  await page.getByRole("button", { name: "목록으로 돌아가기" }).click();
  await expect(page.getByRole("button", { name: "전달 시작 대기", pressed: true })).toBeVisible();
  await expect.poll(() => listRequests.at(-1)?.searchParams.get("clubId")).toBe("club-1");
  expect(listRequests.every(url => url.searchParams.get("waitingOnly") === "true")).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
