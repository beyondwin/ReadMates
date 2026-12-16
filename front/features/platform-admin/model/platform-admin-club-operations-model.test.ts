import { describe, expect, it } from "vitest";
import {
  aiFailureDelta,
  closingRiskAgeLabel,
  blockerNextAction,
  notificationFailureDelta,
  type AdminClubOperationsSnapshot,
} from "./platform-admin-club-operations-model";

function snapshot(overrides: Partial<AdminClubOperationsSnapshot> = {}): AdminClubOperationsSnapshot {
  return {
    schema: "admin.club_operations_snapshot.v1",
    generatedAt: "2026-05-30T00:00:00Z",
    club: { clubId: "c1", slug: "alpha", name: "Alpha", status: "ACTIVE", publicVisibility: "PUBLIC" },
    readiness: { state: "READY", blockingReasons: [], nextAction: null },
    memberActivity: { activeCount: 0, dormantCount: 0, pendingViewerCount: 0, hostCount: 0 },
    sessionProgress: { upcomingCount: 0, currentOpenCount: 0, closedCount: 0, publishedRecordCount: 0, incompleteRecordCount: 0 },
    notificationHealth: { pending: 0, failed: 0, dead: 0, lastSuccessAt: null, failureClusters: [], recentFailed7d: 0, priorFailed7d: 0 },
    aiUsage: { activeJobs: 0, failedRecentJobs: 0, staleCandidates: 0, costEstimateUsd: "0.0000", state: "NO_RECENT_USAGE", priorFailedJobs7d: 0 },
    safeLinks: [],
    ...overrides,
  };
}

describe("club operations trend helpers", () => {
  it("computes a rising notification delta", () => {
    const s = snapshot({ notificationHealth: { pending: 0, failed: 0, dead: 0, lastSuccessAt: null, failureClusters: [], recentFailed7d: 5, priorFailed7d: 2 } });
    expect(notificationFailureDelta(s)).toBe(3);
  });

  it("computes a falling ai delta as negative", () => {
    const s = snapshot({ aiUsage: { activeJobs: 0, failedRecentJobs: 1, staleCandidates: 0, costEstimateUsd: "0.0000", state: "HAS_ACTIVITY", priorFailedJobs7d: 4 } });
    expect(aiFailureDelta(s)).toBe(-3);
  });

  it("returns zero delta when both windows are empty", () => {
    expect(notificationFailureDelta(snapshot())).toBe(0);
    expect(aiFailureDelta(snapshot())).toBe(0);
  });

  it("maps known blocker codes to club detail sections", () => {
    expect(blockerNextAction("HOST_REQUIRED")).toEqual({ label: "첫 호스트 상태", href: "#club-setup", kind: "ADMIN_ROUTE" });
    expect(blockerNextAction("DOMAIN_ACTION_REQUIRED")?.href).toBe("#club-domains");
    expect(blockerNextAction("CLUB_NOT_ACTIVE")?.label).toBe("클럽 상태 확인");
  });

  it("returns null for an unknown blocker code", () => {
    expect(blockerNextAction("MYSTERY_CODE")).toBeNull();
  });
});

it("reports calendar days since first detection only for tracked active risks", () => {
  const observed = { firstDetectedAt: "2026-06-18T00:00:00Z", ledgerState: "ACTIVE", ageDays: 3 };
  expect(closingRiskAgeLabel(observed)).toBe("최초 감지 후 3일");
  expect(closingRiskAgeLabel({ ...observed, ageDays: 0 })).toBe("최초 감지 당일");
  for (const missing of [
    { ledgerState: "UNTRACKED" }, { ledgerState: "RESOLVED" }, { firstDetectedAt: null },
    { firstDetectedAt: "invalid" }, { ageDays: null }, { ageDays: -1 }, { ageDays: 2.5 },
  ]) {
    expect(closingRiskAgeLabel({ ...observed, ...missing })).toBeNull();
  }
});
