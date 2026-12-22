import { ReaderIcon } from "@readmates/design-system";
import { useState, type ComponentType, type FormEvent, type ReactNode } from "react";
import {
  hostSessionLedgerActionLabel,
  hostSessionLedgerBadges,
  hostSessionLedgerModifiedAtLabel,
  normalizeHostSessionLedgerFilters,
  toHostSessionLedgerSearch,
  type HostSessionAttentionData,
  type HostSessionLedgerFilters,
  type HostSessionLedgerItem,
} from "@/features/host/model/host-session-ledger-model";
import { readmatesReturnState, type ReadmatesReturnState } from "@/shared/routing/readmates-route-state";
import { resolvedSessionExposure, sessionExposureCopy } from "@/features/host/model/session-exposure-model";
import { formatDateOnlyLabel } from "@/shared/ui/readmates-display";

type LedgerLinkProps = {
  to: string;
  state?: ReadmatesReturnState;
  className?: string;
  children: ReactNode;
  "aria-label"?: string;
};

export type HostSessionLedgerLinkComponent = ComponentType<LedgerLinkProps>;

export type HostSessionLedgerProps = {
  items: HostSessionLedgerItem[];
  filters: HostSessionLedgerFilters;
  nextCursor: string | null;
  loadingMore: boolean;
  onFiltersChange: (filters: HostSessionLedgerFilters) => void;
  onLoadMore: () => void;
  LinkComponent?: HostSessionLedgerLinkComponent;
  loading?: boolean;
  errorMessage?: string | null;
  loadMoreError?: string | null;
  onRetry?: () => void;
  newSessionHref?: string;
};

function DefaultLink({ to, state: _state, children, ...props }: LedgerLinkProps) {
  void _state;
  return (
    <a {...props} href={to}>
      {children}
    </a>
  );
}

function sessionRecordHref(sessionId: string) {
  return `/app/host/sessions/${encodeURIComponent(sessionId)}/edit`;
}

function stateLabel(state: HostSessionLedgerItem["state"]) {
  return {
    DRAFT: "예정",
    OPEN: "진행 중",
    CLOSED: "종료",
    PUBLISHED: "게시됨",
  }[state];
}

function exposureLabel(item: HostSessionLedgerItem) {
  const exposure = resolvedSessionExposure(item);
  const copy = sessionExposureCopy(exposure.accessScope, exposure.siteVisibility);
  return `${copy.accessLabel} · ${copy.siteLabel}`;
}

function LedgerBadges({ item }: { item: HostSessionLedgerItem }) {
  return (
    <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
      {hostSessionLedgerBadges(item).map((badge) => (
        <span key={badge.label} className={`badge${badge.tone === "default" ? "" : ` badge-${badge.tone}`}`}>
          {badge.label}
        </span>
      ))}
    </span>
  );
}

function appliedConditions(filters: HostSessionLedgerFilters) {
  const records = { NOT_STARTED: "기록 시작 전", INCOMPLETE: "기록 미완료", COMPLETE: "기록 완료" };
  return [
    filters.search,
    filters.state && stateLabel(filters.state),
    filters.recordStatus && records[filters.recordStatus],
    filters.needsAttention === null ? null : filters.needsAttention ? "확인 필요" : "확인 완료",
  ].filter(Boolean).join(" · ");
}

function LedgerFilters({ filters, onFiltersChange }: Pick<HostSessionLedgerProps, "filters" | "onFiltersChange">) {
  const [search, setSearch] = useState(filters.search);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onFiltersChange({ ...filters, search: search.trim().replace(/\s+/g, " ") });
  };

  return (
    <form
      role="search"
      onSubmit={submit}
      className="rm-document-panel"
      style={{
        padding: 16,
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))",
        gap: 10,
        alignItems: "end",
      }}
    >
      <label className="stack" style={{ "--stack": "6px", minWidth: 0 } as React.CSSProperties}>
        <span className="tiny">모임 기록 검색</span>
        <span className="row" style={{ gap: 8, minWidth: 0 }}>
          <input
            className="input"
            type="search"
            aria-label="모임 기록 검색"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            style={{ minWidth: 0 }}
          />
          <button className="btn btn-primary btn-sm" type="submit">
            검색
          </button>
        </span>
      </label>
      <label className="stack" style={{ "--stack": "6px" } as React.CSSProperties}>
        <span className="tiny">모임 상태</span>
        <select
          className="input"
          aria-label="모임 상태"
          value={filters.state ?? ""}
          onChange={(event) =>
            onFiltersChange({
              ...filters,
              state: (event.target.value || null) as HostSessionLedgerFilters["state"],
            })
          }
        >
          <option value="">전체</option>
          <option value="DRAFT">예정</option>
          <option value="OPEN">진행 중</option>
          <option value="CLOSED">종료</option>
          <option value="PUBLISHED">게시됨</option>
        </select>
      </label>
      <label className="stack" style={{ "--stack": "6px" } as React.CSSProperties}>
        <span className="tiny">기록 상태</span>
        <select
          className="input"
          aria-label="기록 상태"
          value={filters.recordStatus ?? ""}
          onChange={(event) =>
            onFiltersChange({
              ...filters,
              recordStatus: (event.target.value || null) as HostSessionLedgerFilters["recordStatus"],
            })
          }
        >
          <option value="">전체</option>
          <option value="NOT_STARTED">시작 전</option>
          <option value="INCOMPLETE">미완료</option>
          <option value="COMPLETE">완료</option>
        </select>
      </label>
      <label className="stack" style={{ "--stack": "6px" } as React.CSSProperties}>
        <span className="tiny">확인 필요</span>
        <select
          className="input"
          aria-label="확인 필요"
          value={filters.needsAttention === null ? "" : String(filters.needsAttention)}
          onChange={(event) =>
            onFiltersChange({
              ...filters,
              needsAttention: event.target.value === "" ? null : event.target.value === "true",
            })
          }
        >
          <option value="">전체</option>
          <option value="true">확인 필요</option>
          <option value="false">확인 완료</option>
        </select>
      </label>
    </form>
  );
}

