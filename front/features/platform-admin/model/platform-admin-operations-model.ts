import type {
  AdminOperationAssigneeFilter,
  AdminOperationAssignment,
  AdminOperationCase,
  AdminOperationCaseFilter,
  AdminOperationCaseState,
  AdminOperationCasesResponse,
  AdminOperationSeverity,
  AdminOperationSourceFreshness,
  AdminOperationSourceStatus,
  AdminOperationSourceType,
  AdminOperationSummaryCode,
} from "@/features/platform-admin/api/platform-admin-operations-contracts";

const CASE_STATES: readonly AdminOperationCaseState[] = [
  "OPEN",
  "ACKNOWLEDGED",
  "SNOOZED",
  "RESOLVED",
];
const SEVERITIES: readonly AdminOperationSeverity[] = ["CRITICAL", "WARNING", "READY", "INFO"];
const SOURCE_TYPES: readonly AdminOperationSourceType[] = [
  "CLUB_READINESS",
  "NOTIFICATION",
  "AI_JOB",
  "CLOSING_RISK",
];
const ASSIGNEES: readonly AdminOperationAssigneeFilter[] = ["ME", "UNASSIGNED"];
const ASSIGNMENTS: readonly AdminOperationAssignment[] = ["ME", "OTHER", "UNASSIGNED"];

const SUMMARY_LABELS: Record<AdminOperationSummaryCode, AdminOperationSummaryLabel> = {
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

const RESOLVED_TITLES: Record<AdminOperationSummaryCode, string> = {
  CLUB_SETUP_REQUIRED: "클럽 설정 이력",
  CLUB_DOMAIN_ACTION_REQUIRED: "도메인 확인 이력",
  CLUB_READY_TO_PUBLISH: "클럽 공개 준비 이력",
  NOTIFICATION_DELIVERY_FAILURE: "알림 전달 실패 이력",
  NOTIFICATION_PLATFORM_BACKLOG: "알림 처리 지연 이력",
  AI_JOB_FAILED: "AI 작업 실패 이력",
  AI_JOB_STALE: "AI 작업 지연 이력",
  SESSION_CLOSING_BLOCKED: "회차 마감 이력",
};

const UNKNOWN_SUMMARY_LABEL: AdminOperationSummaryLabel = {
  title: "운영 상태 확인 필요",
  description: "안전한 운영 상세에서 상태를 확인하세요.",
};

const SEVERITY_LABELS: Record<AdminOperationSeverity, string> = {
  CRITICAL: "긴급",
  WARNING: "경고",
  READY: "준비",
  INFO: "정보",
};

const STATE_LABELS: Record<AdminOperationCaseState, string> = {
  OPEN: "미확인",
  ACKNOWLEDGED: "확인됨",
  SNOOZED: "보류됨",
  RESOLVED: "해결됨",
};

const SOURCE_LABELS: Record<AdminOperationSourceType, string> = {
  CLUB_READINESS: "클럽 준비",
  NOTIFICATION: "알림",
  AI_JOB: "AI 작업",
  CLOSING_RISK: "회차 마감",
};

const SOURCE_STATUS_LABELS: Record<AdminOperationSourceStatus, string> = {
  AVAILABLE: "정상",
  PARTIAL: "일부 확인 불가",
  UNAVAILABLE: "확인 불가",
  DISABLED: "비활성",
};

const SEOUL_TIME = new Intl.DateTimeFormat("ko-KR", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "Asia/Seoul",
});

export type AdminOperationsSearchState = {
  caseId: string | null;
  filter: AdminOperationCaseFilter;
};

export type AdminOperationSummaryLabel = {
  title: string;
  description: string;
};

export type AdminOperationCaseView = AdminOperationCase & {
  summary: AdminOperationSummaryLabel;
  severityLabel: string;
  stateLabel: string;
  sourceLabel: string;
  closingLabel?: string;
  closingNotice?: import("./closing-notification").ClosingNotice;
  returnState?: import("./closing-return").ClosingReturnState;
  impactLabel: string;
  ageLabel: string;
};

export type AdminOperationSourceFreshnessView = AdminOperationSourceFreshness & {
  sourceLabel: string;
  statusLabel: string;
  message: string;
  canRetry: boolean;
};

export type AdminOperationMobileSummary = {
  open: string;
  critical: string;
  assignedToMe: string;
  /** Present only when the server can count and filter unassigned cases. */
  unassigned?: string;
  snoozed: string;
  label: string;
};

