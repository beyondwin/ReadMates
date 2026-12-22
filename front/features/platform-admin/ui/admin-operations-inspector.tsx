import { AdminClubNames } from "./admin-club-names";
import { CaseNextRole, CaseOwner } from "./admin-operations-queue";
import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";
import {
  formatObservationTime,
  operationCasePath,
  sourceObservation,
  type AdminOperationCaseView,
  type OperationHistoryEvent,
} from "@/features/platform-admin/model/platform-admin-operations-model";

type Props = {
  selectedCase: AdminOperationCaseView | null;
  history: readonly OperationHistoryEvent[];
  elapsed?: string | null;
  lifecycleControls: ReactNode;
  detailLoading?: boolean;
  detailUnavailable?: boolean;
  permissionDenied?: boolean;
  focusDetail?: boolean;
};

const HISTORY_LABELS: Record<string, string> = {
  OPERATOR_ACKNOWLEDGED: "운영자가 확인함",
  OPERATOR_SNOOZED: "운영자가 보류함",
  OPERATOR_RESOLVED: "운영자가 해결로 표시",
  SIGNAL_OPENED: "신호가 처음 감지됨",
  SIGNAL_REOPENED: "문제 신호 다시 발생",
  SIGNAL_CLEARED: "문제 신호 사라짐",
  CLOSING_CLUB_SUSPENDED: "제외 당시 클럽 정지 확인",
  CLOSING_OUT_OF_SCOPE: "마감 확인 대상에서 제외됨",
};

const SOURCE_DETAIL_LABELS: Record<string, string> = {
  CLUB_READINESS: "클럽 운영에서 확인",
  NOTIFICATION: "알림 운영에서 확인",
  AI_JOB: "AI 작업에서 확인",
  CLOSING_RISK: "마감 운영에서 확인",
};

const CASE_STATE_LABELS: Record<string, string> = {
  OPEN: "미확인",
  ACKNOWLEDGED: "확인됨",
  SNOOZED: "보류됨",
  RESOLVED: "해결됨",
};

/** Mount it with the case ID as key, so that a result never carries over to another case. */
function CaseLinkCopy({ path }: { path: string }) {
  const url = new URL(path, window.location.origin).href;
  const [result, setResult] = useState<"copied" | "failed" | null>(null);
  const latestAttempt = useRef(0);

  async function copy() {
    const attempt = ++latestAttempt.current;
    setResult(null);
    let outcome: "copied" | "failed" = "copied";
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      outcome = "failed";
    }
    if (attempt === latestAttempt.current) setResult(outcome);
  }

  return (
    <div className="nr-case-link">
      <button type="button" className="btn btn-secondary admin-operation-control--touch" onClick={() => void copy()}>
        업무 링크 복사
      </button>
      <span aria-live="polite">
        {result === "copied" ? "복사했습니다." : result === "failed" ? "복사하지 못했습니다. 주소를 직접 복사하세요." : null}
      </span>
      {result === "failed" && (
        <input
          className="input"
          aria-label="업무 링크 주소"
          readOnly
          value={url}
          onFocus={(event) => event.currentTarget.select()}
          onClick={(event) => event.currentTarget.select()}
        />
      )}
    </div>
  );
}

