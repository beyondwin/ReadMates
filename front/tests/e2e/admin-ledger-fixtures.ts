import type { Page, Route } from "@playwright/test";

// Shared response shapes for workflow tests and the populated reader gallery.
// The caller provides the authenticated role and the club list.
async function json(route: Route, status: number, body: unknown) {
  await route.fulfill({ status, json: body });
}

export async function routeNotificationPreview(page: Page, clubId = "club-1") {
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
          club: { clubId, slug: "reading-sai", name: "읽는사이" },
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
          club: { clubId, slug: "reading-sai", name: "읽는사이" },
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
}

export async function routeAiJobs(page: Page, clubId = "club-1") {
  await page.route("**/api/bff/api/admin/ai-generation/capabilities", (route) => route.fulfill({ json: { enabled: true } }));
  await page.route("**/api/bff/api/admin/ai-generation/summary**", async (route) => {
    const requestedWindow = new URL(route.request().url()).searchParams.get("window");
    const costTrend =
      requestedWindow === "7d"
        ? {
            window: "7d",
            currentCostUsd: "0.0000",
            priorCostUsd: "0.0000",
            currentJobCount: 0,
            priorJobCount: 0,
            deltaDirection: "NONE",
            availability: "NOT_ENOUGH_DATA",
          }
        : {
            window: "30d",
            currentCostUsd: "2.0000",
            priorCostUsd: "1.0000",
            currentJobCount: 5,
            priorJobCount: 4,
            deltaDirection: "UP",
            availability: "AVAILABLE",
          };
    await json(route, 200, {
      activeJobCount: 1,
      failedLast24h: 0,
      monthToDateCostEstimateUsd: "0.1200",
      failureCodes: [],
      providerCosts: [{ provider: "OPENAI", model: "gpt-model", costEstimateUsd: "0.1200" }],
      staleCandidateCount: 1,
      costTrend,
    });
  });

  await page.route("**/api/bff/api/admin/ai-generation/jobs", async (route) => {
    await json(route, 200, {
      items: [
        {
          jobId: "job-1",
          club: { clubId, slug: "reading-sai", name: "읽는사이" },
          session: { sessionId: "session-1", number: 7, bookTitle: "모순" },
          status: "RUNNING",
          stage: "GENERATING_SUMMARY",
          provider: "OPENAI",
          model: "gpt-model",
          errorCode: null,
          safeErrorMessage: null,
          costEstimateUsd: "0.1200",
          createdAt: "2026-05-18T00:00:00Z",
          lastUpdatedAt: "2026-05-18T00:01:00Z",
          expiresAt: "2026-05-18T06:00:00Z",
          staleCandidate: true,
          availableActions: ["FORCE_CANCEL"],
        },
        {
          jobId: "job-2",
          club: { clubId, slug: "reading-sai", name: "읽는사이" },
          session: { sessionId: "session-2", number: 8, bookTitle: "물고기는 존재하지 않는다" },
          status: "COMMIT_RETRY",
          stage: "READY",
          provider: "OPENAI",
          model: "gpt-model",
          errorCode: null,
          safeErrorMessage: null,
          costEstimateUsd: "0.1500",
          createdAt: "2026-05-18T00:00:00Z",
          lastUpdatedAt: "2026-05-18T00:02:00Z",
          expiresAt: "2026-05-18T06:00:00Z",
          staleCandidate: true,
          revision: 2,
          cleanupPending: true,
          availableActions: ["RETRY_COMMIT"],
        },
      ],
      nextCursor: null,
    });
  });
}

export async function routeSupportSearch(page: Page, subjectId = "support-1") {
  await page.route("**/api/bff/api/admin/support/search**", async (route) => json(route, 200, [{
    subjectId,
    displayName: "지원관리자",
    maskedEmail: "a***@example.com",
    kind: "PLATFORM_ADMIN",
    platformAdminRole: "SUPPORT",
    platformAdminStatus: "ACTIVE",
    clubMembershipSummary: [],
    grantEligible: true,
    grantBlockedReason: null,
  }]));
}

export async function routeAudit(page: Page, clubId = "club-1") {
  await page.route("**/api/bff/api/admin/audit/events**", async (route) => {
    await json(route, 200, {
      generatedAt: "2026-05-27T00:00:00Z",
      filters: { range: "7d" },
      summary: { visibleCount: 2, sourceUnavailableCount: 0, metadataUnavailableCount: 0, unavailableSources: [] },
      nextCursor: null,
      items: [
        {
          id: "platform_audit_events:event-1",
          occurredAt: "2026-05-27T00:01:00Z",
          sourceSlice: "S5",
          sourceTable: "platform_audit_events",
          actionCategory: "NOTIFICATION",
          actionType: "ADMIN_NOTIFICATION_REPLAY_CONFIRMED",
          outcome: "SUCCESS",
          actor: { userId: "platform-owner-user", role: "OWNER", displayLabel: "OWNER" },
          target: { clubId, userId: null, jobId: null, eventId: "preview-1", label: "Replay preview" },
          summary: "알림 재처리가 확정되었습니다.",
          safeMetadata: [{ label: "selectionHashPrefix", value: "aaaaaaaa", kind: "fingerprint" }],
          metadataState: "AVAILABLE",
        },
        {
          id: "platform_audit_events:event-2",
          occurredAt: "2026-05-27T00:00:00Z",
          sourceSlice: "S4",
          sourceTable: "platform_audit_events",
          actionCategory: "SUPPORT",
          actionType: "SUPPORT_ACCESS_GRANT_CREATED",
          outcome: "FAILED",
          actor: { userId: "platform-owner-user", role: "OWNER", displayLabel: "OWNER" },
          target: { clubId, userId: null, jobId: null, eventId: null, label: "사용자 숨김" },
          summary: "support grant가 생성되었습니다.",
          safeMetadata: [{ label: "scope", value: "METADATA_READ", kind: "code" }],
          metadataState: "AVAILABLE",
        },
      ],
    });
  });
}