export type AdminOperationsView = {
  generatedAt: string;
  generatedAtLabel: string;
  items: AdminOperationCaseView[];
  selectedCase: AdminOperationCaseView | null;
  selectedCaseId: string | null;
  selectionFellBack: boolean;
  sources: AdminOperationSourceFreshnessView[];
  mobileSummary: AdminOperationMobileSummary;
  countsUnknown: boolean;
  allSourcesAvailable: boolean;
  sourceStatusLabel: string;
  nextCursor: string | null;
};

export const unresolvedStates = ["OPEN", "ACKNOWLEDGED", "SNOOZED"] as const;
export type OperationsScope = "inbox" | "critical" | "unassigned" | "mine" | "snoozed" | "closing" | "history";

export function operationsScopeFilter(scope: OperationsScope): AdminOperationCaseFilter {
  switch (scope) {
    case "closing": return { states: unresolvedStates, sources: ["CLOSING_RISK"] };
    case "history": return { states: ["RESOLVED"] };
    case "snoozed": return { states: ["SNOOZED"] };
    case "critical": return { states: unresolvedStates, severities: ["CRITICAL"] };
    case "unassigned": return { states: unresolvedStates, assignee: "UNASSIGNED" };
    case "mine": return { states: unresolvedStates, assignee: "ME" };
    case "inbox": return { states: unresolvedStates };
  }
}

export function todaySearch(params: URLSearchParams): AdminOperationsSearchState {
  const search = parseAdminOperationsSearch(params);
  // Unscoped historic detail links and continuation cursors can include ended cases.
  if (search.caseId || search.filter.cursor || search.filter.states?.length) return search;
  return { ...search, filter: { ...search.filter, states: unresolvedStates } };
}

export function isOperationCaseId(value: string | null): value is string {
  return !!value && /^[a-zA-Z0-9_-]{1,100}$/.test(value);
}

export function parseAdminOperationsSearch(params: URLSearchParams): AdminOperationsSearchState {
  const states = parseAllowedList(params.get("state"), CASE_STATES);
  const severities = parseAllowedList(params.get("severity"), SEVERITIES);
  const sources = parseAllowedList(params.get("source"), SOURCE_TYPES);
  const assignee = parseAllowedValue(params.get("assignee"), ASSIGNEES);
  const cursor = nonBlank(params.get("cursor"));

  return {
    caseId: nonBlank(params.get("case")),
    filter: {
      ...(states.length > 0 ? { states } : {}),
      ...(severities.length > 0 ? { severities } : {}),
      ...(sources.length > 0 ? { sources } : {}),
      ...(assignee ? { assignee } : {}),
      ...(cursor ? { cursor } : {}),
    },
  };
}

export function serializeAdminOperationsSearch(state: AdminOperationsSearchState): URLSearchParams {
  const params = new URLSearchParams();
  const caseId = nonBlank(state.caseId);
  const states = allowlistedValues(state.filter.states, CASE_STATES);
  const severities = allowlistedValues(state.filter.severities, SEVERITIES);
  const sources = allowlistedValues(state.filter.sources, SOURCE_TYPES);
  const assignee = parseAllowedValue(state.filter.assignee ?? null, ASSIGNEES);
  const cursor = nonBlank(state.filter.cursor ?? null);

  if (caseId) params.set("case", caseId);
  setListParam(params, "state", states);
  setListParam(params, "severity", severities);
  setListParam(params, "source", sources);
  if (assignee) params.set("assignee", assignee.toLowerCase());
  if (cursor) params.set("cursor", cursor);
  return params;
}

/** An address for another administrator. The sender's list conditions could hide the case from them. */
export function operationCasePath(caseId: string): string | null {
  return isOperationCaseId(caseId)
    ? "/admin/today?" + serializeAdminOperationsSearch({ caseId, filter: {} }).toString()
    : null;
}

export function adminOperationSummaryLabel(code: string): AdminOperationSummaryLabel {
  if (Object.hasOwn(SUMMARY_LABELS, code)) {
    return SUMMARY_LABELS[code as AdminOperationSummaryCode];
  }
  return UNKNOWN_SUMMARY_LABEL;
}

export function hasSourceIssue(sources: AdminOperationSourceFreshnessView[]) {
  return sources.every((source) => source.status === "DISABLED") ||
    sources.some((source) => source.status !== "AVAILABLE" && source.status !== "DISABLED");
}