export function AdminOperationsInspector({
  selectedCase,
  history,
  elapsed,
  lifecycleControls,
  detailLoading = false,
  detailUnavailable = false,
  permissionDenied = false,
  focusDetail = false,
}: Props) {
  const clubs = useContext(AdminClubNames);
  const detailLinkRef = useRef<HTMLAnchorElement>(null);
  // Coming back from the club page puts focus on the link that opened it.
  useEffect(() => {
    if (focusDetail) detailLinkRef.current?.focus();
  }, [focusDetail]);
  if (!selectedCase) {
    return (
      <section className="admin-operations-inspector" aria-label="처리할 일 상세">
        <p className="admin-operations-inspector__empty">목록에서 처리할 일을 선택하세요.</p>
      </section>
    );
  }

  const casePath = operationCasePath(selectedCase.id);

  return (
    <section className="admin-operations-inspector" aria-label="처리할 일 상세">
      <header className="admin-operations-inspector__header">
        <div className="admin-operations-inspector__state-line">
          <CaseNextRole item={selectedCase} />
          {(!selectedCase.closingNotice || selectedCase.severity === "CRITICAL") && (
            <span>심각도 · {selectedCase.severityLabel}</span>
          )}
          <span>현재 상태 · {selectedCase.stateLabel}</span>
          {selectedCase.reopenCount > 0 ? <span>다시 발생 {selectedCase.reopenCount}회</span> : null}
        </div>
        <h2 className="h2 admin-operation-wrap">{selectedCase.summary.title}</h2>
        {selectedCase.closingNotice && <strong className="nr-notice-title">{selectedCase.closingNotice.label}</strong>}
        <p className="admin-operation-wrap">{selectedCase.summary.description}</p>
        {selectedCase.closingNotice?.evidence && <small className="nr-notice-data">{selectedCase.closingNotice.evidence}</small>}
      </header>

      <dl className="admin-operations-inspector__facts">
        <div>
          <dt>{selectedCase.clubId ? "대상 클럽" : "대상"}</dt>
          <dd>{selectedCase.clubId
            ? <Link to={"/admin/clubs/" + encodeURIComponent(selectedCase.clubId)}>{clubs.get(selectedCase.clubId) ?? "클럽명 확인 필요"}</Link>
            : "플랫폼"}</dd>
        </div>
        <div>
          <dt>{selectedCase.closingNotice ? "업무" : "영향 범위"}</dt>
          <dd>{selectedCase.closingNotice ? "회차 마감" : selectedCase.impactLabel}</dd>
        </div>
        {(selectedCase.assignedToMe || selectedCase.state !== "RESOLVED") && (
          <div><dt>운영 담당</dt><dd><CaseOwner item={selectedCase} fallback="내 담당 아님" /></dd></div>
        )}
        {selectedCase.state === "SNOOZED" && selectedCase.snoozedUntil && (
          <div><dt>보류 종료</dt><dd>{formatObservationTime(selectedCase.snoozedUntil)}</dd></div>
        )}
      </dl>

      <Link
        ref={detailLinkRef}
        className="btn btn-primary admin-operations-inspector__detail-link admin-operation-control--touch"
        to={selectedCase.closingNotice?.href ?? selectedCase.detailHref}
        state={selectedCase.closingNotice?.href ? undefined : selectedCase.returnState}
      >
        {selectedCase.closingNotice?.action ?? (selectedCase.outOfScope ? "클럽 상태 확인" : SOURCE_DETAIL_LABELS[selectedCase.sourceType] ?? "운영 상세에서 확인")}
      </Link>

      <div className="admin-operations-inspector__lifecycle" aria-label="처리 상태 관리">
        <h3 className="h3">상태 관리</h3>
        {detailLoading ? <p role="status">최신 상태를 확인하고 있습니다.</p> : null}
        {detailUnavailable && !permissionDenied ? (
          <p role="alert">상세 이력을 불러오지 못했습니다. 목록 정보는 계속 확인할 수 있습니다.</p>
        ) : null}
        {permissionDenied ? (
          <p className="admin-operations-inspector__permission" role="alert">
            상태 변경 권한이 더 이상 유효하지 않습니다. 새로고침 후 권한을 확인해 주세요.
          </p>
        ) : lifecycleControls ?? (
          <p className="admin-operations-inspector__permission">
            {selectedCase.state === "RESOLVED"
              ? selectedCase.outOfScope ? "다시 확인할 수 있을 때 미완료 업무가 남아 있으면 자동으로 열립니다." : "해결로 분류된 업무입니다."
              : "현재 역할은 상태 변경 없이 운영 근거만 확인할 수 있습니다."}
          </p>
        )}
      </div>

      {casePath && <CaseLinkCopy key={selectedCase.id} path={casePath} />}

      <dl className="admin-operations-inspector__facts nr-case-evidence">
        <div>
          <dt>발생 위치</dt>
          <dd>{selectedCase.sourceLabel}</dd>
        </div>
        <div>
          <dt>처음 발견</dt>
          <dd><time dateTime={selectedCase.firstObservedAt}>{formatObservationTime(selectedCase.firstObservedAt)}</time></dd>
        </div>
        {elapsed && !detailLoading && !detailUnavailable && !permissionDenied && (
          <div>
            <dt>이번 발생 후 경과</dt>
            <dd>{elapsed} · 미룬 시간 포함</dd>
          </div>
        )}
        <div>
          <dt>최근 확인</dt>
          <dd><time dateTime={selectedCase.lastObservedAt}>{formatObservationTime(selectedCase.lastObservedAt)}</time></dd>
        </div>
        <div>
          <dt>정보 수집 상태</dt>
          <dd>{sourceObservation(selectedCase.source)}</dd>
        </div>
        <div>
          <dt>관리 번호</dt>
          <dd><code className="admin-operation-wrap">{selectedCase.id}</code></dd>
        </div>
      </dl>

      <div className="admin-operations-inspector__history">
        <h3 className="h3">처리 이력</h3>
        {history.length === 0 ? (
          !detailLoading && !detailUnavailable && !permissionDenied && (
            <p className="admin-operations-inspector__empty">표시할 상태 변경 이력이 없습니다.</p>
          )
        ) : (
          <ol>
            {history.map((event) => (
              <li key={`${event.caseVersion}:${event.occurredAt}`}>
                <strong>{event.reasonCode === "SIGNAL_REOPENED" && event.fromState === "SNOOZED"
                  ? "보류 기간이 끝나 다시 열림"
                  : HISTORY_LABELS[event.reasonCode] ?? "상태 변경 기록"}</strong>
                <span>
                  {event.reasonCode === "CLOSING_OUT_OF_SCOPE" || event.reasonCode === "CLOSING_CLUB_SUSPENDED" ? "대상 제외" : CASE_STATE_LABELS[event.toState] ?? "상태 확인"} · {formatObservationTime(event.occurredAt)}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
