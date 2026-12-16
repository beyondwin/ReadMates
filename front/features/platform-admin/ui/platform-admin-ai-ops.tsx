import { ReaderIcon } from "@readmates/design-system";
import type { ReactNode } from "react";

export type PlatformAdminAiOpsRole = "OWNER" | "OPERATOR" | "SUPPORT";

export type PlatformAdminAiOpsSummaryView = {
  activeJobCount: number;
  failedLast24h: number;
  monthToDateCostEstimateUsd: string;
  failureCodes: Array<{ code: string; count: number }>;
  providerCosts: Array<{ provider: string; model: string; costEstimateUsd: string }>;
  staleCandidateCount: number;
  costTrend: {
    window: "7d" | "30d" | "90d";
    currentCostUsd: string;
    priorCostUsd: string;
    currentJobCount: number;
    priorJobCount: number;
    deltaDirection: "UP" | "DOWN" | "FLAT" | "NONE";
    availability: "AVAILABLE" | "NOT_ENOUGH_DATA";
  };
};

export type PlatformAdminAiOpsJobView = {
  jobId: string;
  club: { clubId: string; slug: string | null; name: string | null };
  session: { sessionId: string; number: number | null; bookTitle: string | null };
  status: string;
  stage: string | null;
  provider: string;
  model: string;
  errorCode: string | null;
  safeErrorMessage: string | null;
  costEstimateUsd: string;
  createdAt: string;
  lastUpdatedAt: string;
  expiresAt: string | null;
  staleCandidate: boolean;
  revision?: number | null;
  cleanupPending?: boolean;
  availableActions: string[];
};

type PlatformAdminAiOpsProps = {
  scope?: ReactNode;
  confirmation?: ReactNode;
  decision?: string;
  jobsFailed?: boolean;
  busy?: boolean;
  role: PlatformAdminAiOpsRole;
  summary: PlatformAdminAiOpsSummaryView | null;
  jobs: PlatformAdminAiOpsJobView[];
  loading?: boolean;
  error?: string | null;
  onForceCancel?: (jobId: string) => void;
  onRetryCommit?: (jobId: string) => void;
  activeFilter?: { errorCode: string | null; clubId: string | null };
  onSelectFailureCode?: (code: string) => void;
  onClearFilter?: () => void;
  window?: "7d" | "30d" | "90d";
  onSelectWindow?: (window: "7d" | "30d" | "90d") => void;
};