export type QueueCoverage = "complete" | "partial" | "unknown";

// A disabled source matters only when the filter asks for it, or nothing else is collected.
export function queueCoverage(
  sources: readonly AdminOperationSourceFreshnessView[],
  selected: readonly string[] = [],
): QueueCoverage {
  if (!sources.length) return "partial";
  const relevant = selected.length
    ? sources.filter((source) => selected.includes(source.sourceType))
    : sources.filter((source) => source.status !== "DISABLED");
  if (!relevant.some((source) => source.status === "AVAILABLE" || source.status === "PARTIAL")) return "unknown";
  return relevant.length >= selected.length && relevant.every((source) => source.status === "AVAILABLE")
    ? "complete" : "partial";
}

function summarizeSources(sources: AdminOperationSourceFreshnessView[]) {
  if (!sources.length) return "운영 정보 수집 상태 확인 불가";
  const disabled = sources.filter((source) => source.status === "DISABLED");
  if (disabled.length === sources.length) return "전체 신호 비활성";
  if (sources.every((source) => source.status === "DISABLED" || source.status === "UNAVAILABLE")) return "전체 신호 확인 불가";
  if (hasSourceIssue(sources)) return "일부 신호 확인 불가";
  if (!disabled.length) return "전체 신호 정상";
  return disabled.map(source => source.sourceLabel).join("·") + " 비활성";
}

export function buildAdminOperationsView(
  response: AdminOperationCasesResponse,
  requestedCaseId: string | null,
  now: Date = new Date(response.generatedAt),
): AdminOperationsView {
  const items = response.items
    .map((item) => buildCaseView(item, now))
    .sort(compareOperationCases);
  const requested = requestedCaseId
    ? items.find((item) => item.id === requestedCaseId) ?? null
    : null;
  const selectedCase = requested;
  const sources = response.sources.map(buildSourceFreshnessView);
  const allSourcesAvailable = sources.length > 0 && sources.every(source => source.status === "AVAILABLE");
  // Counts are global, so the current filter does not matter. Stored open cases remain countable without collection.
  const countsUnknown = response.counts.open === 0 && queueCoverage(sources) === "unknown";

  return {
    generatedAt: response.generatedAt,
    generatedAtLabel: formatOperationTime(response.generatedAt),
    items,
    selectedCase,
    selectedCaseId: selectedCase?.id ?? null,
    selectionFellBack: requestedCaseId !== null && requestedCaseId !== selectedCase?.id,
    sources,
    mobileSummary: buildMobileSummary(response, countsUnknown),
    countsUnknown,
    allSourcesAvailable,
    sourceStatusLabel: summarizeSources(sources),
    nextCursor: response.nextCursor,
  };
}

// Only the previously observed number is available after a meeting leaves scope.
export function closingCaseLabels(items: readonly AdminOperationCase[]) {
  const closing = items.filter(item => item.sourceType === "CLOSING_RISK");
  const occurrences = new Map<string, number>();
  const prefixes = new Set<string>();
  const collisions = new Set<string>();
  const key = (item: AdminOperationCase) => JSON.stringify([item.clubId, item.closingSessionNumber]);
  for (const item of closing) {
    const group = key(item);
    occurrences.set(group, (occurrences.get(group) ?? 0) + 1);
    const prefix = item.id.slice(0, 8);
    if (prefixes.has(prefix)) collisions.add(prefix);
    prefixes.add(prefix);
  }
  const labels = new Map<string, string>();
  for (const item of closing) {
    const number = item.closingSessionNumber;
    const known = number && Number.isSafeInteger(number) && number > 0 ? number + "회" : "";
    const prefix = item.id.slice(0, 8);
    const reference = "관리 번호 " + (collisions.has(prefix) ? item.id : prefix);
    labels.set(item.id, known && occurrences.get(key(item)) === 1 ? known : [known, reference].filter(Boolean).join(" · "));
  }
  return labels;
}

function buildCaseView(item: AdminOperationCase, now: Date): AdminOperationCaseView {
  return {
    ...item,
    assignment: ASSIGNMENTS.find((value) => value === item.assignment),
    source: observedSource(item.source),
    summary: caseSummary(item),
    severityLabel: SEVERITY_LABELS[item.severity] ?? "상태 확인",
    stateLabel: item.state === "RESOLVED" && item.outOfScope ? "대상 제외" : STATE_LABELS[item.state] ?? "상태 확인",
    sourceLabel: SOURCE_LABELS[item.sourceType] ?? "운영 신호",
    impactLabel: `영향 ${item.impactCount}건`,
    ageLabel: formatAge(item.firstObservedAt, now),
  };
}

