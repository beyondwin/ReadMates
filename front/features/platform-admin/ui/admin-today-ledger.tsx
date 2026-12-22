import { AdminPageHeading } from "../ui/admin-page-heading";
import { useEffect, useState, type ReactNode } from "react";
import {
  episodeElapsed,
  hasSourceIssue,
  queueCoverage,
  type OperationHistoryEvent,
  type OperationsScope,
  type AdminOperationsView,
} from "@/features/platform-admin/model/platform-admin-operations-model";
import { AdminOperationMobileDetail } from "./admin-operation-mobile-detail";
import { AdminOperationsInspector } from "./admin-operations-inspector";
import { AdminOperationsQueue } from "./admin-operations-queue";

export type AdminTodayFilters = {
  state: string;
  severity: string;
  source: string;
  assignee: string;
};

type Props = {
  view: AdminOperationsView;
  filters: AdminTodayFilters;
  history: readonly OperationHistoryEvent[];
  priorities?: ReactNode;
  closingNotice?: ReactNode;
  lifecycleControls: ReactNode;
  detailLoading?: boolean;
  detailUnavailable?: boolean;
  permissionDenied?: boolean;
  focusDetail?: boolean;
  refreshing?: boolean;
  stale?: boolean;
  hasNextPage?: boolean;
  loadingMore?: boolean;
  loadMoreFailed?: boolean;
  hasCursor?: boolean;
  onScopeChange?: (scope: OperationsScope) => void;
  onClearFilters?: () => void;
  onFilterChange: (key: keyof AdminTodayFilters, value: string) => void;
  mobileSelection?: { caseId: string | null; onBack: () => void };
  onSelectCase: (caseId: string) => void;
  onLoadMore?: () => void;
  onRetrySource?: (sourceType: AdminOperationsView["sources"][number]["sourceType"]) => void;
};

