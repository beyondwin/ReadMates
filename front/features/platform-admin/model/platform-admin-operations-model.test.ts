import { describe, expect, it } from "vitest";
import type {
  AdminOperationCase,
  AdminOperationCasesResponse,
  AdminOperationSummaryCode,
} from "@/features/platform-admin/api/platform-admin-operations-contracts";
import {
  adminOperationSummaryLabel,
  buildAdminOperationsView,
  closingCaseLabels,
  episodeElapsed,
  hasSourceIssue,
  operationsScopeFilter,
  parseAdminOperationsSearch,
  queueCoverage,
  operationCasePath,
  serializeAdminOperationsSearch,
  todaySearch,
} from "./platform-admin-operations-model";

const generatedAt = "2026-08-04T10:00:00Z";

function operationCase(overrides: Partial<AdminOperationCase> = {}): AdminOperationCase {
  const sourceType = overrides.sourceType ?? "NOTIFICATION";
  return {
    id: "case-notification",
    sourceType,
    clubId: "club-1",
    state: "OPEN",
    severity: "WARNING",
    summaryCode: "NOTIFICATION_DELIVERY_FAILURE",
    firstObservedAt: "2026-08-04T08:00:00Z",
    lastObservedAt: "2026-08-04T09:55:00Z",
    snoozedUntil: null,
    resolvedAt: null,
    assignedToMe: false,
    reopenCount: 0,
    version: 3,
    impactCount: 2,
    detailHref: "/admin/notifications",
    allowedActions: ["ACKNOWLEDGE", "SNOOZE", "RESOLVE"],
    source: {
      sourceType,
      status: "AVAILABLE",
      generatedAt,
      lastSuccessfulAt: generatedAt,
      authoritative: true,
    },
    ...overrides,
  };
}

function response(overrides: Partial<AdminOperationCasesResponse> = {}): AdminOperationCasesResponse {
  return {
    schema: "admin.operation_cases.v1",
    generatedAt,
    counts: { open: 2, critical: 1, assignedToMe: 1, snoozed: 1 },
    sources: [operationCase().source],
    items: [operationCase()],
    nextCursor: null,
    ...overrides,
  };
}