function caseSummary(item: AdminOperationCase): AdminOperationSummaryLabel {
  if (item.state === "RESOLVED") {
    return {
      title: Object.hasOwn(RESOLVED_TITLES, item.summaryCode) ? RESOLVED_TITLES[item.summaryCode] : "운영 처리 이력",
      description: "처리 이력에서 해결 시점과 사유를 확인하세요.",
    };
  }
  const summary = adminOperationSummaryLabel(item.summaryCode);
  return !item.clubId && item.summaryCode === "NOTIFICATION_DELIVERY_FAILURE"
    ? { ...summary, description: "알림 전달 실패와 전송 지연, 재처리 결과를 확인하세요." }
    : summary;
}

function observedSource(source: AdminOperationSourceFreshness): AdminOperationSourceFreshness {
  if (source.status === "AVAILABLE" && (!source.authoritative || !source.lastSuccessfulAt ||
      !Number.isFinite(Date.parse(source.lastSuccessfulAt)) || !Number.isFinite(Date.parse(source.generatedAt)))) {
    return { ...source, status: "PARTIAL" };
  }
  return source;
}

// A partial batch also updates lastSuccessfulAt. It does not prove a complete recovery.
export function sourceObservation(source: AdminOperationSourceFreshness, format = formatObservationTime) {
  const {status, generatedAt, lastSuccessfulAt} = observedSource(source);
  const label = SOURCE_STATUS_LABELS[status] ?? "상태 확인 필요";
  if (status === "AVAILABLE") return label + " · " + format(generatedAt) + " 기준";
  if (status === "DISABLED") return label;
  return lastSuccessfulAt && Number.isFinite(Date.parse(lastSuccessfulAt))
    ? label + " · 최근 수집 " + format(lastSuccessfulAt)
    : label + " · 수집 시각 확인 불가";
}

function buildSourceFreshnessView(
  raw: AdminOperationSourceFreshness,
): AdminOperationSourceFreshnessView {
  const source = observedSource(raw);
  return {
    ...source,
    sourceLabel: SOURCE_LABELS[source.sourceType] ?? "운영 신호",
    statusLabel: SOURCE_STATUS_LABELS[source.status] ?? "상태 확인 필요",
    message: sourceObservation(source, formatOperationTime),
    canRetry: source.status === "UNAVAILABLE",
  };
}

function buildMobileSummary({ counts }: AdminOperationCasesResponse, countsUnknown: boolean): AdminOperationMobileSummary {
  const label = (name: string, count: number) => countsUnknown ? name : `${name} ${count}건`;
  const open = label("미해결", counts.open);
  const critical = label("긴급", counts.critical);
  const assignedToMe = label("내 담당", counts.assignedToMe);
  const snoozed = label("보류", counts.snoozed);
  const { unassigned: count } = counts;
  const unassigned = count !== undefined && Number.isSafeInteger(count) && count >= 0
    ? label("미배정", count) : undefined;
  return {
    open,
    critical,
    ...(unassigned ? { unassigned } : {}),
    assignedToMe,
    snoozed,
    label: [open, critical, unassigned, assignedToMe, snoozed].filter(Boolean).join(" · "),
  };
}

function compareOperationCases(a: AdminOperationCaseView, b: AdminOperationCaseView): number {
  return (
    Number(a.state === "RESOLVED") - Number(b.state === "RESOLVED") ||
    SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity) ||
    timestamp(a.firstObservedAt) - timestamp(b.firstObservedAt) ||
    a.id.localeCompare(b.id)
  );
}

