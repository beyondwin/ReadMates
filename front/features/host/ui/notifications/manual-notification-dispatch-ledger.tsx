import { type CSSProperties } from "react";
import { formatDateTimeLabel } from "@/shared/ui/readmates-display";
import type { ManualNotificationDispatchListItem } from "@/features/host/model/host-view-types";
import { eventLabels, eventOutboxStatusBadgeClass } from "./notification-formatters";
import { manualAudienceLabels, manualChannelLabels } from "./manual-notification-labels";

export type ManualNotificationDispatchLedgerProps = {
  dispatches: ManualNotificationDispatchListItem[];
  variant?: "recent" | "full";
  sessionHistory?: boolean;
  limit?: number;
  hasMore?: boolean;
  loading?: boolean;
  onLoadMore?: () => Promise<unknown>;
};

export function ManualNotificationDispatchLedger({
  dispatches,
  variant = "full",
  sessionHistory = false,
  limit,
  hasMore = false,
  loading = false,
  onLoadMore,
}: ManualNotificationDispatchLedgerProps) {
  const visibleDispatches = variant === "recent"
    ? dispatches.slice(0, Math.max(0, limit ?? 3))
    : dispatches;
  const showPagination = variant === "full" && hasMore && onLoadMore;
  const titleId = `manual-dispatch-ledger-${variant}-title`;
  const title = variant === "recent" ? "최근 수동 발송" : "전체 수동 발송";

  return (
    <section className="surface" aria-labelledby={titleId} style={{ padding: 22, marginBottom: 20 }}>
      <div className="row-between" style={{ gap: 12, alignItems: "baseline", flexWrap: "wrap" }}>
        <h2 id={titleId} className="h3 editorial" style={{ margin: 0 }}>
          {sessionHistory ? "이번 회차의 수동 발송 요청" : title}
        </h2>
      </div>
      {visibleDispatches.length === 0 ? (
        <p className="small" style={{ color: "var(--text-2)", margin: "12px 0 0" }}>
          아직 수동 발송 기록이 없습니다.
        </p>
      ) : (
        <div className="stack" style={{ "--stack": "0px", marginTop: 10 } as CSSProperties}>
          {visibleDispatches.map((dispatch, index) => (
            <article
              key={dispatch.manualDispatchId}
              className="rm-notification-dispatch-row row-between"
              style={{
                gap: 14,
                alignItems: "flex-start",
                padding: "14px 0",
                borderTop: index === 0 ? undefined : "1px solid var(--line-soft)",
                flexWrap: "wrap",
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  <strong className="body" style={{ minWidth: 0 }}>
                    {eventLabels[dispatch.eventType]}
                  </strong>
                  {!sessionHistory && <span className="badge badge-accent badge-dot">수동</span>}
                  {!dispatch.delivery && <span className={eventOutboxStatusBadgeClass(dispatch.eventStatus)}>
                    {relayLabel(dispatch.eventStatus)}
                  </span>}
                  {dispatch.resend ? <span className="badge badge-warn badge-dot">재발송</span> : null}
                </div>
                <div className="tiny" style={{ color: "var(--text-2)", marginTop: 6 }}>
                  {!sessionHistory && <span>No.{String(dispatch.sessionNumber).padStart(2, "0")} · {dispatch.bookTitle} · </span>}
                  <span>{manualChannelLabels[dispatch.requestedChannels]}</span>
                  <span> · {manualAudienceLabels[dispatch.audience]}</span>
                  <span> · {dispatch.targetCount}명</span>
                </div>
                <RecordVersion dispatch={dispatch} />
                <DispatchOutcome dispatch={dispatch} />
                <div className="tiny" style={{ color: "var(--text-2)", marginTop: 5 }}>
                  {formatDateTimeLabel(dispatch.createdAt)} · 요청 {dispatch.eventId.slice(0, 8)}
                  {!sessionHistory && <> · {dispatch.requestedBy}</>}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
      {showPagination ? (
        <button
          type="button"
          className="btn btn-quiet btn-sm"
          disabled={loading}
          style={{ marginTop: 12 }}
          onClick={() => void onLoadMore()}
        >
          {loading ? "불러오는 중" : "수동 발송 더 보기"}
        </button>
      ) : null}
    </section>
  );
}

const sectionNames = new Map([
  ["SUMMARY", "요약"], ["HIGHLIGHTS", "하이라이트"], ["REVIEWS", "한줄평"], ["FEEDBACK", "피드백 문서"], ["VISIBILITY", "공개 범위"],
]);

function RecordVersion({ dispatch }: { dispatch: ManualNotificationDispatchListItem }) {
  const { eventType, announcedRecordVersion: announced, currentRecordVersion: current, sameRecordContent: same } = dispatch;
  if (eventType !== "SESSION_RECORD_UPDATED" && eventType !== "FEEDBACK_DOCUMENT_PUBLISHED") return null;
  if (current == null) return null;
  const message = announced == null || same == null
    ? `공지 당시 버전 미확인 · 현재 버전 ${current}`
    : announced === current
      ? `공지 당시와 현재 모두 버전 ${current}`
      : `공지 당시 버전 ${announced} · 현재 버전 ${current} · ${same ? "같은 내용" : "내용 변경"}`;
  const sections = dispatch.changedSections?.map(value => sectionNames.get(value)).filter(Boolean);
  return (
    <div className="small">
      <p>{same === false ? <strong>모임 기록 · {message}</strong> : <>모임 기록 · {message}</>}</p>
      {same === false && Boolean(sections?.length) && <p>바뀐 항목 · {sections?.join(", ")}</p>}
    </div>
  );
}

function DispatchOutcome({ dispatch }: { dispatch: ManualNotificationDispatchListItem }) {
  const counts = dispatch.delivery;
  if (!counts) return <p className="small">전달 결과 미확인</p>;
  const { appSent, emailSent, emailPending, emailRetry, emailStopped, emailSkipped, sourceUnavailable, nextRetryAt } = counts;
  const emailUnknown = counts.emailUnknown ?? 0;
  const emailRows = emailUnknown + emailSent + emailPending + emailRetry + emailStopped + emailSkipped + sourceUnavailable;
  const missing = appSent !== dispatch.expectedInAppCount || emailRows !== dispatch.expectedEmailCount;
  const waiting = dispatch.eventStatus === "PUBLISHED" && missing;
  return (
    <div className="nr-dispatch-outcome">
      {dispatch.eventStatus !== "PUBLISHED" && <strong>{relayLabel(dispatch.eventStatus)}</strong>}
      {waiting && <strong>전달 내역 확인 필요</strong>}
      {waiting && dispatch.eventStatus === "PUBLISHED" && (
        <small>중계는 끝났어요. 같은 공지를 다시 보내기 전에 전달 내역을 확인하세요.</small>
      )}
      {appSent > 0 && <span>앱 등록 {appSent}건</span>}
      {emailSent > 0 && <span>메일 수락 {emailSent}건</span>}
      {emailPending > 0 && <span>메일 처리 중 {emailPending}건</span>}
      {emailRetry > 0 && <strong>재시도 대기 {emailRetry}건</strong>}
      {emailUnknown > 0 && <strong>메일 수락 여부 불명 {emailUnknown}건</strong>}
      {emailStopped > 0 && <strong>중단 {emailStopped}건</strong>}
      {sourceUnavailable > 0 && <strong>원문 확인 필요 {sourceUnavailable}건</strong>}
      {emailSkipped > 0 && <span>수신 조건 변경으로 생략 {emailSkipped}건</span>}
      {emailRetry > 0 && nextRetryAt && <small>다음 재시도 예정 · {formatDateTimeLabel(nextRetryAt)}</small>}
      {missing && <small>발송 예정 수 · 앱 {dispatch.expectedInAppCount}건 · 메일 {dispatch.expectedEmailCount}건</small>}
    </div>
  );
}

function relayLabel(status: string) {
  switch (status) {
    case "PUBLISHED": return "중계 완료";
    case "PENDING": return "중계 대기";
    case "PUBLISHING": return "중계 중";
    case "FAILED": return "중계 실패";
    case "DEAD": return "중계 중단";
    default: return "확인 필요";
  }
}