export function PlatformAdminAiOps({
  scope, decision, confirmation, jobsFailed, busy, role,
  summary,
  jobs,
  loading = false,
  error = null,
  onForceCancel,
  onRetryCommit,
  activeFilter,
  onSelectFailureCode,
  onClearFilter,
  window,
  onSelectWindow,
}: PlatformAdminAiOpsProps) {
  const canAct = role === "OWNER" || role === "OPERATOR";
  const historyQuery = new URLSearchParams({actionCategory: "AI_OPS"});
  if (activeFilter?.clubId) historyQuery.set("clubId", activeFilter.clubId);
  const filterActive = Boolean(activeFilter?.errorCode || activeFilter?.clubId);

  return (
    <section className="platform-admin-ai-ops" aria-labelledby="platform-admin-ai-ops-title">
      <div className="platform-admin-ai-ops__header">
        <div>
          <h2 id="platform-admin-ai-ops-title" className="h3 editorial">
            피드백 초안
          </h2>
        </div>
        {loading ? <span className="platform-admin-domain-status">동기화 중</span> : null}
      </div>

      {error ? (
        <p className="platform-admin-ai-ops__error" role="alert">
          {error}
        </p>
      ) : null}

      {scope}
      {activeFilter?.errorCode ? (
        <div className="platform-admin-ai-ops__filter-banner" role="status">
          <span className="tiny muted">
            필터: {activeFilter?.errorCode ?? activeFilter?.clubId}
          </span>
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => onClearFilter?.()}>
            오류 필터 해제
          </button>
        </div>
      ) : null}

      <div className="platform-admin-ai-ops__jobs">
        {jobsFailed || loading ? null : jobs.length > 0 ? (
          jobs.map((job) => (
            <article key={job.jobId} className="platform-admin-ai-ops__job">
              <div className="platform-admin-ai-ops__job-main">
                <p className="platform-admin-ai-ops__job-title">
                  {job.club.name ?? job.club.slug ?? job.club.clubId} ·{" "}
                  {job.session.bookTitle ?? job.session.sessionId}
                </p>
                <div className="platform-admin-ai-ops__badges">
                  <span className="platform-admin-domain-status">{jobLabels[job.status] ?? job.status}</span>
                  {job.stage ? <span className="platform-admin-domain-status">{jobLabels[job.stage] ?? job.stage}</span> : null}
                  {job.staleCandidate ? <span className="platform-admin-domain-status">지연 의심</span> : null}
                </div>
                <p className="tiny muted">
                  {job.provider} / {job.model} · ${job.costEstimateUsd} · {formatTimestamp(job.lastUpdatedAt)}
                </p>
                {job.staleCandidate && job.availableActions.includes("FORCE_CANCEL") && canAct && (
                  <p className="nr-job-warning">취소하면 지금까지 생성한 결과를 이어서 사용할 수 없어요. 호스트가 새로 요청해야 해요.</p>
                )}
                {job.revision != null ? (
                  <p className="tiny muted">
                    버전 {job.revision} · {job.cleanupPending ? "정리 대기" : "정리 완료"}
                  </p>
                ) : null}
                {job.errorCode ? (
                  <p className="platform-admin-ai-ops__job-error">
                    {job.errorCode}: {job.safeErrorMessage ?? "오류 내용 없음"}
                  </p>
                ) : null}
              </div>
              {canAct && decision === job.jobId && confirmation ? confirmation : canAct ? (
                <div className="platform-admin-ai-ops__job-actions">
                  {job.availableActions.includes("FORCE_CANCEL") ? (
                    <button type="button" className="btn btn-quiet btn-sm" disabled={busy} onClick={() => onForceCancel?.(job.jobId)}>
                      강제 취소
                    </button>
                  ) : null}
                  {job.availableActions.includes("RETRY_COMMIT") ? (
                    <button type="button" className="btn btn-quiet btn-sm" disabled={busy} onClick={() => onRetryCommit?.(job.jobId)}>
                      저장 재시도
                    </button>
                  ) : null}
                </div>
              ) : null}
            </article>
          ))
        ) : (
          <p className="muted platform-admin-domain-empty">
            {filterActive ? "이 필터에 해당하는 AI 작업이 없습니다." : "표시할 AI 작업이 없습니다."}
          </p>
        )}
      </div>
      <div className="nr-admin-priorities nr-job-history">
        <header>
          <h2>처리 이력</h2>
          <a href={`/admin/audit?${historyQuery}`}>감사 기록 <ReaderIcon name="next" size={16} /></a>
        </header>
      </div>
      {summary && <h2 className="h3 editorial">생성과 비용</h2>}
      {summary && <p className="eyebrow">전체 클럽 집계</p>}
      {summary && <>
      <div className="platform-admin-ai-ops__metrics">
        <Metric label="진행 중" value={String(summary?.activeJobCount ?? 0)} />
        <Metric label="24시간 내 실패" value={String(summary?.failedLast24h ?? 0)} />
        <Metric label="이번 달 예상 비용" value={`$${summary?.monthToDateCostEstimateUsd ?? "0.0000"}`} />
        <Metric label="지연 의심" value={String(summary?.staleCandidateCount ?? 0)} />
      </div>

      <div className="platform-admin-ai-ops__trend" aria-label="비용 추이">
        <div className="platform-admin-ai-ops__window" role="group" aria-label="비용 조회 기간">
          {(["7d", "30d", "90d"] as const).map((w) => (
            <button
              key={w}
              type="button"
              className="btn btn-quiet btn-sm"
              aria-pressed={(window ?? summary?.costTrend.window) === w}
              onClick={() => onSelectWindow?.(w)}
            >
              {w.replace("d", "일")}
            </button>
          ))}
        </div>
        {summary && summary.costTrend.availability === "NOT_ENOUGH_DATA" ? (
          <p className="small" style={{ color: "var(--text-3)" }}>데이터 부족</p>
        ) : (
          <p className="small">
            <span>${summary?.costTrend.currentCostUsd ?? "0.0000"}</span>{" "}
            <span aria-label="비용 증감">{directionGlyph(summary?.costTrend.deltaDirection)}</span>{" "}
            <span style={{ color: "var(--text-3)" }}>직전 ${summary?.costTrend.priorCostUsd ?? "0.0000"}</span>
          </p>
        )}
      </div>

      <div className="platform-admin-ai-ops__sidecars">
        <FailureCodeList
          items={summary?.failureCodes ?? []}
          activeCode={activeFilter?.errorCode ?? null}
          onSelect={onSelectFailureCode}
        />
        <SmallList
          title="공급자별 비용"
          items={(summary?.providerCosts ?? []).map((item) => `${item.provider} / ${item.model} $${item.costEstimateUsd}`)}
          emptyText="비용 집계 없음"
        />
      </div>

      </>}
    </section>
  );
}