function LedgerDetails({ item }: { item: HostSessionLedgerItem }) {
  return (
    <details className="nr-ledger-meta">
      <summary>
        <LedgerBadges item={item} />
        <span>일정·공개 범위</span>
      </summary>
      <p>{item.bookAuthor} · {item.title}</p>
      <p>{item.startTime}–{item.endTime} · {item.locationLabel}</p>
      <p>{exposureLabel(item)}</p>
      <p>{hostSessionLedgerModifiedAtLabel(item.lastModifiedAt)}</p>
    </details>
  );
}

function DesktopLedger({
  items,
  returnState,
  LinkComponent,
}: {
  items: HostSessionLedgerItem[];
  returnState: ReadmatesReturnState;
  LinkComponent: HostSessionLedgerLinkComponent;
}) {
  return (
    <div className="desktop-only nr-ledger-desktop">
      <table aria-label="마감과 모임 기록">
        <thead>
          <tr>
            <th scope="col">회차와 책</th>
            <th scope="col">모임 날짜</th>
            <th scope="col">기록 상태</th>
            <th scope="col">다음 작업</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.sessionId}>
              <th scope="row">
                <span className="eyebrow">{item.sessionNumber}회 · {stateLabel(item.state)}</span>
                <strong>{item.bookTitle}</strong>
              </th>
              <td><time dateTime={item.date}>{formatDateOnlyLabel(item.date)}</time></td>
              <td><LedgerDetails item={item} /></td>
              <td>
                <LinkComponent
                  to={sessionRecordHref(item.sessionId)}
                  state={returnState}
                  className="nr-ledger-action"
                  aria-label={`${item.sessionNumber}회차 ${hostSessionLedgerActionLabel(item)}`}
                >
                  {hostSessionLedgerActionLabel(item)}
                  <ReaderIcon name="next" size={16} />
                </LinkComponent>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function YearLedger({
  items,
  returnState,
  LinkComponent,
  mobileOnly,
}: {
  items: HostSessionLedgerItem[];
  returnState: ReadmatesReturnState;
  LinkComponent: HostSessionLedgerLinkComponent;
  mobileOnly: boolean;
}) {
  return (
    <div className={mobileOnly ? "mobile-only nr-ledger-years" : "nr-ledger-years"}>
      {items.map((item, index) => {
        const year = item.date.slice(0, 4);
        const date = item.date.replace(/^\d{4}-0?(\d{1,2})-0?(\d{1,2})$/, "$1월 $2일");
        return (
          <div key={item.sessionId}>
            {year !== items[index - 1]?.date.slice(0, 4) && <h2>{year}년</h2>}
            <article data-session-id={item.sessionId} className="m-card" style={{ minWidth: 0, overflowWrap: "anywhere" }}>
              <LinkComponent
                to={sessionRecordHref(item.sessionId)}
                state={returnState}
                className="nr-ledger-link"
                aria-label={`${item.sessionNumber}회차 ${hostSessionLedgerActionLabel(item)}`}
              >
                <strong>
                  {(item.state === "OPEN" || item.state === "DRAFT") && <small>{stateLabel(item.state)}</small>}
                  {item.bookTitle}
                </strong>
                <time dateTime={item.date}>{date}</time>
                <ReaderIcon name="next" size={18} />
              </LinkComponent>
              <details className="nr-ledger-info">
                <summary aria-label={`${item.bookTitle} 일정·공개 범위`}><ReaderIcon name="more" size={16} /></summary>
                <div>
                  <strong>{item.sessionNumber}회 · {stateLabel(item.state)}</strong>
                  <LedgerBadges item={item} />
                  <p>{item.bookAuthor} · {item.title}</p>
                  <p>{item.startTime}–{item.endTime} · {item.locationLabel}</p>
                  <p>{exposureLabel(item)}</p>
                  <p>{hostSessionLedgerModifiedAtLabel(item.lastModifiedAt)}</p>
                </div>
              </details>
            </article>
          </div>
        );
      })}
    </div>
  );
}

export function HostSessionLedger({
  items,
  filters,
  nextCursor,
  loadingMore,
  onFiltersChange,
  onLoadMore,
  LinkComponent = DefaultLink,
  loading = false,
  errorMessage = null,
  loadMoreError = null,
  onRetry,
  newSessionHref = "/app/host/sessions/new",
}: HostSessionLedgerProps) {
  const applied = appliedConditions(filters);
  const returnState = readmatesReturnState({
    href: "/app/host/sessions" + toHostSessionLedgerSearch(filters),
    label: "회차 관리로",
  });
  const [table, setTable] = useState(false);
  return (
    <div className="stack" style={{ "--stack": "16px", minWidth: 0 } as React.CSSProperties}>
      <div className="nr-next-session">
        <div className="nr-ledger-heading">
          <h2>다음 회차</h2>
          <button type="button" className="desktop-only" onClick={() => setTable(!table)}>
            {table ? "연도별로 보기" : "표로 보기"}
          </button>
        </div>
        <LinkComponent to={newSessionHref} aria-label="새 모임 만들기">
          다음 모임 만들기 <ReaderIcon name="next" size={18} />
        </LinkComponent>
        <LinkComponent to="/app/book-polls">
          다음 책 고르기 <ReaderIcon name="next" size={18} />
        </LinkComponent>
        <div className="nr-ledger-filters">
          <details className="nr-host-extra" open={Boolean(applied)}>
            <summary>
              <span>회차 검색과 필터</span>
              {applied && <strong>{applied}</strong>}
            </summary>
            <LedgerFilters key={filters.search} filters={filters} onFiltersChange={onFiltersChange} />
          </details>
          {applied && (
            <button
              type="button"
              className="btn btn-quiet btn-sm"
              onClick={() => onFiltersChange(normalizeHostSessionLedgerFilters(new URLSearchParams()))}
            >
              조건 초기화
            </button>
          )}
        </div>
      </div>
      {errorMessage ? (
        <div className="surface-quiet" role="alert" style={{ padding: 18 }}>
          <p className="small" style={{ margin: 0 }}>
            {errorMessage}
          </p>
          {onRetry ? (
            <button className="btn btn-ghost btn-sm" type="button" onClick={onRetry}>
              다시 시도
            </button>
          ) : null}
        </div>
      ) : loading ? (
        <div className="surface-quiet small" role="status" style={{ padding: 18 }}>
          모임 기록을 불러오는 중입니다.
        </div>
      ) : items.length === 0 ? (
        <div className="surface-quiet small" style={{ padding: 18 }}>
          {applied ? "조건에 맞는 모임 기록이 없습니다." : "아직 만든 모임이 없습니다."}
        </div>
      ) : (
        <>
          {table && <DesktopLedger items={items} returnState={returnState} LinkComponent={LinkComponent} />}
          <YearLedger items={items} returnState={returnState} LinkComponent={LinkComponent} mobileOnly={table} />
        </>
      )}
      {nextCursor ? (
        <button className="btn btn-ghost" type="button" disabled={loadingMore} onClick={onLoadMore}>
          {loadingMore ? "불러오는 중" : "더 보기"}
        </button>
      ) : null}
      {loadMoreError ? (
        <p className="small" role="alert">
          {loadMoreError}
        </p>
      ) : null}
    </div>
  );
}

export function HostSessionAttentionSummary({
  page,
  LinkComponent = DefaultLink,
}: {
  page: HostSessionAttentionData;
  LinkComponent?: HostSessionLedgerLinkComponent;
}) {
  const visibleItems = page.items.slice(0, 3);

  if (visibleItems.length === 0) {
    return <p className="rm-host-attention__empty">확인 필요한 모임 기록이 없습니다.</p>;
  }

  return (
    <ol className="rm-host-attention" aria-label="확인 필요한 모임 기록">
      {visibleItems.map((item) => {
        const status = hostSessionLedgerBadges(item)[0] ?? {
          label: "기록 확인",
          tone: "default",
        };

        return (
          <li key={item.sessionId} className="rm-host-attention__item">
            <LinkComponent
              to={sessionRecordHref(item.sessionId)}
              className="rm-host-attention__row"
              aria-label={`${item.sessionNumber}회차 기록 열기`}
            >
              <span className="rm-host-attention__number ledger-number">No.{item.sessionNumber}</span>
              <span className="rm-host-attention__copy">
                <strong>{item.bookTitle}</strong>
                <span>{item.bookAuthor}</span>
              </span>
              <span
                className={`rm-host-attention__status badge${
                  status.tone === "default" ? "" : ` badge-${status.tone}`
                } badge-dot`}
              >
                {status.label}
              </span>
              <span className="rm-host-attention__action">
                기록 열기
                <span aria-hidden="true">→</span>
              </span>
            </LinkComponent>
          </li>
        );
      })}
    </ol>
  );
}
