import { useEffect, useState, type ReactNode } from "react";
import {
  hasSourceIssue,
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

type HistoryEvent = {
  fromState: string | null;
  toState: string;
  action: string | null;
  reasonCode: string;
  occurredAt: string;
  caseVersion: number;
};

type Props = {
  view: AdminOperationsView;
  filters: AdminTodayFilters;
  history: readonly HistoryEvent[];
  priorities?: ReactNode;
  lifecycleControls: ReactNode;
  detailLoading?: boolean;
  detailUnavailable?: boolean;
  permissionDenied?: boolean;
  refreshing?: boolean;
  hasNextPage?: boolean;
  loadingMore?: boolean;
  onFilterChange: (key: keyof AdminTodayFilters, value: string) => void;
  onSelectCase: (caseId: string) => void;
  onLoadMore?: () => void;
  onRetrySource?: (sourceType: AdminOperationsView["sources"][number]["sourceType"]) => void;
};

export function AdminTodayLedger({
  view,
  filters,
  history,
  priorities,
  lifecycleControls,
  detailLoading = false,
  detailUnavailable = false,
  permissionDenied = false,
  refreshing = false,
  hasNextPage = false,
  loadingMore = false,
  onFilterChange,
  onSelectCase,
  onLoadMore,
  onRetrySource,
}: Props) {
  const mobileLayout = useMobileOperationsLayout();
  const degraded = hasSourceIssue(view.sources);
  const activeCount = Object.values(filters).filter(Boolean).length;
  const [filtersOpen, setFiltersOpen] = useState(activeCount > 0);
  const quickFilters = mobileLayout || (!view.selectedCase && view.items.length > 0);

  return (
    <section className="admin-today-ledger" aria-labelledby="admin-today-title">
      <header className="admin-today-ledger__header">
        <div className="nr-today-title">
          <h1 id="admin-today-title" className="h1 editorial">
            오늘의 운영
          </h1>
          {priorities && <a href="#today-priorities">일정과 변경 ↓</a>}
        </div>
        <p className="admin-today-ledger__summary" aria-label="처리할 일 요약">
          {view.mobileSummary.open} · {view.mobileSummary.critical} · {view.mobileSummary.assignedToMe}
        </p>
      </header>

      {quickFilters && (
        <div className="nr-case-filters">
          {(
            [
              ["", "전체"],
              ["open", "미확인"],
              ["acknowledged", "확인됨"],
              ["resolved", "해결됨"],
            ] as const
          ).map(([value, label]) => (
            <button
              type="button"
              key={value}
              aria-pressed={filters.state === value}
              onClick={() => onFilterChange("state", value)}
            >
              {label}
            </button>
          ))}
          <button
            className="nr-filter-toggle"
            type="button"
            aria-expanded={filtersOpen}
            aria-controls="today-filters"
            onClick={() => setFiltersOpen(!filtersOpen)}
          >
            필터 {activeCount > 0 && `· ${activeCount}개 적용`} {filtersOpen ? "접기" : "펼치기"}
          </button>
        </div>
      )}
      <div
        id="today-filters"
        hidden={quickFilters && !filtersOpen}
        className="admin-today-ledger__toolbar"
        aria-label="처리할 일 필터"
      >
        <FilterSelect
          label="상태 필터"
          value={filters.state}
          onChange={(value) => onFilterChange("state", value)}
          options={[
            ["", "모든 상태"],
            ["open", "미확인"],
            ["acknowledged", "확인됨"],
            ["snoozed", "보류됨"],
            ["resolved", "해결됨"],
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
              신호 상태
            </h2>
            <p role={degraded ? "status" : undefined}>{view.sourceStatusLabel}</p>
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
      ) : null}

      {mobileLayout ? (
        <AdminOperationMobileDetail
          view={view}
          history={history}
          lifecycleControls={lifecycleControls}
          detailLoading={detailLoading}
          detailUnavailable={detailUnavailable}
          permissionDenied={permissionDenied}
          onSelectCase={onSelectCase}
          hasNextPage={hasNextPage}
          loadingMore={loadingMore}
          onLoadMore={onLoadMore}
        />
      ) : (
        <div className="admin-today-ledger__columns">
          <AdminOperationsQueue
            items={view.items}
            selectedCaseId={view.selectedCaseId}
            onSelectCase={onSelectCase}
            hasNextPage={hasNextPage}
            loadingMore={loadingMore}
            onLoadMore={onLoadMore}
          />
          {view.selectedCase && <AdminOperationsInspector
            selectedCase={view.selectedCase}
            history={history}
            lifecycleControls={lifecycleControls}
            detailLoading={detailLoading}
            detailUnavailable={detailUnavailable}
            permissionDenied={permissionDenied}
          />}
        </div>
      )}
      {priorities && (
        <div id="today-priorities" tabIndex={-1}>
          {priorities}
        </div>
      )}
    </section>
  );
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
  return (
    <label className="admin-today-ledger__filter">
      <span>{label}</span>
      <select
        className="admin-operation-control--touch"
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map(([optionValue, optionLabel]) => (
          <option value={optionValue} key={optionValue || "all"}>
            {optionLabel}
          </option>
        ))}
      </select>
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
