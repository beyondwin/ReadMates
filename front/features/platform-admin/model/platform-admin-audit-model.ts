import {
  EMPTY_AI_OPS_FILTER,
  aiOpsPathFromFilter,
} from "@/features/platform-admin/model/platform-admin-ai-ops-model";

export type AdminAuditRange = "24h" | "7d" | "30d" | "90d";
export type AdminAuditSourceSlice = "S3" | "S4" | "S5" | "S6" | "PLATFORM" | "CLUB";
export type AdminAuditActionCategory =
  | "NOTIFICATION"
  | "SUPPORT"
  | "CLUB_LIFECYCLE"
  | "AI_OPS"
  | "AUTH_SECURITY"
  | "PLATFORM_ADMIN";
export type AdminAuditActorRole = "OWNER" | "OPERATOR" | "SUPPORT" | "HOST" | "MEMBER" | "SYSTEM" | "UNKNOWN";
export type AdminAuditOutcome = "SUCCESS" | "FAILED" | "DENIED" | "PREPARED" | "UNKNOWN";
export type AdminAuditMetadataState = "AVAILABLE" | "EMPTY" | "UNAVAILABLE";

export type AdminAuditFilters = {
  range?: AdminAuditRange;
  from?: string | null;
  to?: string | null;
  clubId?: string | null;
  actorRole?: AdminAuditActorRole | null;
  sourceSlice?: AdminAuditSourceSlice | null;
  actionCategory?: AdminAuditActionCategory | null;
  outcome?: AdminAuditOutcome | null;
  cursor?: string | null;
};

export type AdminAuditLedgerPage = {
  generatedAt: string;
  filters: Record<string, unknown>;
  summary: {
    visibleCount: number;
    sourceUnavailableCount: number;
    metadataUnavailableCount: number;
    unavailableSources: string[];
  };
  items: AdminAuditLedgerItem[];
  nextCursor: string | null;
};

export type AdminAuditLedgerItem = {
  id: string;
  occurredAt: string;
  sourceSlice: AdminAuditSourceSlice;
  sourceTable: string;
  actionCategory: AdminAuditActionCategory;
  actionType: string;
  outcome: AdminAuditOutcome;
  actor: {
    userId: string | null;
    role: AdminAuditActorRole;
    displayLabel: string;
  };
  target: {
    clubId: string | null;
    userId: string | null;
    jobId: string | null;
    eventId: string | null;
    label: string;
  };
  summary: string;
  safeMetadata: Array<{ label: string; value: string; kind: string }>;
  metadataState: AdminAuditMetadataState;
};

const RANGES: AdminAuditRange[] = ["24h", "7d", "30d", "90d"];
const SOURCE_SLICES: AdminAuditSourceSlice[] = ["S3", "S4", "S5", "S6", "PLATFORM", "CLUB"];
const ACTOR_ROLES: AdminAuditActorRole[] = ["OWNER", "OPERATOR", "SUPPORT", "HOST", "MEMBER", "SYSTEM", "UNKNOWN"];
const ACTION_CATEGORIES: AdminAuditActionCategory[] = [
  "NOTIFICATION",
  "SUPPORT",
  "CLUB_LIFECYCLE",
  "AI_OPS",
  "AUTH_SECURITY",
  "PLATFORM_ADMIN",
];
const OUTCOMES: AdminAuditOutcome[] = ["SUCCESS", "FAILED", "DENIED", "PREPARED", "UNKNOWN"];

export function adminAuditFiltersFromSearchParams(params: URLSearchParams): AdminAuditFilters {
  const filters: AdminAuditFilters = {
    range: enumParam(params.get("range"), RANGES) ?? "7d",
  };
  setFilter(filters, "from", params.get("from"));
  setFilter(filters, "to", params.get("to"));
  setFilter(filters, "clubId", params.get("clubId"));
  setFilter(filters, "actorRole", enumParam(params.get("actorRole"), ACTOR_ROLES));
  setFilter(filters, "sourceSlice", enumParam(params.get("sourceSlice"), SOURCE_SLICES));
  setFilter(filters, "actionCategory", enumParam(params.get("actionCategory"), ACTION_CATEGORIES));
  setFilter(filters, "outcome", enumParam(params.get("outcome"), OUTCOMES));
  setFilter(filters, "cursor", params.get("cursor"));
  return filters;
}

