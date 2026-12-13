import { AdminClubNames } from "./admin-club-names";
import { useContext, useState } from "react";
import { formatOperationTime, type AdminOperationCaseView } from "@/features/platform-admin/model/platform-admin-operations-model";


type Props = {
  items: readonly AdminOperationCaseView[];
  selectedCaseId: string | null;
  onSelectCase: (caseId: string) => void;
  hasNextPage?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
};

export function AdminOperationsQueue({
  items,
  selectedCaseId,
  onSelectCase,
  hasNextPage = false,
  loadingMore = false,
  onLoadMore,
}: Props) {
  const names = useContext(AdminClubNames);
  const [expanded, setExpanded] = useState(false);
  const shortList = !expanded && !selectedCaseId && items.length > 3;
  return (
    <section className="admin-operations-queue" aria-label="처리할 일 목록">
      <div className="admin-operations-queue__header">
        <h2 className="h3">처리할 일</h2>
        <span>{items.length}{hasNextPage ? "+" : ""}건</span>
        {items.length > 3 && !selectedCaseId && (
          <button type="button" className="nr-show-cases" aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}>
            {expanded ? "세 건만 보기" : "모두 보기"}
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <p className="admin-operations-queue__empty">현재 조건에 맞는 처리할 일이 없습니다.</p>
      ) : (
        <div className="admin-operations-queue__list">
          {(shortList ? items.slice(0, 3) : items).map((item) => (
            <button
              type="button"
              className="admin-operations-queue__row admin-operation-control--touch"
              data-severity={item.severity.toLowerCase()}
              data-scroll-marker={item.id === selectedCaseId ? "selected" : undefined}
              key={item.id}
              aria-pressed={item.id === selectedCaseId}
              aria-current={item.id === selectedCaseId ? "true" : undefined}
              onClick={() => onSelectCase(item.id)}
            >
              <span className="admin-operations-queue__headline">
                <strong className="admin-operation-wrap">{item.summary.title}</strong>
                <span className="admin-operations-queue__severity">{item.severityLabel} · {item.stateLabel}</span>
              </span>
              <span className="nr-case-target">
                <strong>{item.clubId ? names.get(item.clubId) ?? "클럽명 확인 필요" : "플랫폼"}</strong>
                <time dateTime={item.firstObservedAt}>{formatOperationTime(item.firstObservedAt)} 감지</time>
              </span>
              <span className="rm-sr-only">
                <span>현재 상태 · {item.stateLabel}</span>
                <span>{item.sourceLabel}</span>
                <span>{item.impactLabel}</span>
                <span>{item.ageLabel}</span>
              </span>
            </button>
          ))}
          {!shortList && hasNextPage && onLoadMore ? (
            <button
              type="button"
              className="btn btn-secondary admin-operations-queue__more admin-operation-control--touch"
              disabled={loadingMore}
              onClick={onLoadMore}
            >
              {loadingMore ? "다음 항목을 불러오는 중" : "처리할 일 더 보기"}
            </button>
          ) : null}
        </div>
      )}
    </section>
  );
}
