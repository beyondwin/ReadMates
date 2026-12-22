import { AdminPageHeading } from "../ui/admin-page-heading";
import { replayReasonTooLong } from "../model/platform-admin-notifications-model";
import { ReplayReceipt, type ReplayReceiptProps } from "./replay-receipt";
import { RecordDeliveryRecoveryForm } from "./record-delivery-recovery";
import { MailHandoffRow } from "./mail-handoff-row";
import { MailReconciliationForm } from "./mail-reconciliation";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type {
  AdminNotificationDelivery,
  AdminNotificationOperationsSnapshot,
  AdminNotificationOutboxEvent,
  AdminNotificationReplayPreview,
  MailWorkerActivity,
  MailReconciliation,
  MailHandoffRequest,
  RecordDeliveryRecovery,
} from "@/features/platform-admin/model/platform-admin-notifications-model";

type LedgerPage = {
  failed: boolean;
  retry: () => void;
  current?: string;
  next?: string | null;
  change: (cursor?: string) => void;
};

export type AdminNotificationsPageProps = {
  onRecoverRecord?: (request: RecordDeliveryRecovery) => Promise<void>;
  onHandoff?: (request: MailHandoffRequest) => Promise<void>;
  owner?: boolean;
  onReconcile?: (command: MailReconciliation) => Promise<void>;
  selectedEvent?: boolean;
  fromWaiting?: boolean;
  review?: "inspect" | "stopped";
  onSelectEvent?: (clubId: string, eventId: string) => void;
  onClearEvent?: () => void;
  mailStatus?: string;
  onMailChange?: (status: string) => void;
  scope?: ReactNode;
  scopeName?: string;
  scoped?: boolean;
  eventPage?: LedgerPage;
  deliveryPage?: LedgerPage;
  snapshot?: AdminNotificationOperationsSnapshot;
  retrySnapshot?: () => void;
  receipt?: ReplayReceiptProps;
  onCancelReplay?: () => void;
  events: AdminNotificationOutboxEvent[];
  deliveries: AdminNotificationDelivery[];
  focus: string | null;
  replayPreview: AdminNotificationReplayPreview | null;
  replayReason: string;
  canReplay: boolean;
  busy: boolean;
  error: string | null;
  success: string | null;
  onPreviewReplay: () => Promise<void>;
  onConfirmReplay: () => Promise<void>;
  onReplayReasonChange: (value: string) => void;
};