describe("platform admin operations model", () => {
  it("round-trips case state severity source assignee and cursor filters", () => {
    const parsed = parseAdminOperationsSearch(
      new URLSearchParams(
        "case=case-notification&state=open%2Cacknowledged&severity=critical%2Cwarning&source=notification%2Cai_job&assignee=me&cursor=opaque%2B%2F%3Dcursor",
      ),
    );

    expect(parsed).toEqual({
      caseId: "case-notification",
      filter: {
        states: ["OPEN", "ACKNOWLEDGED"],
        severities: ["CRITICAL", "WARNING"],
        sources: ["NOTIFICATION", "AI_JOB"],
        assignee: "ME",
        cursor: "opaque+/=cursor",
      },
    });
    expect(serializeAdminOperationsSearch(parsed).toString()).toBe(
      "case=case-notification&state=open%2Cacknowledged&severity=critical%2Cwarning&source=notification%2Cai_job&assignee=me&cursor=opaque%2B%2F%3Dcursor",
    );
  });

  it("drops unknown URL values instead of forwarding them to the API", () => {
    const parsed = parseAdminOperationsSearch(
      new URLSearchParams(
        "case=&state=open%2Cdeleted&severity=critical%2Csecret&source=notification%2Cprovider_raw&assignee=anyone&cursor=",
      ),
    );

    expect(parsed).toEqual({
      caseId: null,
      filter: {
        states: ["OPEN"],
        severities: ["CRITICAL"],
        sources: ["NOTIFICATION"],
      },
    });
    expect(serializeAdminOperationsSearch(parsed).toString()).toBe(
      "state=open&severity=critical&source=notification",
    );
  });

  it("links to one valid case without a list condition", () => {
    const path = operationCasePath("case-notification");
    expect(path).toBe("/admin/today?case=case-notification");
    expect(todaySearch(new URL(path!, "https://app.example.test").searchParams))
      .toEqual({ caseId: "case-notification", filter: {} });
    for (const invalid of ["", " ", "case notification", "case&cursor=next", "case#top", "../clubs", "a".repeat(101)]) {
      expect(operationCasePath(invalid)).toBeNull();
    }
  });

  it("never substitutes another case when the requested case is missing", () => {
    const originalItems = [
      operationCase({ id: "case-info", severity: "INFO", firstObservedAt: "2026-08-04T06:00:00Z" }),
      operationCase({ id: "case-warning", severity: "WARNING", firstObservedAt: "2026-08-04T07:00:00Z" }),
    ];
    const originalOrder = originalItems.map((item) => item.id);

    const requested = buildAdminOperationsView(
      response({ items: originalItems }),
      "case-info",
      new Date(generatedAt),
    );
    const fallback = buildAdminOperationsView(
      response({ items: originalItems }),
      "case-not-visible",
      new Date(generatedAt),
    );

    expect(requested.selectedCase?.id).toBe("case-info");
    expect(fallback.selectedCase).toBeNull();
    expect(fallback.selectionFellBack).toBe(true);
    expect(buildAdminOperationsView(response({items: originalItems}), null).selectedCaseId).toBeNull();
    expect(originalItems.map((item) => item.id)).toEqual(originalOrder);
  });

  it("labels every summary code without showing unknown raw code", () => {
    const expected: Record<AdminOperationSummaryCode, { title: string; description: string }> = {
      CLUB_SETUP_REQUIRED: {
        title: "클럽 설정이 필요합니다",
        description: "공개 전 필수 조건을 확인하세요.",
      },
      CLUB_DOMAIN_ACTION_REQUIRED: {
        title: "도메인 확인이 필요합니다",
        description: "연결 상태를 확인하세요.",
      },
      CLUB_READY_TO_PUBLISH: {
        title: "클럽이 공개 준비를 마쳤습니다",
        description: "클럽 상세에서 조건을 검토하세요.",
      },
      NOTIFICATION_DELIVERY_FAILURE: {
        title: "알림 전달 실패·재처리 확인",
        description: "이 클럽의 전달 실패와 전송 지연, 재처리 결과를 확인하세요.",
      },
      NOTIFICATION_PLATFORM_BACKLOG: {
        title: "알림 처리 지연이 감지되었습니다",
        description: "발행 대기열에서 중단되거나 지연된 공지를 확인하세요.",
      },
      AI_JOB_FAILED: {
        title: "AI 작업이 실패했습니다",
        description: "안전한 작업 정보만 확인합니다.",
      },
      AI_JOB_STALE: {
        title: "AI 작업 갱신이 지연되고 있습니다",
        description: "작업 상태를 확인하세요.",
      },
      SESSION_CLOSING_BLOCKED: {
        title: "회차 마감이 완료되지 않았습니다",
        description: "호스트 전용 마감 화면을 확인하세요.",
      },
    };

    for (const [code, label] of Object.entries(expected)) {
      expect(adminOperationSummaryLabel(code)).toEqual(label);
    }

    const unknown = adminOperationSummaryLabel("PROVIDER_RAW_FAILURE");
    expect(unknown).toEqual({
      title: "운영 상태 확인 필요",
      description: "안전한 운영 상세에서 상태를 확인하세요.",
    });
    expect(JSON.stringify(unknown)).not.toContain("PROVIDER_RAW_FAILURE");
  });

  it("keeps resolved cases below open work even if they were critical", () => {
    const view = buildAdminOperationsView(response({ items: [
      operationCase({ id: "resolved", state: "RESOLVED", severity: "CRITICAL" }),
      operationCase({ id: "open" }),
    ] }), null);
    expect(view.items.map(({ id }) => id)).toEqual(["open", "resolved"]);
    expect(view.items[1].summary.title).toBe("알림 전달 실패 이력");
  });

  it("sorts critical before warning before ready before info and then by age", () => {
    const items = [
      operationCase({ id: "info-old", severity: "INFO", firstObservedAt: "2026-08-01T00:00:00Z" }),
      operationCase({ id: "warning-new", severity: "WARNING", firstObservedAt: "2026-08-04T09:00:00Z" }),
      operationCase({ id: "critical-new", severity: "CRITICAL", firstObservedAt: "2026-08-04T09:30:00Z" }),
      operationCase({ id: "ready-old", severity: "READY", firstObservedAt: "2026-08-02T00:00:00Z" }),
      operationCase({ id: "critical-old", severity: "CRITICAL", firstObservedAt: "2026-08-03T00:00:00Z" }),
    ];

    const view = buildAdminOperationsView(response({ items }), null, new Date(generatedAt));

    expect(view.items.map((item) => item.id)).toEqual([
      "critical-old",
      "critical-new",
      "warning-new",
      "ready-old",
      "info-old",
    ]);
    expect(view.items[0]?.severityLabel).toBe("긴급");
    expect(view.items[0]?.ageLabel).toBe("1일 전");
  });

  it("uses a safe age fallback for an invalid observed timestamp", () => {
    const view = buildAdminOperationsView(
      response({ items: [operationCase({ firstObservedAt: "not-a-timestamp" })] }),
      null,
      new Date(generatedAt),
    );

    expect(view.items[0]?.ageLabel).toBe("시간 확인 필요");
  });

  it("builds mobile counts and source freshness messages", () => {
    const view = buildAdminOperationsView(
      response({
        sources: [
          {
            sourceType: "NOTIFICATION",
            status: "AVAILABLE",
            generatedAt,
            lastSuccessfulAt: generatedAt,
            authoritative: true,
          },
          {
            sourceType: "AI_JOB",
            status: "UNAVAILABLE",
            generatedAt,
            lastSuccessfulAt: "2026-08-04T09:30:00Z",
            authoritative: false,
          },
          {
            sourceType: "CLOSING_RISK",
            status: "DISABLED",
            generatedAt,
            lastSuccessfulAt: null,
            authoritative: false,
          },
        ],
      }),
      null,
      new Date(generatedAt),
    );

    expect(view.mobileSummary).toEqual({
      open: "미해결 2건",
      critical: "긴급 1건",
      assignedToMe: "내 담당 1건",
      snoozed: "보류 1건",
      label: "미해결 2건 · 긴급 1건 · 내 담당 1건 · 보류 1건",
    });
    expect(view.sources.map(({ sourceType, message, canRetry }) => ({ sourceType, message, canRetry }))).toEqual([
      { sourceType: "NOTIFICATION", message: "정상 · 19:00 기준", canRetry: false },
      { sourceType: "AI_JOB", message: "확인 불가 · 최근 수집 18:30", canRetry: true },
      { sourceType: "CLOSING_RISK", message: "비활성", canRetry: false },
    ]);
  });
});

