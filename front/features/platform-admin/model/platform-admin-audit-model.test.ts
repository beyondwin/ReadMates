import { describe, expect, it } from "vitest";
import {
  adminAuditFiltersFromSearchParams,
  adminAuditSearchFromFilters,
  aiOpsDrilldownForAuditItem,
  buildAdminAuditOperationSummary,
  labelAdminAuditOutcome,
  adminAuditTitle,
  shouldShowAdminAuditDetailValue,
} from "./platform-admin-audit-model";
import type { AdminAuditLedgerItem } from "./platform-admin-audit-model";

describe("platform-admin-audit-model", () => {
  it("defaults to 7d range and drops unknown enum values", () => {
    const filters = adminAuditFiltersFromSearchParams(new URLSearchParams("range=invalid&sourceSlice=S5&outcome=FAILED"));

    expect(filters).toEqual({
      range: "7d",
      sourceSlice: "S5",
      outcome: "FAILED",
    });
  });

  it("serializes only meaningful filter values", () => {
    const search = adminAuditSearchFromFilters({ range: "30d", clubId: "club-1", actorRole: null, sourceSlice: "S4" });

    expect(search.toString()).toBe("range=30d&clubId=club-1&sourceSlice=S4");
  });

  it("labels outcomes for ledger chips", () => {
    expect(labelAdminAuditOutcome("SUCCESS")).toBe("성공");
    expect(labelAdminAuditOutcome("PREPARED")).toBe("준비됨");
  });

  it("suppresses unsafe metadata values in defensive UI helpers", () => {
    expect(shouldShowAdminAuditDetailValue("rawJson", "{\"secret\":\"value\"}")).toBe(false);
    expect(shouldShowAdminAuditDetailValue("scope", "METADATA_READ")).toBe(true);
  });
});

function auditItem(overrides: Partial<AdminAuditLedgerItem> = {}): AdminAuditLedgerItem {
  return {
    id: "platform_audit_events:event-ai",
    occurredAt: "2026-05-31T00:00:00Z",
    sourceSlice: "S6",
    sourceTable: "platform_audit_events",
    actionCategory: "AI_OPS",
    actionType: "ADMIN_AI_OPS_RETRY_COMMIT",
    outcome: "SUCCESS",
    actor: { userId: "admin-1", role: "OWNER", displayLabel: "OWNER" },
    target: { clubId: "club-1", userId: null, jobId: "job-1", eventId: null, label: "AI job" },
    summary: "AI 커밋 재시도를 실행했습니다.",
    safeMetadata: [],
    metadataState: "AVAILABLE",
    ...overrides,
  };
}

describe("aiOpsDrilldownForAuditItem", () => {
  it("returns an ai-ops clubId path for an AI_OPS item with a club target", () => {
    expect(aiOpsDrilldownForAuditItem(auditItem())).toBe("/admin/ai-ops?clubId=club-1");
  });

  it("returns null when the action category is not AI_OPS", () => {
    expect(aiOpsDrilldownForAuditItem(auditItem({ actionCategory: "NOTIFICATION" }))).toBeNull();
  });

  it("returns null when the AI_OPS item has no club target", () => {
    expect(
      aiOpsDrilldownForAuditItem(
        auditItem({ target: { clubId: null, userId: null, jobId: "job-1", eventId: null, label: "AI job" } }),
      ),
    ).toBeNull();
  });
});

describe("buildAdminAuditOperationSummary", () => {
  it("marks failed and denied events as review-needed", () => {
    expect(buildAdminAuditOperationSummary(auditItem({ outcome: "FAILED" }))).toMatchObject({
      state: "NEEDS_REVIEW",
      label: "확인 필요",
      nextHref: "/admin/ai-ops?clubId=club-1",
    });

    expect(buildAdminAuditOperationSummary(auditItem({ outcome: "DENIED", actionCategory: "SUPPORT" }))).toMatchObject(
      {
        state: "NEEDS_REVIEW",
        label: "확인 필요",
        nextHref: null,
      },
    );
  });

  it("marks unavailable metadata as limited detail", () => {
    expect(buildAdminAuditOperationSummary(auditItem({ metadataState: "UNAVAILABLE" }))).toEqual({
      state: "LIMITED_DETAIL",
      label: "세부 정보 제한",
      detail: "공개 범위가 제한되었거나 원본 기록을 불러올 수 없어 세부 정보를 표시하지 않습니다.",
      nextHref: "/admin/ai-ops?clubId=club-1",
      nextLabel: "AI 작업에서 보기",
    });
  });

  it("surfaces AI 작업 drilldown as follow-up when the event succeeded", () => {
    expect(buildAdminAuditOperationSummary(auditItem())).toEqual({
      state: "FOLLOW_UP_AVAILABLE",
      label: "후속 화면 있음",
      detail: "AI 운영 화면에서 같은 클럽 범위로 이어서 확인할 수 있습니다.",
      nextHref: "/admin/ai-ops?clubId=club-1",
      nextLabel: "AI 작업에서 보기",
    });
  });

  it("marks safe successful events as recorded evidence", () => {
    expect(
      buildAdminAuditOperationSummary(
        auditItem({
          actionCategory: "SUPPORT",
          sourceSlice: "S4",
          target: { clubId: "club-1", userId: null, jobId: null, eventId: null, label: "사용자 숨김" },
          safeMetadata: [{ label: "scope", value: "HOST_SUPPORT_READ", kind: "code" }],
        }),
      ),
    ).toEqual({
      state: "RECORDED",
      label: "기록 보존",
      detail: "지원 권한 처리 내역과 세부 정보를 기록했습니다.",
      nextHref: null,
      nextLabel: null,
    });
  });
});

it.each(["FAILED", "DENIED", "UNKNOWN", "PREPARED", "SUCCESS"] as const)(
  "keeps the grant action separate from its %s result",
  outcome => {
    expect(adminAuditTitle({
      actionType: "SUPPORT_ACCESS_GRANT_CREATED", outcome, safeMetadata: [], summary: "support grant가 생성되었습니다.",
    })).toBe("지원 권한 발급");
  },
);

it("never describes a failed replay as confirmed", () => {
  expect(adminAuditTitle({
    actionType: "ADMIN_NOTIFICATION_REPLAY_CONFIRMED", outcome: "FAILED", safeMetadata: [], summary: "알림 재처리가 확정되었습니다.",
  })).toBe("알림 재처리");
});

it.each([
  ["ACCEPTED", "메일 서비스 수락 확인"],
  ["REJECTED", "메일 서비스 최종 거절 확인"],
  ["REOPEN", "메일 대조 정정 · 다시 보류"],
  ["UNKNOWN", "보류 메일 대조"],
])("distinguishes %s in mail audit rows before opening the detail", (value, title) => {
  const item = auditItem({
    actionType: "ADMIN_MAIL_RECONCILED", actionCategory: "NOTIFICATION",
    safeMetadata: [{ label: "decision", value, kind: "status" }],
  });
  expect(adminAuditTitle(item)).toBe(title);
  expect(adminAuditTitle({ ...item, outcome: "DENIED" })).toBe("보류 메일 대조");
});
