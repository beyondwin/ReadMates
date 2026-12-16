import { AdminPageHeading } from "../ui/admin-page-heading";
import { AdminClubFilter } from "./admin-club-filter";
import { AdminClubNames } from "./admin-club-names";
import { useContext, useState } from "react";
import { Link } from "react-router";
import {
  adminAuditTitle,
  auditMetadataText,
  labelAdminAuditActorRole,
  buildAdminAuditOperationSummary,
  labelAdminAuditOutcome,
  labelAdminAuditSourceSlice,
  shouldShowAdminAuditDetailValue,
  type AdminAuditFilters,
  type AdminAuditLedgerItem,
  type AdminAuditLedgerPage,
} from "@/features/platform-admin/model/platform-admin-audit-model";

const categoryLabel = {
  NOTIFICATION: "알림 발송", SUPPORT: "지원 권한", CLUB_LIFECYCLE: "클럽 운영",
  AI_OPS: "AI 작업", AUTH_SECURITY: "계정 보안", PLATFORM_ADMIN: "플랫폼 관리",
};

export type AdminAuditLedgerProps = {
  page: AdminAuditLedgerPage | null;
  filters: AdminAuditFilters;
  loading: boolean;
  error: string | null;
  onFilterChange: (filters: AdminAuditFilters) => void;
  retry?: () => void;
  onLoadMore: () => void;
};

export function AdminAuditLedger({
  page,
  filters,
  loading,
  error,
  onFilterChange,
  retry, onLoadMore,
}: AdminAuditLedgerProps) {
  const clubs = useContext(AdminClubNames);
  const partial = Boolean(page && page.summary.sourceUnavailableCount > 0);
  const inheritedFilters = [
    filters.actorRole && `처리자 ${labelAdminAuditActorRole(filters.actorRole)}`,
    filters.actionCategory && `업무 ${categoryLabel[filters.actionCategory]}`,
    filters.sourceSlice && `출처 ${labelAdminAuditSourceSlice(filters.sourceSlice)}`,
    filters.from && `시작 ${formatTimestamp(filters.from)}`,
    filters.to && `종료 ${formatTimestamp(filters.to)}`,
  ].filter(Boolean).join(" · ");
  const [selectedId, setSelectedId] = useState<string | null>(page?.items[0]?.id ?? null);
  const selected = page?.items.find((item) => item.id === selectedId) ?? page?.items[0] ?? null;

  return (
    <section className="admin-audit" aria-labelledby="admin-audit-title">
      <AdminPageHeading id="admin-audit-title" title="감사 기록" generatedAt={page?.generatedAt} />
      <header className="admin-audit__header">
        <h2>변경 이력</h2>
        <p className="admin-audit__timestamp">
          {page && !error && !loading && (!partial || page.items.length > 0) && `${page.items.length}건 · 최근 순`}
        </p>
      </header>

      <div className="admin-audit__filters" aria-label="감사 필터">
        <AdminClubFilter label="조회할 클럽" clubId={filters.clubId} onChange={clubId => onFilterChange({...filters, clubId: clubId || null, cursor: null})} />
        <label className="nr-admin-scope">결과
          <select className="input" value={filters.outcome ?? ""} onChange={e => onFilterChange({...filters, outcome: (e.currentTarget.value || null) as AdminAuditFilters["outcome"]})}>
            <option value="">전체 결과</option>
            <option value="FAILED">실패</option><option value="DENIED">거부</option>
            <option value="SUCCESS">성공</option><option value="PREPARED">준비</option>
          </select>
        </label>
        {inheritedFilters && <span className="admin-audit__slice">{inheritedFilters}</span>}
        {(filters.clubId || filters.outcome || inheritedFilters || filters.range !== "7d") && (
          <button type="button" className="nr-audit-period" onClick={() => onFilterChange({ range: "7d" })}>
            조건 초기화
          </button>
        )}
        {(["24h", "7d", "30d", "90d"] as const).map((range) => (
          <button
            key={range}
            type="button"
            aria-pressed={!filters.from && !filters.to && filters.range === range}
            className="nr-audit-period"
            onClick={() => onFilterChange({ ...filters, range, cursor: null, from: null, to: null })}
          >
            {range.replace("d", "일").replace("h", "시간")}
          </button>
        ))}
      </div>

      {error ? (
        <p className="admin-audit__error" role="alert">
          {error} <button className="btn" onClick={retry}>다시 시도</button>
        </p>
      ) : null}
      {!loading && !error && partial ? (
        <p className="admin-audit__partial" role="status">
          일부 감사 기록을 불러오지 못했습니다.{" "}
          {retry && <button type="button" className="nr-audit-period" onClick={retry}>다시 시도</button>}
        </p>
      ) : null}
      {loading ? <p className="admin-audit__loading">감사 기록을 불러오는 중입니다.</p> : null}

      {!error && !loading && <div className="admin-audit__body">
        <div className="admin-audit__rows" aria-label="감사 이벤트 목록">
          {page && page.items.length > 0 ? (
            page.items.map((item) => (
              <button
                key={item.id}
                type="button"
                className="admin-audit__row"
                aria-pressed={selected?.id === item.id}
                onClick={() => setSelectedId(item.id)}
              >
                <span className="admin-audit__row-time">{formatTimestamp(item.occurredAt)}</span>
                <span className="admin-audit__row-main">{adminAuditTitle(item)}</span>
                <span className="admin-audit__result" data-outcome={item.outcome}>{labelAdminAuditOutcome(item.outcome)}</span>
                <span className="admin-audit__slice">
                  {item.target.clubId && clubs.has(item.target.clubId) && <>{clubs.get(item.target.clubId)} · </>}
                  {labelAdminAuditActorRole(item.actor.role)} · {labelAdminAuditSourceSlice(item.sourceSlice)}
                </span>
              </button>
            ))
          ) : partial ? null : (
            <p className="muted">선택한 조건에 맞는 변경 이력이 없습니다.</p>
          )}
          {filters.cursor && <button className="btn btn-quiet" onClick={() => onFilterChange({ ...filters, cursor: null })}>처음으로</button>}
          {page?.nextCursor ? (
            <button type="button" className="btn btn-quiet btn-sm" onClick={onLoadMore}>
              다음 기록 보기
            </button>
          ) : null}
        </div>
        {selected && <AuditDetail item={selected} />}
      </div>}
    </section>
  );
}