it("distinguishes disabled collection from failed and missing sources", () => {
  const available = operationCase().source;
  const disabled = {...available, sourceType:"AI_JOB" as const, status:"DISABLED" as const, authoritative:false};
  const status = (sources: AdminOperationCasesResponse["sources"]) =>
    buildAdminOperationsView(response({sources}),null).sourceStatusLabel;
  expect(status([available,disabled])).toBe("AI 작업 비활성");
  expect(status([disabled])).toBe("전체 신호 비활성");
  const incomplete = (sources: AdminOperationCasesResponse["sources"]) =>
    hasSourceIssue(buildAdminOperationsView(response({ sources }), null).sources);
  expect(incomplete([disabled])).toBe(true);
  expect(incomplete([])).toBe(true);
  expect(incomplete([available, disabled])).toBe(false);
  expect(status([])).toBe("운영 정보 수집 상태 확인 불가");
  expect(status([disabled,{...available,status:"PARTIAL"}])).toBe("일부 신호 확인 불가");
});

it("judges an empty queue only by the sources that the current filter depends on", () => {
  const available = operationCase().source;
  const ai = { ...available, sourceType: "AI_JOB" as const };
  const coverage = (sources: AdminOperationCasesResponse["sources"], selected: string[] = []) =>
    queueCoverage(buildAdminOperationsView(response({ sources }), null).sources, selected);
  const failed = { ...ai, status: "UNAVAILABLE" as const, authoritative: false };
  const disabled = { ...ai, status: "DISABLED" as const, authoritative: false };

  expect(coverage([available, ai])).toBe("complete");
  expect(coverage([available, disabled])).toBe("complete");
  expect(coverage([available, failed])).toBe("partial");
  expect(coverage([available, { ...ai, status: "PARTIAL" }])).toBe("partial");
  expect(coverage([])).toBe("partial");
  expect(coverage([failed])).toBe("unknown");
  expect(coverage([disabled])).toBe("unknown");

  expect(coverage([available, failed], ["NOTIFICATION"])).toBe("complete");
  expect(coverage([available, failed], ["AI_JOB"])).toBe("unknown");
  expect(coverage([available, disabled], ["AI_JOB"])).toBe("unknown");
  expect(coverage([available, disabled], ["NOTIFICATION", "AI_JOB"])).toBe("partial");
  expect(coverage([available], ["CLOSING_RISK"])).toBe("unknown");
});