export function AdminNotificationsPage({
  owner, fromWaiting, onRecoverRecord, onHandoff, onReconcile, selectedEvent, review, onSelectEvent, onClearEvent, mailStatus, onMailChange,
  scope,
  scopeName,
  scoped,
  eventPage,
  deliveryPage,
  snapshot,
  retrySnapshot,
  receipt,
  onCancelReplay,
  events,
  deliveries,
  focus,
  replayPreview,
  replayReason,
  canReplay,
  busy,
  error,
  success,
  onPreviewReplay,
  onConfirmReplay,
  onReplayReasonChange,
}: AdminNotificationsPageProps) {
  const recoveryResult = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    if (fromWaiting && success) recoveryResult.current?.focus();
  }, [fromWaiting, success]);
  const [checking, setChecking] = useState<string>();
  const canCheck = (row: AdminNotificationDelivery) => selectedEvent && onReconcile && !receipt && !replayPreview &&
    row.channel === "EMAIL" && !!row.attemptSuffix && (
      (row.status === "DEAD" && row.safeErrorCode === "mail_ambiguous" && !row.providerDecision) ||
      (row.reviewId && ((row.status === "SENT" && row.providerDecision === "ACCEPTED") ||
        (row.status === "DEAD" && row.providerDecision === "REJECTED" && row.safeErrorCode === "mail_permanent")))
    );
  const checkKey = (row: AdminNotificationDelivery) => [row.deliveryId, row.reviewId, row.attemptSuffix].join("/");
  const held = deliveries.find(row => checkKey(row) === checking && canCheck(row));
  const previewSummary = useRef<HTMLDivElement>(null);
  const previewButton = useRef<HTMLButtonElement>(null);
  const cancelled = useRef(false);
  useLayoutEffect(() => {
    if (replayPreview?.previewId) previewSummary.current?.focus();
    else if (cancelled.current) previewButton.current?.focus();
    cancelled.current = false;
  }, [replayPreview?.previewId]);

  const tooLong = replayReasonTooLong(replayReason);
  const confirmDisabled = tooLong || !replayPreview?.matchedCount || !replayReason.trim() || !canReplay || busy;

  const waiting = mailStatus === "WAITING";
  const unassigned = mailStatus === "UNASSIGNED" || mailStatus === "OWNER_FREE";
  const ownerReview = mailStatus === "OWNER_REVIEW" || mailStatus === "OWNER_FREE";
  const pendingReview = mailStatus === "HELD" || unassigned || ownerReview;
  const filterHolds = (free: boolean, review: boolean) =>
    onMailChange?.(review ? free ? "OWNER_FREE" : "OWNER_REVIEW" : free ? "UNASSIGNED" : "HELD");
  const empty = !waiting && !pendingReview && Boolean(snapshot && !events.length && !deliveries.length && !error && !focus &&
    [snapshot.outboxSummary, snapshot.deliverySummary].every((summary) =>
      summary.pending === 0 && summary.active === 0 && summary.failed === 0 && summary.dead === 0 &&
      summary.sentOrPublishedLast24h === 0
    ) &&
    Object.values(snapshot.relaySummary).every((count) => count === 0) &&
    !snapshot.recentManualDispatches.length &&
    !eventPage?.failed && !deliveryPage?.failed && !eventPage?.current && !deliveryPage?.current &&
    !eventPage?.next && !deliveryPage?.next && !snapshot.failureClusters.length && !receipt && !replayPreview);
  const selected = selectedEvent ? events[0] : undefined;
  const openEvent = (row: AdminNotificationOutboxEvent | AdminNotificationDelivery) =>
    !selectedEvent && onSelectEvent && (
      <button type="button" className="nr-mail-open" disabled={busy} onClick={() => onSelectEvent(row.club.clubId, row.eventId)}>
        이 요청만 보기
      </button>
    );
  const ledger = (
    <>
      {waiting && <p className="small">중계를 마친 뒤 전달 내역이 없는 수동 요청입니다. 2분부터 지연으로 표시합니다. 15초마다 갱신합니다.</p>}
      {(!mailStatus || waiting) && (!selected || receipt || replayPreview) && <LedgerSection page={eventPage}
        title={waiting ? "전달을 기다리는 요청" : "발송 요청"}
        empty={waiting ? "전달 시작을 기다리는 요청이 없습니다." : "발송 요청이 없습니다."}>
        {events.map((event) => (
          <article key={event.eventId} className="admin-notifications__row" data-failure={Boolean(event.safeErrorCode)}>
            <div>
              <p className="admin-notifications__row-title">
                {event.club.name} · {eventLabel(event)}
              </p>
              <p className="small muted">
                {event.source === "HOST_CONFIRMED" ? "호스트 확인" : event.source === "MANUAL" ? "직접 발송" : "자동 발송"}
                {event.attemptCount > 0 && ` · 시도 ${event.attemptCount}`} · {formatTimestamp(event.createdAt)}
                {!selectedEvent && ` · 요청 ${event.eventId.slice(0, 8)}`}
              </p>
              {event.waitingSeconds != null && <DeliveryWait seconds={event.waitingSeconds} />}
              {openEvent(event)}
            </div>
            <span className="platform-admin-domain-status">{event.waitingSeconds != null ? "중계 완료" : statuses[event.status] ?? event.status}</span>
            {event.safeErrorCode ? (
              <span className="admin-notifications__safe-code">{failureLabel(event.safeErrorCode)}</span>
            ) : null}
          </article>
        ))}
      </LedgerSection>}

      {pendingReview && (
        <div>
          {onMailChange && <div className="nr-hold-filters">
            <label className="nr-hold-filter">
              <input type="checkbox" checked={unassigned} disabled={busy}
                onChange={e => filterHolds(e.target.checked, ownerReview)} />
              담당자 없는 메일만
            </label>
            {owner && <label className="nr-hold-filter">
              <input type="checkbox" checked={ownerReview} disabled={busy}
                onChange={e => filterHolds(unassigned, e.target.checked)} />
              소유자 확인 필요
            </label>}
          </div>}
          <p className="small">보류된 지 오래된 순서입니다. 24시간부터 장기 보류로 표시해요. 메일 서비스 기록을 확인하기 전에는 다시 보내지 마세요.</p>
        </div>
      )}
      {!waiting && <LedgerSection page={deliveryPage} title={pendingReview ? "대조 대기" : "전달 이력"}
        empty={ownerReview ? "선택한 조건에 맞는 소유자 확인 요청이 없습니다." : unassigned ? "담당자 없는 보류 메일이 없습니다." : pendingReview ? "대조를 기다리는 메일이 없습니다." : "전달 이력이 없습니다."}>
        {deliveries.map((delivery) => (
          <article key={delivery.deliveryId} className="admin-notifications__row" data-failure={Boolean(delivery.safeErrorCode)}>
            <div>
              <p className="admin-notifications__row-title">
                {delivery.eventType && !selectedEvent
                  ? `${delivery.club.name} · ${eventLabel(delivery)}`
                  : `${selectedEvent ? "" : delivery.club.name + " · "}${delivery.channel === "EMAIL" ? "이메일" : "앱 알림"} · ${delivery.maskedRecipient ?? "수신자 비공개"}`}
              </p>
              <p className="small muted">
                {delivery.eventType && !selectedEvent && <>
                  {delivery.channel === "EMAIL" ? "이메일" : "앱 알림"} · {delivery.maskedRecipient ?? "수신자 비공개"}<br />
                </>}
                {delivery.attemptCount > 0 && `시도 ${delivery.attemptCount} · `}{formatTimestamp(delivery.updatedAt)}
                {!selectedEvent && ` · 요청 ${delivery.eventId.slice(0, 8)}`}
              </p>
              {delivery.safeErrorCode === "mail_ambiguous" && delivery.heldMinutes != null && (
                <p className="small"><strong>{holdDuration(delivery.heldMinutes)}</strong></p>
              )}
              {(pendingReview || selectedEvent) && delivery.status === "DEAD" &&
                delivery.safeErrorCode === "mail_ambiguous" && delivery.handoff && !replayPreview && !receipt && (
                <MailHandoffRow key={`${delivery.handoff.key}/${delivery.handoff.version}`}
                  delivery={delivery} handoff={delivery.handoff} onChange={onHandoff}
                  owner={owner} busy={busy} formatTime={formatTimestamp} />
              )}
              {openEvent(delivery)}
              {delivery.providerDecision && (delivery.status === "DEAD" || delivery.status === "SENT") && (
                <p className="small">소유자 대조 완료 · {delivery.providerDecision === "ACCEPTED" ? "수락 확인" : "최종 거절 확인"}</p>
              )}
              {canCheck(delivery) && (
                <button className="nr-mail-open" type="button" disabled={busy} onClick={() => setChecking(checkKey(delivery))}>
                  {delivery.providerDecision ? "대조 결과 정정" : "발송 기록 대조"}
                </button>
              )}
              {(selectedEvent || pendingReview) && delivery.safeErrorCode === "mail_ambiguous" && !delivery.attemptSuffix &&
                <p className="small">대조할 발송 번호가 없어 보류를 유지합니다.</p>}
            </div>
            <span className="platform-admin-domain-status">{delivery.safeErrorCode === "mail_ambiguous" ? "수락 여부 불명"
                : review && delivery.status === "SENT" ? delivery.channel === "EMAIL" ? "메일 수락" : "앱 등록"
                : review && delivery.status === "FAILED" ? "재시도 대기" : statuses[delivery.status] ?? delivery.status}</span>
            {delivery.safeErrorCode ? (
              <span className="admin-notifications__safe-code">{failureLabel(delivery.safeErrorCode)}</span>
            ) : null}
          </article>
        ))}
      </LedgerSection>}
    </>
  );

  return (
    <section className="admin-notifications" aria-labelledby="admin-notifications-title">
      <AdminPageHeading id="admin-notifications-title" title="알림 발송" generatedAt={snapshot?.generatedAt} />

      {focus ? <FocusBanner focus={focus} /> : null}
      {error ? (
        <p className="admin-notifications__error" role="alert">
          {error}
        </p>
      ) : null}
      {success && !fromWaiting ? (
        <p className="admin-notifications__success" role="status">
          {success}
        </p>
      ) : null}

      {held && onReconcile ? (
        <MailReconciliationForm key={checkKey(held)} delivery={held} onSave={onReconcile}
          busy={busy} onClose={() => setChecking(undefined)} />
      ) : <>
      {snapshot?.mailWorker && !receipt && !replayPreview && (
        <WorkerActivity worker={snapshot.mailWorker} refresh={retrySnapshot} />
      )}
      {scope && <div className="nr-mail-scope">{scope}</div>}
      {!receipt && !replayPreview && !selectedEvent && !scoped && onMailChange && !!snapshot?.deliverySummary.held && (
        <p className="small"><strong>전체 클럽 대조 대기 {snapshot.deliverySummary.held}건
          {snapshot.deliverySummary.heldOverDay != null && ` · 24시간 이상 ${snapshot.deliverySummary.heldOverDay}건`}</strong></p>
      )}
      {!receipt && !replayPreview && !selectedEvent && !scoped && !!snapshot?.outboxSummary.waitingOverTwoMinutes && (
        <p className="small"><strong>전체 클럽 전달 지연 {snapshot.outboxSummary.waitingOverTwoMinutes}건 · 중계 후 2분 이상</strong></p>
      )}
      {!receipt && !replayPreview && !selectedEvent && onMailChange && (
        <div className="nr-mail-modes" role="group" aria-label="전달 이력 조회">
          {([["", "전체 내역"], ["WAITING", "전달 시작 대기"], ["HELD", "대조 대기 메일"], ["DEAD", "재시도 중단 메일"], ["FAILED", "재시도 대기 메일"]] as const).map(([value, label]) =>
            <button type="button" key={value} disabled={busy} aria-pressed={(pendingReview ? "HELD" : mailStatus ?? "") === value}
              onClick={() => onMailChange(value)}>{label}</button>)}
        </div>
      )}
      {!receipt && selectedEvent && (
        <div className="nr-mail-selection" role="region" aria-label="선택한 발송 요청">
          {selected && <div>
            <strong>{eventLabel(selected)} · 요청 {selected.eventId.slice(0, 8)}</strong>
            <p>{formatTimestamp(selected.createdAt)} · {review && selected.status === "PUBLISHED" ? "중계 완료" : statuses[selected.status] ?? selected.status}</p>
            {review && selected.status === "FAILED" && selected.nextAttemptAt && <p>중계 재시도 예정 · {formatTimestamp(selected.nextAttemptAt)}</p>}
            {fromWaiting && success && (
              <p ref={recoveryResult} role="status" tabIndex={-1} className="admin-notifications__success">{success}</p>
            )}
            {selected.waitingSeconds == null && !fromWaiting && <p>{review === "inspect" ? "전달 내역만 확인합니다. 처리가 늦어지면 같은 공지를 다시 보내기 전에 작업자 상태를 확인하세요."
              : review === "stopped" ? "이 요청에서 중단된 메일만 복구할 수 있어요. 자동 재시도 대기 중인 메일은 제외합니다."
              : "이 요청에서 실패한 이메일만 확인합니다. 앱 알림과 다른 요청은 그대로 둡니다."}</p>}
            {!success && selected.waitingSeconds != null && !deliveries.length && !deliveryPage?.failed && (
              <>
                <DeliveryWait seconds={selected.waitingSeconds} />
                {owner && onRecoverRecord && review === "inspect" && !replayPreview && !deliveryPage?.next && (
                  <RecordDeliveryRecoveryForm
                    key={[selected.eventId, selected.manualDispatch?.manualDispatchId,
                      selected.manualDispatch?.expectedInAppCount, selected.manualDispatch?.expectedEmailCount].join("/")}
                    event={selected} busy={busy} recover={onRecoverRecord}
                  />
                )}
              </>
            )}
            {!success && selected.waitingSeconds == null && selected.status === "PUBLISHED" && !deliveries.length && !deliveryPage?.failed && (
              <p>아직 전달 내역이 없습니다. 발송 요청 완료만으로 전달 여부를 알 수 없습니다.</p>
            )}
            {selected.safeErrorCode && <p>{failureLabel(selected.safeErrorCode)}</p>}
          </div>}
          <button type="button" disabled={busy} className="nr-mail-open" onClick={onClearEvent}>{(fromWaiting || selected?.waitingSeconds != null) && review === "inspect" ? "목록으로 돌아가기" : "클럽 내역으로"}</button>
        </div>
      )}
      {empty ? <p className="nr-no-mail">조회한 범위에 발송 내역이 없어요.</p> : !receipt && !replayPreview && ledger}
      {!empty && !mailStatus && selected?.waitingSeconds == null && (review !== "inspect" || receipt) && <div className="nr-mail-review">
        <section className="admin-notifications__panel" aria-labelledby="admin-notifications-replay-title">
          <div className="admin-notifications__panel-heading">
            <h2 id="admin-notifications-replay-title" className="h3 editorial">
              {receipt ? "재처리 결과" : review === "stopped" ? "중단된 메일만 다시 보내기" : selectedEvent ? "이 요청만 다시 보내기" : "다시 보내기"}{review !== "stopped" && ` · ${scopeName}`}
            </h2>
            {busy ? <span className="platform-admin-domain-status">처리 중</span> : null}
          </div>
          {receipt ? (
            <ReplayReceipt {...receipt} />
          ) : (
            <>
              {!canReplay ? <p className="muted">권한과 조회 상태를 확인한 뒤 재처리할 수 있습니다.</p> : null}
              {replayPreview ? (
                <div
                  ref={previewSummary}
                  className="admin-notifications__preview"
                  role="group"
                  aria-label="재처리 대상 확인"
                  tabIndex={-1}
                >
                  <p>
                    대상 <strong>{replayPreview.matchedCount}</strong>건 · 제외 {replayPreview.excludedCount}건
                  </p>
                  {replayPreview.warnings.map((warning) => (
                    <p key={warning}>{exclusions[warning] ?? "실패 정보를 확인할 수 없어 제외했습니다."}</p>
                  ))}
                  <p className="small muted">만료 {formatTimestamp(replayPreview.expiresAt)}</p>
                </div>
              ) : (
                <p className="muted">
                  {review !== "stopped" && <>
                    {!selectedEvent && "모든 발송 요청을 대상으로 합니다. "}실패한 이메일만 다시 보낼 수 있습니다.{" "}
                  </>}대상과 제외 내역을 확인한 뒤 사유를 적어 주세요.
                </p>
              )}
              {replayPreview?.matchedCount === 0 && <p>지금 다시 보낼 이메일이 없습니다.</p>}
              {Boolean(replayPreview?.matchedCount) && (
                <label className="admin-notifications__reason">
                  <span>처리 사유</span>
                  <textarea
                    aria-invalid={tooLong}
                    aria-describedby={tooLong ? "replay-limit" : undefined}
                    disabled={!canReplay || busy}
                    value={replayReason}
                    onChange={(event) => onReplayReasonChange(event.currentTarget.value)}
                    rows={3}
                    placeholder="예: 메일 서비스 복구 후 실패한 알림 다시 보내기"
                  />
                </label>
              )}
              {tooLong && (
                <p role="alert" id="replay-limit">
                  처리 사유를 500자, 1,000바이트 이내로 줄여 주세요.
                </p>
              )}
              <div className="admin-notifications__actions">
                {replayPreview && onCancelReplay ? (
                  <button className="btn btn-quiet btn-sm" type="button" onClick={() => {
                    cancelled.current = true;
                    onCancelReplay();
                  }}>
                    검토 취소
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={!canReplay || busy}
                    ref={previewButton}
                    onClick={() => void onPreviewReplay()}
                  >
                    대상 확인
                  </button>
                )}
                {Boolean(replayPreview?.matchedCount) && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={confirmDisabled}
                    onClick={() => void onConfirmReplay()}
                  >
                    재처리 확정
                  </button>
                )}
              </div>
            </>
          )}
        </section>
      </div>}
      <details className="nr-mail-summary" open={!empty && !scoped && !receipt} key={receipt ? "result" : "start"}>
        <summary>전체 클럽 집계</summary>
        {snapshot ? (
          <div className="admin-notifications__summary" aria-label="알림 운영 요약">
            <Metric label="발송 대기" value={snapshot.outboxSummary.pending} />
            <Metric label="발송 실패" value={snapshot.outboxSummary.failed + snapshot.outboxSummary.dead} />
            <Metric label="전달 대기" value={snapshot.deliverySummary.pending} />
            <Metric label={snapshot.deliverySummary.held == null ? "전달 실패·보류" : "전달 실패"}
              value={snapshot.deliverySummary.failed + snapshot.deliverySummary.dead - (snapshot.deliverySummary.held ?? 0)} />
            <Metric
              label="중계 지연"
              value={snapshot.relaySummary.stalePublishing + snapshot.relaySummary.staleSending}
            />
          </div>
        ) : (
          <p role="alert">
            전체 집계를 확인할 수 없습니다.{" "}
            <button className="btn" onClick={retrySnapshot}>
              집계 다시 시도
            </button>
          </p>
        )}

        <section className="admin-notifications__panel" aria-labelledby="admin-notifications-failures-title">
          <h2 id="admin-notifications-failures-title" className="h3 editorial">
            전체 클럽의 실패·보류 유형
          </h2>
          {!snapshot ? (
            <p>집계를 다시 확인하세요.</p>
          ) : snapshot.failureClusters.length > 0 ? (
            <ul className="admin-notifications__cluster-list">
              {snapshot.failureClusters.map((cluster) => (
                <li key={`${cluster.status}-${cluster.safeErrorCode}`}>
                  <span>{failureLabel(cluster.safeErrorCode)}</span>
                  <strong>{cluster.count}</strong>
                  <em>{cluster.safeErrorCode === "mail_ambiguous" ? "대조 대기" : statuses[cluster.status] ?? cluster.status}</em>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">집계된 실패나 보류가 없습니다.</p>
          )}
        </section>
      </details>

      {(receipt || replayPreview) && ledger}
      </>}
    </section>
  );
}

const failureLabels: Record<string, string> = {
  mail_permanent: "메일 서비스가 발송을 거절했습니다",
  mail_retryable: "메일 서비스 일시 오류",
  mail_ambiguous: "중복 방지를 위해 재발송에서 제외했어요. 메일 서비스 기록을 확인하세요.",
  delivery_expired: "발송 기한 만료",
  delivery_content_invalid: "수신자 또는 본문 확인 필요",
  provider_timeout: "메일 서비스 응답 지연",
  mailbox_unavailable: "수신함 사용 불가",
  provider_delivery_error: "메일 서비스 오류",
  delivery_state_error: "발송 상태 기록 오류",
};

function failureLabel(code: string) {
  return failureLabels[code] ?? "발송 원인 확인 필요";
}

function eventLabel(row: AdminNotificationOutboxEvent | AdminNotificationDelivery) {
  const number = row.sessionNumber ? row.sessionNumber + "회 · " : "";
  return number + (eventsKo[row.eventType ?? ""] ?? "기타 알림");
}

const eventsKo: Record<string, string> = {
  NEXT_BOOK_PUBLISHED: "다음 책 안내",
  SESSION_REMINDER_DUE: "모임 알림",
  FEEDBACK_DOCUMENT_PUBLISHED: "피드백 공유",
  SESSION_RECORD_UPDATED: "모임 기록 변경",
  REVIEW_PUBLISHED: "서평 공개",
  AI_GENERATION_READY: "피드백 초안 준비",
};

const exclusions: Record<string, string> = {
  MAIL_AMBIGUOUS: "이전 발송 여부가 불확실한 메일은 중복 발송을 막기 위해 제외했습니다.",
  DELIVERY_EXPIRED: "보낼 수 있는 기한이 지난 메일을 제외했습니다.",
  DELIVERY_CONTENT_INVALID: "수신자나 내용이 올바르지 않은 메일을 제외했습니다.",
  CHANNEL_NONCANONICAL: "이메일 이외의 채널을 제외했습니다.",
  STATUS_NONCANONICAL: "발송 상태를 확인할 수 없는 메일을 제외했습니다.",
};

const statuses: Record<string, string> = {
  FAILED: "실패",
  DEAD: "재시도 중단",
  PENDING: "대기",
  PUBLISHED: "발송 요청 완료",
  PUBLISHING: "발송 요청 중",
  SENT: "발송 완료",
  SENDING: "전달 중",
  SKIPPED: "제외",
};

const workerLabels: Record<string, string> = {
  COMPLETED: "최근 실행 완료",
  STARTED: "실행 시작",
  STALE: "실행 기록 지연",
  FAILED: "작업 실행 실패",
  UNOBSERVED: "아직 실행 기록 없음",
};

function WorkerActivity({ worker, refresh }: { worker: MailWorkerActivity; refresh?: () => void }) {
  const { state, startedAt, completedAt, failedAt, processedCount } = worker;
  const investigate = state === "STALE" || state === "FAILED";
  return (
    <section className="nr-worker" aria-label="메일 작업자" data-alert={investigate}>
      <div className="nr-worker-heading">
        <div>
          <span>전체 클럽 · 메일 작업자</span>
          <strong>{Object.hasOwn(workerLabels, state) ? workerLabels[state] : "실행 상태 미확인"}</strong>
        </div>
        {refresh && <button className="btn btn-quiet btn-sm" type="button" onClick={refresh}>실행 기록 새로고침</button>}
      </div>
      {investigate && <p>{state === "STALE"
        ? "최근 실행 신호가 늦어요. 작업자와 기록 저장 상태를 확인하세요."
        : "최근 작업이 끝나지 못했어요. 작업 오류와 대기 중인 메일을 확인하세요."}</p>}
      {state === "UNOBSERVED" && <p>작업자 설정과 첫 실행 여부를 확인하세요.</p>}
      {startedAt && <p>최근 시작 · {formatTimestamp(startedAt)}</p>}
      {completedAt && <p>최근 완료 · {formatTimestamp(completedAt)}{processedCount != null && ` · 가져온 메일 ${processedCount}건`}</p>}
      {failedAt && <p>최근 오류 · {formatTimestamp(failedAt)}</p>}
    </section>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <article className="surface admin-notifications__metric">
      <p className="tiny muted">{label}</p>
      <strong className="editorial">{value}</strong>
    </article>
  );
}

function FocusBanner({ focus }: { focus: string }) {
  const copy =
    focus === "outbox_backlog"
      ? "발송 지연이 감지됐습니다. 실패 유형과 대기 중인 요청을 확인하세요."
      : focus === "notification_dispatch_success"
        ? "최근 발송 결과와 실패 유형을 확인하세요."
        : "서비스 상태에서 이동했습니다.";
  return <p className="admin-notifications__focus">{copy}</p>;
}

function LedgerSection({
  title,
  empty,
  children,
  page,
}: {
  page?: LedgerPage;
  title: string;
  empty: string;
  children: ReactNode[];
}) {
  return (
    <section
      className="admin-notifications__ledger"
      aria-labelledby={`${title.replace(/\s+/g, "-").toLowerCase()}-title`}
    >
      <h2 id={`${title.replace(/\s+/g, "-").toLowerCase()}-title`} className="h3 editorial">
        {title}
      </h2>
      {page?.failed ? (
        <button type="button" className="btn" onClick={() => page.retry()}>
          {title} 다시 시도
        </button>
      ) : children.length > 0 ? (
        <div className="admin-notifications__rows">{children}</div>
      ) : (
        <p className="muted">{empty}</p>
      )}
      {page?.current && (
        <button className="btn btn-quiet" onClick={() => page.change()}>
          {title} 처음으로
        </button>
      )}
      {page?.next && (
        <button className="btn btn-quiet" onClick={() => page.change(page.next ?? undefined)}>
          {title} 다음 보기
        </button>
      )}
    </section>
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

function holdDuration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  if (hours < 1) return minutes === 0 ? "방금 보류됨" : `보류 후 ${minutes}분 경과`;
  if (hours < 24) return `보류 후 ${hours}시간 경과`;
  const remainder = hours % 24;
  return `장기 보류 · ${Math.floor(hours / 24)}일${remainder ? ` ${remainder}시간` : ""} 경과`;
}

function DeliveryWait({ seconds }: { seconds: number }) {
  const delayed = seconds >= 120;
  const elapsed = seconds < 60 ? "1분 미만" : Math.floor(seconds / 60) + "분 경과";
  return (
    <div className="small">
      <strong>{delayed ? "전달 지연" : "전달 시작 대기"} · {elapsed}</strong>
      <p>{delayed
        ? "요청한 채널에 아직 전달 내역이 없습니다. 알림 처리 서버의 연결을 확인하고 재발송은 보류하세요."
        : "전달 내역이 생길 때까지 같은 공지를 다시 보내지 마세요."}</p>
    </div>
  );
}