const jobLabels: Record<string, string> = {
  RUNNING: "생성 중", FAILED: "실패", CANCELLED: "취소됨", CANCELED: "취소됨", PENDING: "대기",
  QUEUED: "대기", SUCCEEDED: "생성 완료", COMPLETED: "완료", COMMITTING: "저장 중", READY: "준비 완료",
  COMMIT_RETRY: "저장 재시도 필요", COMMITTED: "초안 저장됨",
  PREPARING_TRANSCRIPT: "대화 준비", GENERATING_RECORD: "기록 작성", VALIDATING_GROUNDING: "근거 확인",
  REPAIRING_RECORD: "기록 보완", TRANSCRIPT_LOADED: "대화 준비 완료", VALIDATING: "결과 확인",
  GENERATING_SUMMARY: "요약 생성", GENERATING_HIGHLIGHTS: "주요 장면 정리",
  GENERATING_FEEDBACK_DOCUMENT: "피드백 문서 작성", GENERATING_ONE_LINE_REVIEWS: "한줄평 정리",
};

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <article className="surface platform-admin-ai-ops__metric">
      <p className="tiny muted platform-admin-metric__label">{label}</p>
      <p className="editorial platform-admin-ai-ops__metric-value">{value}</p>
    </article>
  );
}

function FailureCodeList({
  items,
  activeCode,
  onSelect,
}: {
  items: Array<{ code: string; count: number }>;
  activeCode: string | null;
  onSelect?: (code: string) => void;
}) {
  return (
    <div className="surface platform-admin-ai-ops__small-list">
      <p className="tiny muted">실패 코드</p>
      {items.length > 0 ? (
        <ul>
          {items.map((item) => (
            <li key={item.code}>
              <button
                type="button"
                className="platform-admin-ai-ops__failure-code"
                aria-pressed={activeCode === item.code}
                onClick={() => onSelect?.(item.code)}
              >
                {item.code} {item.count}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="tiny muted">최근 실패 코드 없음</p>
      )}
    </div>
  );
}

function SmallList({ title, items, emptyText }: { title: string; items: string[]; emptyText: string }) {
  return (
    <div className="surface platform-admin-ai-ops__small-list">
      <p className="tiny muted">{title}</p>
      {items.length > 0 ? (
        <ul>
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className="tiny muted">{emptyText}</p>
      )}
    </div>
  );
}

function directionGlyph(direction?: "UP" | "DOWN" | "FLAT" | "NONE"): string {
  switch (direction) {
    case "UP":
      return "▲";
    case "DOWN":
      return "▼";
    case "FLAT":
      return "→";
    default:
      return "·";
  }
}

function formatTimestamp(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString("ko-KR", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}