it("does not call a complete collection failure a partial one", () => {
  const available = operationCase().source;
  const failed = { ...available, status: "UNAVAILABLE" as const, authoritative: false };
  const disabled = { ...available, sourceType: "AI_JOB" as const, status: "DISABLED" as const, authoritative: false };
  const status = (sources: AdminOperationCasesResponse["sources"]) =>
    buildAdminOperationsView(response({ sources }), null).sourceStatusLabel;
  expect(status([failed, disabled])).toBe("전체 신호 확인 불가");
  expect(status([failed, { ...available, sourceType: "AI_JOB" }])).toBe("일부 신호 확인 불가");
});

it("does not present an uncollected total as a confirmed zero", () => {
  const available = operationCase().source;
  const ai = { ...available, sourceType: "AI_JOB" as const };
  const failed = { ...available, status: "UNAVAILABLE" as const, authoritative: false };
  const disabled = { ...ai, status: "DISABLED" as const, authoritative: false };
  const zero = { open: 0, critical: 0, assignedToMe: 0, snoozed: 0 };
  const view = (sources: AdminOperationCasesResponse["sources"], counts = zero) =>
    buildAdminOperationsView(response({ sources, counts, items: [] }), null);

  for (const sources of [[failed], [failed, { ...failed, sourceType: "AI_JOB" as const }], [failed, disabled], [disabled]]) {
    expect(view(sources).countsUnknown).toBe(true);
    expect(view(sources).mobileSummary).toEqual({
      open: "미해결", critical: "긴급", assignedToMe: "내 담당", snoozed: "보류",
      label: "미해결 · 긴급 · 내 담당 · 보류",
    });
  }

  for (const sources of [[available, ai], [available, disabled], [failed, ai], [{ ...available, status: "PARTIAL" as const }]]) {
    expect(view(sources).countsUnknown).toBe(false);
    expect(view(sources).mobileSummary.label).toBe("미해결 0건 · 긴급 0건 · 내 담당 0건 · 보류 0건");
  }

  const stored = view([failed], { open: 3, critical: 1, assignedToMe: 0, snoozed: 1 });
  expect(stored.countsUnknown).toBe(false);
  expect(stored.mobileSummary.label).toBe("미해결 3건 · 긴급 1건 · 내 담당 0건 · 보류 1건");
});