function AuditDetail({ item }: { item: AdminAuditLedgerItem | null }) {
  if (!item) {
    return (
      <aside className="admin-audit__detail" aria-label="감사 이벤트 상세" role="region">
        <p className="muted">이벤트를 선택하세요.</p>
      </aside>
    );
  }
  const safeMetadata = item.safeMetadata.filter((entry) => shouldShowAdminAuditDetailValue(entry.label, entry.value));
  const operationSummary = buildAdminAuditOperationSummary(item);
  return (
    <aside className="admin-audit__detail" aria-label="감사 이벤트 상세" role="region">
      <h2 className="h3 editorial">{adminAuditTitle(item)}</h2>
      <p className="tiny muted">
        {formatTimestamp(item.occurredAt)} · {labelAdminAuditSourceSlice(item.sourceSlice)} · {labelAdminAuditOutcome(item.outcome)}
      </p>
      <div className={`admin-audit__operation admin-audit__operation--${operationSummary.state.toLowerCase()}`}>
        <p className="eyebrow">운영 판단</p>
        <strong>{operationSummary.label}</strong>
        <p className="small muted">{operationSummary.detail}</p>
        {operationSummary.nextHref ? (
          <Link to={operationSummary.nextHref} className="admin-audit__drill">
            {operationSummary.nextLabel}
          </Link>
        ) : null}
      </div>
      {safeMetadata.length > 0 ? (
        <dl className="admin-audit__metadata">
          {safeMetadata.map(auditMetadataText).map((entry) => (
            <div key={`${entry.title}-${entry.value}`}>
              <dt>{entry.title}</dt>
              <dd>{entry.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {item.metadataState === "UNAVAILABLE" ? <p className="muted">세부 정보를 안전하게 표시할 수 없습니다.</p> : null}
      {item.metadataState === "EMPTY" ? <p className="muted">세부 정보 숨김</p> : null}
    </aside>
  );
}

function formatTimestamp(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("ko-KR", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}