export function adminAuditSearchFromFilters(filters: AdminAuditFilters): URLSearchParams {
  const params = new URLSearchParams();
  setParam(params, "range", filters.range);
  setParam(params, "from", filters.from);
  setParam(params, "to", filters.to);
  setParam(params, "clubId", filters.clubId);
  setParam(params, "actorRole", filters.actorRole);
  setParam(params, "sourceSlice", filters.sourceSlice);
  setParam(params, "actionCategory", filters.actionCategory);
  setParam(params, "outcome", filters.outcome);
  setParam(params, "cursor", filters.cursor);
  return params;
}

export function labelAdminAuditOutcome(outcome: AdminAuditOutcome): string {
  return {
    SUCCESS: "성공",
    FAILED: "실패",
    DENIED: "거부",
    PREPARED: "준비됨",
    UNKNOWN: "알 수 없음",
  }[outcome];
}

export function labelAdminAuditSourceSlice(sourceSlice: AdminAuditSourceSlice): string {
  return {
    S3: "클럽 운영",
    S4: "지원 권한",
    S5: "알림",
    S6: "AI 운영",
    PLATFORM: "플랫폼",
    CLUB: "클럽",
  }[sourceSlice];
}

export function labelAdminAuditActorRole(role: AdminAuditActorRole): string {
  return {
    OWNER: "소유자", OPERATOR: "운영자", SUPPORT: "지원 담당자", MEMBER: "멤버",
    HOST: "호스트", SYSTEM: "시스템", UNKNOWN: "처리자 미확인",
  }[role];
}

// Some action summaries describe a completed operation even on a denied or failed request.
export function adminAuditTitle(item: Pick<AdminAuditLedgerItem, "actionType" | "outcome" | "summary" | "safeMetadata">) {
  switch (item.actionType) {
    case "SUPPORT_ACCESS_GRANT_CREATED": return "지원 권한 발급";
    case "SUPPORT_ACCESS_GRANT_REVOKED": return "지원 권한 회수";
    case "ADMIN_RECORD_DELIVERY_RECOVERED": return "기록 공지 전달 복구";
    case "ADMIN_MAIL_RECONCILED":
      if (item.outcome !== "SUCCESS") return "보류 메일 대조";
      switch (item.safeMetadata.find(entry => entry.label === "decision")?.value) {
        case "ACCEPTED": return "메일 서비스 수락 확인";
        case "REJECTED": return "메일 서비스 최종 거절 확인";
        case "REOPEN": return "메일 대조 정정 · 다시 보류";
        default: return "보류 메일 대조";
      }
    case "ADMIN_NOTIFICATION_REPLAY_CONFIRMED":
      return item.outcome === "SUCCESS" ? item.summary : "알림 재처리";
    case "ADMIN_NOTIFICATION_REPLAY_PREVIEW_PREPARED": return "알림 재처리 대상 확인";
    case "ADMIN_NOTIFICATION_REPLAY_PREVIEW_CONSUMED": return "알림 재처리 확인 내역 사용";
    case "ADMIN_NOTIFICATION_REPLAY_PREVIEW_LEGACY": return "이전 알림 재처리 확인 내역";
    default:
      return item.summary === "platform admin 이벤트가 기록되었습니다." ? "플랫폼 운영 기록" : item.summary;
  }
}

const metadataLabels = new Map([
  ["reopenReason", "정정 사유"], ["decision", "메일 서비스 기록"], ["deliveryId", "전달 번호"],
  ["selectionHashPrefix", "재처리 대상 식별값"], ["scope", "권한 범위"], ["grantId", "발급 번호"],
  ["matchedCount", "대상 수"], ["replayedCount", "재처리 수"], ["skippedCount", "제외 수"],
  ["expiresAt", "만료 시각"], ["consumedAt", "사용 시각"], ["expiryBucket", "유효 기간"],
  ["model", "모델"], ["provider", "제공사"], ["latencyMs", "처리 시간(ms)"],
  ["costEstimateUsd", "예상 비용(달러)"], ["trigger", "실행 조건"], ["eventType", "알림 종류"],
  ["errorCode", "오류 코드"], ["status", "상태"], ["reasonPresent", "사유 입력 여부"],
]);