describe("platform case assignment", () => {
  const counts = { open: 3, critical: 1, assignedToMe: 1, snoozed: 0 };
  const failed = { ...operationCase().source, status: "UNAVAILABLE" as const, authoritative: false };

  it("reads and writes the unassigned filter within unresolved work", () => {
    const filter = operationsScopeFilter("unassigned");
    expect(filter).toEqual({ states: ["OPEN", "ACKNOWLEDGED", "SNOOZED"], assignee: "UNASSIGNED" });
    const params = serializeAdminOperationsSearch({ caseId: null, filter });
    expect(params.get("assignee")).toBe("unassigned");
    expect(parseAdminOperationsSearch(params)).toEqual({ caseId: null, filter });
  });

  it("separates a confirmed zero, an unknown count and a server without the count", () => {
    const summary = (overrides: Partial<AdminOperationCasesResponse>) =>
      buildAdminOperationsView(response(overrides), null).mobileSummary;

    const counted = summary({ counts: { ...counts, unassigned: 2 } });
    expect(counted.unassigned).toBe("미배정 2건");
    expect(counted.label).toBe("미해결 3건 · 긴급 1건 · 미배정 2건 · 내 담당 1건 · 보류 0건");
    expect(summary({ counts: { ...counts, unassigned: 0 } }).unassigned).toBe("미배정 0건");
    expect(summary({ counts: { ...counts, unassigned: 2 }, sources: [failed] }).unassigned).toBe("미배정 2건");

    const zero = { open: 0, critical: 0, assignedToMe: 0, snoozed: 0, unassigned: 0 };
    expect(summary({ counts: zero, sources: [failed], items: [] }).unassigned).toBe("미배정");

    for (const unassigned of [undefined, null, -1, 1.5, "2"]) {
      const unsupported = summary({ counts: { ...counts, unassigned: unassigned as never } });
      expect(unsupported.unassigned).toBeUndefined();
      expect(unsupported.label).not.toContain("미배정");
    }
  });

  it("passes on a known assignment and never guesses a missing or unknown one", () => {
    const assignment = (overrides: Partial<AdminOperationCase>) =>
      buildAdminOperationsView(response({ items: [operationCase(overrides)] }), null).items[0].assignment;
    for (const value of ["ME", "OTHER", "UNASSIGNED"] as const) expect(assignment({ assignment: value })).toBe(value);
    expect(assignment({ assignedToMe: false })).toBeUndefined();
    expect(assignment({ assignedToMe: true })).toBeUndefined();
    expect(assignment({ assignment: "TEAM" as never })).toBeUndefined();
  });
});

it("points a delivery failure to a club only when the case belongs to one", () => {
  const description = (overrides: Partial<AdminOperationCase>) =>
    buildAdminOperationsView(response({ items: [operationCase(overrides)] }), null).items[0].summary.description;
  expect(description({ clubId: "club-1" })).toBe("이 클럽의 전달 실패와 전송 지연, 재처리 결과를 확인하세요.");
  expect(description({ clubId: null })).toBe("알림 전달 실패와 전송 지연, 재처리 결과를 확인하세요.");
  expect(description({ clubId: null, state: "RESOLVED" })).toBe("처리 이력에서 해결 시점과 사유를 확인하세요.");
});

it("does not report an incomplete or undated observation as a healthy collection", () => {
  const source = operationCase().source;
  for (const missing of [{authoritative:false}, {lastSuccessfulAt:null}, {generatedAt:"not a time"}]) {
    const view = buildAdminOperationsView(response({sources:[{...source, ...missing}]}), null);
    expect(view.allSourcesAvailable).toBe(false);
    expect(view.sourceStatusLabel).toBe("일부 신호 확인 불가");
    expect(view.sources[0].message).not.toContain("정상 ·");
  }
  const view = buildAdminOperationsView(response({sources:[{...source,status:"PARTIAL",authoritative:false}]}), null);
  expect(view.sources[0].message).toContain("최근 수집");
  expect(view.sources[0].message).not.toContain("마지막 정상");
});

it("uses the server snapshot and never translates an invalid or future observation into 방금", () => {
  const list = buildAdminOperationsView(response(), null);
  expect(list.items[0].ageLabel).toBe("2시간 전");
  const invalid = buildAdminOperationsView(response({generatedAt:"invalid"}),null);
  expect(invalid.items[0].ageLabel).toBe("시간 확인 필요");
  const future = buildAdminOperationsView(response({items:[operationCase({firstObservedAt:"2027-01-01"})]}),null);
  expect(future.items[0].ageLabel).toBe("시간 확인 필요");
});

