import { AdminPageHeading } from "../ui/admin-page-heading";
import { replayReasonTooLong } from "../model/platform-admin-notifications-model";
import { ReplayReceipt, type ReplayReceiptProps } from "./replay-receipt";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import type {
  AdminNotificationDelivery,
  AdminNotificationOperationsSnapshot,
  AdminNotificationOutboxEvent,
  AdminNotificationReplayPreview,
} from "@/features/platform-admin/model/platform-admin-notifications-model";

type LedgerPage = {
  failed: boolean;
  retry: () => void;
  current?: string;
  next?: string | null;
  change: (cursor?: string) => void;
};

export type AdminNotificationsPageProps = {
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

  const empty = Boolean(snapshot && !events.length && !deliveries.length && !error && !focus &&
    [snapshot.outboxSummary, snapshot.deliverySummary].every((summary) =>
      summary.pending === 0 && summary.active === 0 && summary.failed === 0 && summary.dead === 0 &&
      summary.sentOrPublishedLast24h === 0
    ) &&
    Object.values(snapshot.relaySummary).every((count) => count === 0) &&
    !snapshot.recentManualDispatches.length &&
    !eventPage?.failed && !deliveryPage?.failed && !eventPage?.current && !deliveryPage?.current &&
    !eventPage?.next && !deliveryPage?.next && !snapshot.failureClusters.length && !receipt && !replayPreview);
  const ledger = (
    <>
      <LedgerSection page={eventPage} title="발송 요청" empty="발송 요청이 없습니다.">
        {events.map((event) => (
          <article key={event.eventId} className="admin-notifications__row" data-failure={Boolean(event.safeErrorCode)}>
            <div>
              <p className="admin-notifications__row-title">
                {event.club.name} · {eventsKo[event.eventType] ?? "기타 알림"}
              </p>
              <p className="small muted">
                {event.source === "MANUAL" ? "직접 발송" : "자동 발송"} · 시도 {event.attemptCount} ·{" "}
                {formatTimestamp(event.updatedAt)}
              </p>
            </div>
            <span className="platform-admin-domain-status">{statuses[event.status] ?? event.status}</span>
            {event.safeErrorCode ? (
              <span className="admin-notifications__safe-code">{failureLabel(event.safeErrorCode)}</span>
            ) : null}
          </article>
        ))}
      </LedgerSection>

      <LedgerSection page={deliveryPage} title="전달 이력" empty="전달 이력이 없습니다.">
        {deliveries.map((delivery) => (
          <article key={delivery.deliveryId} className="admin-notifications__row" data-failure={Boolean(delivery.safeErrorCode)}>
            <div>
              <p className="admin-notifications__row-title">
                {delivery.club.name} · {delivery.channel === "EMAIL" ? "이메일" : "앱 알림"} ·{" "}
                {delivery.maskedRecipient ?? "수신자 비공개"}
              </p>
              <p className="small muted">
                시도 {delivery.attemptCount} · {formatTimestamp(delivery.updatedAt)}
              </p>
            </div>
            <span className="platform-admin-domain-status">{statuses[delivery.status] ?? delivery.status}</span>
            {delivery.safeErrorCode ? (
              <span className="admin-notifications__safe-code">{failureLabel(delivery.safeErrorCode)}</span>
            ) : null}
          </article>
        ))}
      </LedgerSection>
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
      {success ? (
        <p className="admin-notifications__success" role="status">
          {success}
        </p>
      ) : null}

      {scope && <div className="nr-mail-scope">{scope}</div>}
      {empty ? <p className="nr-no-mail">조회한 범위에 발송 내역이 없어요.</p> : !receipt && !replayPreview && ledger}
      {!empty && <div className="nr-mail-review">
        <section className="admin-notifications__panel" aria-labelledby="admin-notifications-replay-title">
          <div className="admin-notifications__panel-heading">
            <h2 id="admin-notifications-replay-title" className="h3 editorial">
              {receipt ? "재처리 결과" : "다시 보내기"} · {scopeName}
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
                  실패한 이메일만 다시 보낼 수 있습니다. 대상과 제외 내역을 확인한 뒤 사유를 적어 주세요.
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
            <Metric label="전달 실패" value={snapshot.deliverySummary.failed + snapshot.deliverySummary.dead} />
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
            전체 클럽의 실패 유형
          </h2>
          {!snapshot ? (
            <p>집계를 다시 확인하세요.</p>
          ) : snapshot.failureClusters.length > 0 ? (
            <ul className="admin-notifications__cluster-list">
              {snapshot.failureClusters.map((cluster) => (
                <li key={`${cluster.status}-${cluster.safeErrorCode}`}>
                  <span>{failureLabel(cluster.safeErrorCode)}</span>
                  <strong>{cluster.count}</strong>
                  <em>{statuses[cluster.status] ?? cluster.status}</em>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">집계된 실패가 없습니다.</p>
          )}
        </section>
      </details>

      {(receipt || replayPreview) && ledger}
    </section>
  );
}

const failureLabels: Record<string, string> = {
  mail_permanent: "메일 서비스가 발송을 거절했습니다",
  mail_retryable: "메일 서비스 일시 오류",
  mail_ambiguous: "이전 발송 여부 불확실",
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