export function AdminTodayLedger({
  view,
  filters,
  history,
  priorities,
  closingNotice,
  lifecycleControls,
  detailLoading = false,
  detailUnavailable = false,
  permissionDenied = false,
  focusDetail = false,
  refreshing = false,
  stale = false,
  hasNextPage = false,
  loadingMore = false,
  loadMoreFailed = false,
  onFilterChange,
  hasCursor = false,
  onScopeChange,
  onClearFilters,
  mobileSelection,
  onSelectCase,
  onLoadMore,
  onRetrySource,
}: Props) {
  const mobileLayout = useMobileOperationsLayout();
  const degraded = hasSourceIssue(view.sources);
  const activeCount = Object.values(filters).filter(value => value && value !== "inbox").length;
  const scope = activeScope(filters);
  const filtered = scope !== "inbox" || hasCursor;
  const collected = queueCoverage(view.sources, filters.source ? filters.source.toUpperCase().split(",") : []);
  // A stale list proves nothing about now, and stored history does not depend on current collection.
  const coverage = (stale && collected === "complete") || (filters.state === "resolved" && collected === "unknown")
    ? "partial" : collected;
  const summary = view.mobileSummary;
  const [filtersOpen, setFiltersOpen] = useState(activeCount > 0 || hasCursor);
  const focused = mobileLayout && !!view.selectedCaseId && mobileSelection?.caseId === view.selectedCaseId;
  const quickFilters = mobileLayout || (!view.selectedCase && view.items.length > 0);

  return (
    <section className="admin-today-ledger" data-focused={focused} aria-labelledby="admin-today-title">
      <AdminPageHeading id="admin-today-title" title="오늘의 운영" generatedAt={view.generatedAt} />
      {!focused && <header className="admin-today-ledger__header">
        <div className="nr-today-overview">
          {onScopeChange ? (
            <div className="nr-work-scopes" role="group" aria-label="처리할 일 요약">
              <span>{view.countsUnknown ? "건수 확인 불가" : stale ? "마지막 확인 기준" : degraded ? "확인된 업무 기준" : "전체 업무 기준"}</span>
              {([
                ["inbox", summary.open], ["critical", summary.critical],
                ["unassigned", summary.unassigned],
                ["mine", summary.assignedToMe], ["snoozed", summary.snoozed],
              ] as const).map(([key, label]) => label && (
                <button type="button" key={key} aria-pressed={!hasCursor && scope === key}
                  onClick={() => { setFiltersOpen(false); onScopeChange(key); }}>
                  {label}
                </button>
              ))}
            </div>
          ) : (
            <p className="admin-today-ledger__summary" aria-label="처리할 일 요약">
              {view.countsUnknown ? "건수 확인 불가" : `${degraded ? "확인된 " : ""}${summary.label}`}
            </p>
          )}
          {priorities && <a href="#today-priorities">일정과 변경 ↓</a>}
        </div>
      </header>}

      {!focused && (quickFilters || onScopeChange) && (
        <div className="nr-case-filters">
          {onScopeChange && ([["closing", "회차 마감"], ["history", "해결 · 대상 제외"]] as const)
            .map(([key, label]) => (
              <button key={key} type="button" aria-pressed={!hasCursor && scope === key}
                onClick={() => { setFiltersOpen(false); onScopeChange(key); }}>
                {label}
              </button>
            ))}
          {quickFilters && (
            <button
              className="nr-filter-toggle"
              type="button"
              aria-expanded={filtersOpen}
              aria-controls="today-filters"
              onClick={() => setFiltersOpen(!filtersOpen)}
            >
              필터 {activeCount > 0 && !scope && `· ${activeCount}개 적용`} {filtersOpen ? "접기" : "펼치기"}
            </button>
          )}
        </div>
      )}
      <div
        id="today-filters"
        hidden={focused || (quickFilters && !filtersOpen)}
        className="admin-today-ledger__toolbar"
        aria-label="처리할 일 필터"
      >
        <FilterSelect
          label="상태 필터"
          value={filters.state}
          onChange={(value) => onFilterChange("state", value)}
          options={[
            [onScopeChange ? "inbox" : "", "미해결 전체"],
            ["all", "이력 포함 전체"],
            ["open", "미확인"],
            ["acknowledged", "확인됨"],
            ["snoozed", "보류됨"],
            ["resolved", "해결 · 대상 제외"],
          ]}
        />
        <FilterSelect
          label="심각도 필터"
          value={filters.severity}
          onChange={(value) => onFilterChange("severity", value)}
          options={[
            ["", "모든 심각도"],
            ["critical", "긴급"],
            ["warning", "경고"],
            ["ready", "준비"],
            ["info", "정보"],
          ]}
        />
        <FilterSelect
          label="업무 필터"
          value={filters.source}
          onChange={(value) => onFilterChange("source", value)}
          options={[
            ["", "모든 업무"],
            ["club_readiness", "클럽 준비"],
            ["notification", "알림"],
            ["ai_job", "AI 작업"],
            ["closing_risk", "회차 마감"],
          ]}
        />
        <label className="admin-today-ledger__assignee admin-operation-control--touch">
          <input
            type="checkbox"
            checked={filters.assignee === "me"}
            onChange={(event) => onFilterChange("assignee", event.target.checked ? "me" : "")}
          />
          내 담당만
        </label>
        {(summary.unassigned || filters.assignee === "unassigned") && (
          <label className="admin-today-ledger__assignee admin-operation-control--touch">
            <input
              type="checkbox"
              checked={filters.assignee === "unassigned"}
              onChange={(event) => onFilterChange("assignee", event.target.checked ? "unassigned" : "")}
            />
            미배정만
          </label>
        )}
        {hasCursor && <span>이어서 보는 중</span>}
        {onClearFilters && (activeCount > 0 || hasCursor) && (
          <button type="button" className="nr-reset-cases" onClick={onClearFilters}>
            조건 초기화
          </button>
        )}
      </div>
      {refreshing ? (
        <span className="admin-today-ledger__refresh" role="status">
          새 신호 확인 중
        </span>
      ) : null}

      {view.sources.length > 0 ? (
        <section
          data-healthy={!degraded}
          className="admin-operation-sources"
          aria-labelledby="admin-operation-sources-title"
        >
          <header className="admin-operation-sources__header">
            <h2 id="admin-operation-sources-title" className="h3">
              운영 정보 수집 상태
            </h2>
            <p role={degraded ? "status" : undefined}>{stale ? "현재 상태 확인 불가" : view.sourceStatusLabel}</p>
          </header>
          <ul className="admin-operation-sources__list">
            {view.sources.map((source) => (
              <li key={source.sourceType} data-source-status={source.status.toLowerCase()}>
                <div>
                  <strong>{source.sourceLabel}</strong>
                  <span className="admin-operation-wrap">{source.message}</span>
                </div>
                {source.canRetry && onRetrySource ? (
                  <button
                    type="button"
                    className="btn btn-secondary admin-operation-control--touch"
                    onClick={() => onRetrySource(source.sourceType)}
                  >
                    {source.sourceLabel} 다시 확인
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <p role="status">운영 정보 수집 상태를 확인할 수 없습니다. 목록이 일부 누락될 수 있습니다.</p>
      )}

      {closingNotice}
      {mobileLayout ? (
        <AdminOperationMobileDetail
          mobileSelection={mobileSelection}
          view={view}
          history={history}
          lifecycleControls={lifecycleControls}
          detailLoading={detailLoading}
          detailUnavailable={detailUnavailable}
          permissionDenied={permissionDenied}
          onSelectCase={onSelectCase}
          coverage={coverage}
          filtered={filtered}
          hasNextPage={hasNextPage}
          loadingMore={loadingMore}
          loadMoreFailed={loadMoreFailed}
          onLoadMore={onLoadMore}
        />
      ) : (
        <div className="admin-today-ledger__columns">
          <AdminOperationsQueue
            coverage={coverage}
            filtered={filtered}
            loadMoreFailed={loadMoreFailed}
            items={view.items}
            selectedCaseId={view.selectedCaseId}
            detailOpen={!!view.selectedCase}
            onSelectCase={onSelectCase}
            hasNextPage={hasNextPage}
            loadingMore={loadingMore}
            onLoadMore={onLoadMore}
          />
          {view.selectedCase && <AdminOperationsInspector
            focusDetail={focusDetail}
            selectedCase={view.selectedCase}
            elapsed={episodeElapsed(view, history)}
            history={history}
            lifecycleControls={lifecycleControls}
            detailLoading={detailLoading}
            detailUnavailable={detailUnavailable}
            permissionDenied={permissionDenied}
          />}
        </div>
      )}
      {!focused && priorities && (
        <div id="today-priorities" tabIndex={-1}>
          {priorities}
        </div>
      )}
    </section>
  );
}

function activeScope(filters: AdminTodayFilters): OperationsScope | undefined {
  if (filters.source === "closing_risk" && filters.state === "inbox" && !filters.severity && !filters.assignee) return "closing";
  if (filters.source) return;
  if (filters.state === "inbox") {
    if (!filters.severity && !filters.assignee) return "inbox";
    if (filters.severity === "critical" && !filters.assignee) return "critical";
    if (!filters.severity && filters.assignee === "unassigned") return "unassigned";
    if (!filters.severity && filters.assignee === "me") return "mine";
  }
  if (filters.severity || filters.assignee) return;
  if (filters.state === "snoozed") return "snoozed";
  if (filters.state === "resolved") return "history";
}

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: ReadonlyArray<readonly [string, string]>;
  onChange: (value: string) => void;
}) {
  const selected = value.split(",");
  const labels = options.filter(([key]) => selected.includes(key)).map(([, text]) => text);
  return (
    <label className="admin-today-ledger__filter">
      <span>{label}</span>
      <select
        className="admin-operation-control--touch"
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {labels.length > 1 && <option value={value} disabled>{labels.length}개 선택</option>}
        {options.map(([optionValue, optionLabel]) => (
          <option value={optionValue} key={optionValue || "all"}>
            {optionLabel}
          </option>
        ))}
      </select>
      {labels.length > 1 && <span>{labels.join(" · ")}</span>}
    </label>
  );
}

function useMobileOperationsLayout(): boolean {
  const [mobile, setMobile] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(max-width: 600px)").matches
      : false,
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const media = window.matchMedia("(max-width: 600px)");
    const update = () => setMobile(media.matches);
    update();
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, []);

  return mobile;
}
