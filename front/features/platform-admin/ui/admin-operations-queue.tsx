import { ReaderIcon } from "@readmates/design-system";
import { AdminClubNames } from "./admin-club-names";
import { useContext, useState } from "react";
import {
  formatOperationTime,
  formatObservationTime,
  type AdminOperationCaseView,
  type QueueCoverage,
} from "@/features/platform-admin/model/platform-admin-operations-model";

type Props = {
  items: readonly AdminOperationCaseView[];
  selectedCaseId: string | null;
  detailOpen?: boolean;
  onSelectCase: (caseId: string) => void;
  coverage?: QueueCoverage;
  filtered?: boolean;
  hasNextPage?: boolean;
  loadingMore?: boolean;
  loadMoreFailed?: boolean;
  onLoadMore?: () => void;
};

const SOURCE_ISSUE_LABELS: Record<string, string> = {
  PARTIAL: "일부 확인 불가",
  DISABLED: "정보 수집 꺼짐",
};

function emptyMessage(coverage: QueueCoverage, filtered: boolean) {
  if (coverage === "unknown") return "정보를 수집하지 못해 처리할 일이 있는지 알 수 없습니다.";
  if (coverage === "partial") return "확인된 범위에서 조건에 맞는 항목이 없습니다.";
  return filtered ? "현재 조건에 맞는 처리할 일이 없습니다." : "미해결 업무가 없습니다.";
}

export function AdminOperationsQueue({
  items,
  selectedCaseId,
  detailOpen = false,
  onSelectCase,
  coverage = "complete",
  filtered = false,
  hasNextPage = false,
  loadingMore = false,
  loadMoreFailed = false,
  onLoadMore,
}: Props) {
  const names = useContext(AdminClubNames);
  const [expanded, setExpanded] = useState(false);
  const ended = items.filter((item) => item.state === "RESOLVED");
  const excluded = ended.filter((item) => item.outOfScope).length;
  const resolved = ended.length - excluded;
  const shortList = !expanded && !selectedCaseId && items.length > 3;
  const loadedCount = `${coverage === "complete" ? "" : "확인된 "}${items.length}${hasNextPage ? "+" : ""}건`;
  // A lone case can be judged from the list. An open detail beside it already shows this text.
  const nextStep = items.length === 1 && !hasNextPage && !detailOpen && items[0].state !== "RESOLVED"
    ? items[0].summary.description : null;
  return (
    <section className="admin-operations-queue" aria-label="처리할 일 목록">
      <div className="admin-operations-queue__header" data-history={ended.length > 0}>
        <h2 className="h3">{ended.length ? "처리 현황" : "처리할 일"}</h2>
        <span>{ended.length
          ? `조회 ${items.length}건 · 해결 ${resolved}건${excluded ? " · 대상 제외 " + excluded + "건" : ""}${hasNextPage ? " · 다음 페이지 있음" : ""}`
          : !items.length && coverage === "unknown" ? "건수 확인 불가" : loadedCount}</span>
        {items.length > 3 && !selectedCaseId && (
          <button type="button" className="nr-show-cases" aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}>
            {expanded ? "세 건만 보기" : hasNextPage ? `${items.length}건 펼치기` : "모두 보기"}
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <p className="admin-operations-queue__empty">{emptyMessage(coverage, filtered)}</p>
      ) : (
        <div className="admin-operations-queue__list">
          <div className="nr-case-columns" aria-hidden="true"><span>시각</span><span>항목</span><span>대상 클럽</span><span>처리 상태</span></div>
          {(shortList ? items.slice(0, 3) : items).map((item) => (
            <button
              type="button"
              className="admin-operations-queue__row admin-operation-control--touch"
              data-state={item.state}
              data-severity={item.severity.toLowerCase()}
              data-scroll-marker={item.id === selectedCaseId ? "selected" : undefined}
              key={item.id}
              aria-pressed={item.id === selectedCaseId}
              aria-current={item.id === selectedCaseId ? "true" : undefined}
              onClick={() => onSelectCase(item.id)}
            >
              <span className="nr-case-target">
                <strong>{item.clubId ? names.get(item.clubId) ?? "클럽명 확인 필요" : "플랫폼"}</strong>
                {item.reopenCount > 0 && <span>다시 발생 {item.reopenCount}회</span>}
              </span>
              <span className="admin-operations-queue__headline">
                <strong className="admin-operation-wrap">{item.summary.title}</strong>
                <span className="admin-operations-queue__severity">
                  {item.state !== "RESOLVED" && `${item.closingNotice?.step ?? item.severityLabel} · `}{item.stateLabel}{item.assignedToMe && item.state !== "RESOLVED" && <span className="nr-owner-label"> · 내 담당</span>}
                </span>
              </span>
              <span className="nr-case-observed">
                <time dateTime={item.firstObservedAt} title={formatObservationTime(item.firstObservedAt)}>처음 발견 {item.ageLabel}</time>
                <time dateTime={item.lastObservedAt} title={formatObservationTime(item.lastObservedAt)}>
                  <span className="rm-sr-only">최근 확인 {formatObservationTime(item.lastObservedAt)}</span>
                  <span aria-hidden="true">{formatOperationTime(item.lastObservedAt)}</span>
                </time>
                {item.source.status !== "AVAILABLE" && (
                  <span>{SOURCE_ISSUE_LABELS[item.source.status] ?? "현재 상태 확인 불가"}</span>
                )}
              </span>
              <span className="nr-case-reason">
                {item.state === "RESOLVED" ? "처리 이력"
                  : !nextStep?.startsWith(item.closingLabel ?? item.impactLabel) && (item.closingLabel ?? item.impactLabel)}
                {nextStep && <span className="nr-case-next">{nextStep}</span>}
                {item.state === "SNOOZED" && item.snoozedUntil && (
                  <time className="nr-case-deadline" dateTime={item.snoozedUntil}>
                    보류 종료 {formatObservationTime(item.snoozedUntil)}
                  </time>
                )}
              </span>
              <span aria-hidden="true" className="nr-admin-row-arrow"><ReaderIcon name="next" size={16} /></span>
              <span className="rm-sr-only">
                <span>현재 상태 · {item.stateLabel}</span>
                <span>{item.sourceLabel}</span>
              </span>
            </button>
          ))}
          {!shortList && loadMoreFailed && !loadingMore && (
            <p className="nr-case-result" role="alert">다음 업무를 불러오지 못했습니다.</p>
          )}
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