describe("current operation episode", () => {
  const opened = {
    fromState: null, toState: "OPEN", reasonCode: "SIGNAL_OPENED", action: null,
    occurredAt: "2026-08-04T08:00:00Z", caseVersion: 0,
  };
  const snoozed = {
    fromState: "OPEN", toState: "SNOOZED", reasonCode: "OPERATOR_SNOOZED", action: "SNOOZE",
    occurredAt: "2026-08-04T08:15:00Z", caseVersion: 1,
  };
  const reopened = {
    fromState: "RESOLVED", toState: "OPEN", reasonCode: "SIGNAL_REOPENED", action: null,
    occurredAt: "2026-08-04T09:45:00Z", caseVersion: 2,
  };
  const acknowledged = {
    fromState: "OPEN", toState: "ACKNOWLEDGED", reasonCode: "OPERATOR_ACKNOWLEDGED", action: "ACKNOWLEDGE",
    occurredAt: "2026-08-04T09:50:00Z", caseVersion: 3,
  };
  const active = { state: "ACKNOWLEDGED" as const, reopenCount: 1, version: 3 };
  const view = (overrides: Partial<AdminOperationCase> = {}, snapshot: Partial<AdminOperationCasesResponse> = {}) =>
    buildAdminOperationsView(response({ items: [operationCase({ version: 0, ...overrides })], ...snapshot }), "case-notification");

  it("uses the latest confirmed recurrence and includes time spent snoozed", () => {
    expect(episodeElapsed(view(), [opened])).toBe("2시간");
    expect(episodeElapsed(view(active), [acknowledged, reopened, opened])).toBe("15분");
    const expired = { ...reopened, fromState: "SNOOZED" };
    const afterExpiry = view({ version: 2 });
    expect(episodeElapsed(afterExpiry, [snoozed, opened, expired])).toBe("2시간");
    expect(episodeElapsed(afterExpiry, [expired, snoozed])).toBeNull();
    expect(episodeElapsed(view({ version: 1, state: "SNOOZED" }), [snoozed, opened])).toBe("2시간");
  });

  it("uses only server times and reports whole days, hours or minutes", () => {
    const elapsed = (at: string) => episodeElapsed(view({}, { generatedAt: at }), [opened]);
    expect(elapsed("2026-08-04T08:00:58Z")).toBe("1분 미만");
    expect(elapsed("2026-08-04T11:02:00Z")).toBe("3시간 2분");
    expect(elapsed("2026-08-05T08:00:00Z")).toBe("1일");
    expect(elapsed("2026-08-06T11:00:00Z")).toBe("2일 3시간");
  });

  it("omits a duration if the sequence is missing, ambiguous, stale or inconsistent", () => {
    for (const history of [
      [], [acknowledged], [reopened], [acknowledged, reopened, reopened],
      [acknowledged, opened], [acknowledged, { ...reopened, occurredAt: "invalid" }],
      [acknowledged, { ...reopened, occurredAt: "2026-08-04T09:59:00Z" }],
      [acknowledged, { ...reopened, toState: "RESOLVED" }],
      [acknowledged, { ...reopened, reasonCode: "UNKNOWN" }],
      [acknowledged, { ...reopened, action: "SNOOZE" }],
      [acknowledged, { ...reopened, occurredAt: "2026-08-03T09:59:00Z" }],
      [{ ...acknowledged, occurredAt: "2026-08-04T10:00:01Z" }, reopened],
    ]) expect(episodeElapsed(view(active), history)).toBeNull();
    expect(episodeElapsed(view({ reopenCount: 1 }), [opened])).toBeNull();
    expect(episodeElapsed(view({ state: "RESOLVED" }), [opened])).toBeNull();
    expect(episodeElapsed(view({}, { generatedAt: "invalid" }), [opened])).toBeNull();
    expect(episodeElapsed(view({}, { sources: [] }), [opened])).toBeNull();
    expect(episodeElapsed(view({ source: { ...operationCase().source, status: "PARTIAL" } }), [opened])).toBeNull();
  });
});

describe("closing case identity when the book is no longer available", () => {
  it("distinguishes repeated numbers and legacy rows with colliding management id prefixes", () => {
    const row = (id: string, closingSessionNumber: number | null, clubId = "one") =>
      operationCase({ id, sourceType: "CLOSING_RISK", clubId, state: "RESOLVED", closingSessionNumber });
    const labels = closingCaseLabels([
      row("00000000-abcd-1", 7), row("00000000-abcd-2", 7), row("three", 8), row("four", 7, "other"),
      row("00000000-abcd-3", null), row("00000000-abcd-4", 0), operationCase(),
    ]);
    expect(labels.get("three")).toBe("8회");
    expect(labels.get("four")).toBe("7회");
    expect(labels.get("00000000-abcd-1")).toContain("7회 · 관리 번호");
    expect(labels.get("00000000-abcd-3")).toMatch(/^관리 번호/);
    expect(new Set(labels.values()).size).toBe(6);
    expect(labels.has("case-notification")).toBe(false);
  });
});