function formatAge(value: string, now: Date): string {
  const observedAt = timestamp(value);
  const elapsedMilliseconds = now.getTime() - observedAt;
  if (!Number.isFinite(elapsedMilliseconds) || elapsedMilliseconds < 0) return "시간 확인 필요";
  const minutes = Math.floor(elapsedMilliseconds / 60_000);
  if (minutes < 1) return "방금";
  if (minutes < 60) return `${minutes}분 전`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}시간 전`;
  return `${Math.floor(hours / 24)}일 전`;
}

const OBSERVATION_TIME = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  dateStyle: "medium",
  timeStyle: "short",
  hourCycle: "h23",
});

export function formatObservationTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "시각 확인 필요" : OBSERVATION_TIME.format(date);
}

export function formatOperationTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "시각 확인 필요" : SEOUL_TIME.format(date);
}

function timestamp(value: string): number {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? Number.POSITIVE_INFINITY : parsed;
}

function parseAllowedList<T extends string>(value: string | null, allowed: readonly T[]): T[] {
  if (!value) return [];
  return allowlistedValues(value.split(","), allowed);
}

function allowlistedValues<T extends string>(values: readonly string[] | undefined, allowed: readonly T[]): T[] {
  const normalized = values?.map((value) => value.trim().toUpperCase()) ?? [];
  return [...new Set(normalized.filter((value): value is T => allowed.includes(value as T)))];
}

function parseAllowedValue<T extends string>(value: string | null, allowed: readonly T[]): T | undefined {
  const normalized = value?.trim().toUpperCase();
  return normalized && allowed.includes(normalized as T) ? (normalized as T) : undefined;
}

function setListParam(params: URLSearchParams, key: string, values: readonly string[]) {
  if (values.length > 0) params.set(key, values.map((value) => value.toLowerCase()).join(","));
}

function nonBlank(value: string | null): string | null {
  const normalized = value?.trim();
  return normalized ? normalized : null;
}

export type OperationHistoryEvent = {
  fromState: string | null;
  toState: string;
  action: string | null;
  reasonCode: string;
  occurredAt: string;
  caseVersion: number;
};

// Detail contains only recent events. Trace a continuous path back from the displayed version.
// SIGNAL_REOPENED also marks an expired snooze, which continues the same incident.
export function episodeElapsed(view: AdminOperationsView, history: readonly OperationHistoryEvent[]) {
  const item = view.selectedCase;
  if (!item || item.state === "RESOLVED" || item.resolvedAt || item.source.status !== "AVAILABLE") return null;
  const collected = view.sources.find((source) => source.sourceType === item.sourceType);
  if (collected?.status !== "AVAILABLE" || !collected.authoritative || !item.source.authoritative) return null;
  if (new Set(history.map((event) => event.caseVersion)).size !== history.length) return null;

  const snapshot = Date.parse(view.generatedAt);
  const first = Date.parse(item.firstObservedAt);
  if (!Number.isFinite(snapshot) || !Number.isFinite(first)) return null;
  let until = snapshot;
  let version = item.version;
  let state: string = item.state;
  for (const event of [...history].sort((a, b) => b.caseVersion - a.caseVersion)) {
    const at = Date.parse(event.occurredAt);
    if (event.caseVersion !== version || event.toState !== state || !Number.isFinite(at)) return null;
    if (at < first || at > until) return null;
    const { fromState, reasonCode } = event;
    if (state === "OPEN" && event.action === null && reasonCode === "SIGNAL_OPENED" && fromState === null) {
      return version === 0 && item.reopenCount === 0 ? formatElapsed(snapshot - at) : null;
    }
    if (state === "OPEN" && event.action === null && reasonCode === "SIGNAL_REOPENED" && fromState === "RESOLVED") {
      return version >= 2 && item.reopenCount > 0 ? formatElapsed(snapshot - at) : null;
    }
    if (!fromState || !continuesEpisode(event)) return null;
    state = fromState;
    until = at;
    version -= 1;
  }
  return null;
}

function continuesEpisode({ fromState, toState, reasonCode, action }: OperationHistoryEvent) {
  switch (reasonCode) {
    case "SIGNAL_REOPENED":
      return action === null && toState === "OPEN" && fromState === "SNOOZED";
    case "OPERATOR_SNOOZED":
      return action === "SNOOZE" && toState === "SNOOZED" && (fromState === "OPEN" || fromState === "ACKNOWLEDGED");
    case "OPERATOR_ACKNOWLEDGED":
      return action === "ACKNOWLEDGE" && toState === "ACKNOWLEDGED" && (fromState === "OPEN" || fromState === "SNOOZED");
    default:
      return false;
  }
}

function formatElapsed(milliseconds: number) {
  const minutes = Math.floor(milliseconds / 60_000);
  if (!minutes) return "1분 미만";
  if (minutes < 60) return minutes + "분";
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours + "시간" + (minutes % 60 ? " " + minutes % 60 + "분" : "");
  return Math.floor(hours / 24) + "일" + (hours % 24 ? " " + hours % 24 + "시간" : "");
}