export function auditMetadataText({ label, value }: AdminAuditLedgerItem["safeMetadata"][number]) {
  const title = metadataLabels.get(label) ?? label;
  if (label === "decision" && value === "REOPEN") return { title: "정정 결과", value: "다시 보류" };
  if (label === "reopenReason") return { title, value: value === "MISREAD" ? "응답 선택 오류" : "기록 불일치" };
  if (label === "decision" && (value === "ACCEPTED" || value === "REJECTED")) {
    return { title, value: value === "ACCEPTED" ? "수락 확인" : "최종 거절 확인" };
  }
  if (label === "scope" && value === "METADATA_READ") return { title, value: "기본 정보 열람" };
  if (label === "reasonPresent" && (value === "true" || value === "false")) {
    return { title, value: value === "true" ? "입력함" : "입력하지 않음" };
  }
  return { title, value };
}

export function shouldShowAdminAuditDetailValue(label: string, value: string): boolean {
  const normalizedLabel = label.toLowerCase();
  const normalizedValue = value.toLowerCase();
  if (normalizedLabel.includes("raw")) return false;
  if (normalizedLabel.includes("json")) return false;
  if (value.includes("{") || value.includes("}")) return false;
  if (normalizedValue.includes("token=") || normalizedValue.includes("secret")) return false;
  return true;
}

export function aiOpsDrilldownForAuditItem(item: AdminAuditLedgerItem): string | null {
  if (item.actionCategory !== "AI_OPS") return null;
  const clubId = item.target.clubId;
  if (!clubId) return null;
  return aiOpsPathFromFilter({ ...EMPTY_AI_OPS_FILTER, clubId });
}

export type AdminAuditOperationState = "NEEDS_REVIEW" | "RECORDED" | "FOLLOW_UP_AVAILABLE" | "LIMITED_DETAIL";

export type AdminAuditOperationSummary = {
  state: AdminAuditOperationState;
  label: string;
  detail: string;
  nextHref: string | null;
  nextLabel: string | null;
};

export function buildAdminAuditOperationSummary(item: AdminAuditLedgerItem): AdminAuditOperationSummary {
  const nextHref = aiOpsDrilldownForAuditItem(item);
  const nextLabel = nextHref ? "AI 작업에서 보기" : null;

  if (item.metadataState === "UNAVAILABLE") {
    return {
      state: "LIMITED_DETAIL",
      label: "세부 정보 제한",
      detail: "공개 범위가 제한되었거나 원본 기록을 불러올 수 없어 세부 정보를 표시하지 않습니다.",
      nextHref,
      nextLabel,
    };
  }

  if (item.outcome === "FAILED" || item.outcome === "DENIED" || item.outcome === "UNKNOWN") {
    return {
      state: "NEEDS_REVIEW",
      label: "확인 필요",
      detail: `${labelAdminAuditSourceSlice(item.sourceSlice)} 이벤트 결과가 ${labelAdminAuditOutcome(item.outcome)} 상태입니다.`,
      nextHref,
      nextLabel,
    };
  }

  if (nextHref) {
    return {
      state: "FOLLOW_UP_AVAILABLE",
      label: "후속 화면 있음",
      detail: "AI 운영 화면에서 같은 클럽 범위로 이어서 확인할 수 있습니다.",
      nextHref,
      nextLabel,
    };
  }

  const visibleMetadataCount = item.safeMetadata.filter((entry) =>
    shouldShowAdminAuditDetailValue(entry.label, entry.value),
  ).length;

  return {
    state: "RECORDED",
    label: "기록 보존",
    detail:
      visibleMetadataCount > 0
        ? `${labelAdminAuditSourceSlice(item.sourceSlice)} 처리 내역과 세부 정보를 기록했습니다.`
        : `${labelAdminAuditSourceSlice(item.sourceSlice)} 처리 내역을 기록했습니다.`,
    nextHref: null,
    nextLabel: null,
  };
}

function enumParam<T extends string>(value: string | null, allowed: readonly T[]): T | null {
  return value && allowed.includes(value as T) ? (value as T) : null;
}

function setFilter<K extends keyof AdminAuditFilters>(filters: AdminAuditFilters, key: K, value: AdminAuditFilters[K]) {
  if (value) {
    filters[key] = value;
  }
}

function setParam(params: URLSearchParams, key: string, value: string | null | undefined) {
  if (value) {
    params.set(key, value);
  }
}
