import { type ReactElement, useState } from "react";
import { formatDateTimeLabel } from "@/shared/ui/readmates-display";
import { manualAudienceLabels, manualChannelLabels } from "./manual-notification-labels";
import type { ManualNotificationPreviewResponse } from "@/features/host/model/host-view-types";

export type ManualNotificationPreviewConfirmationProps = {
  preview: ManualNotificationPreviewResponse;
  busy: boolean;
  presentation?: "centered" | "side-sheet";
  error?: string | null;
  onRefreshPreview?: () => Promise<unknown> | void;
  onConfirm: (resendConfirmed: boolean) => Promise<unknown> | void;
};

function NoticeComparison({ preview }: { preview: ManualNotificationPreviewResponse }) {
  const { comparison, audience, channels } = preview;
  if (!comparison) return null;
  const { inApp, email } = comparison;
  const label = comparison.eventType === "SESSION_RECORD_UPDATED" ? "모임 기록 수정" : "피드백 문서 공개";
  const changes = inApp && email && (inApp.added + inApp.removed + email.added + email.removed > 0);

  return (
    <section className="rm-notice-comparison" aria-label="발송 대상 변화">
      <strong>{!inApp || !email ? "직전 공지와 비교할 수 없어요"
        : changes ? "직전 공지와 대상이 달라요" : "직전 공지와 같은 대상이에요"}</strong>
      <p>직전 요청 · {label} · {formatDateTimeLabel(comparison.requestedAt)}</p>
      {inApp && email ? (
        <>
          <table aria-label="직전 공지와 대상 비교">
            <thead><tr><th scope="col">채널</th><th scope="col">유지</th><th scope="col">추가</th><th scope="col">제외</th></tr></thead>
            <tbody>
              {([["앱 알림", inApp], ["이메일", email]] as const).map(([name, row]) =>
                <tr key={name}><th scope="row">{name}</th><td>{row.kept}명</td><td>{row.added}명</td><td>{row.removed}명</td></tr>)}
            </tbody>
          </table>
          <p>이전 요청에 포함된 대상과 비교했어요. 실제 수신 여부는 알 수 없어요.</p>
        </>
      ) : <p>이전 대상 명단을 확인할 수 없어 이번 대상만 표시해요.</p>}
      <p>이번 기준 · {manualAudienceLabels[audience.baseGroup]} · {manualChannelLabels[channels.requested]}
        {audience.excludedCount > 0 && ` · 직접 제외 ${audience.excludedCount}명`}
        {audience.includedCount > 0 && ` · 직접 추가 ${audience.includedCount}명`}</p>
    </section>
  );
}

export function ManualNotificationPreviewPanel({
  preview,
  resendConfirmed,
  disabled,
  busy,
  confirmLabel,
  showTitle,
  presentation,
  error,
  onRefreshPreview,
  onResendConfirmedChange,
  onConfirm,
}: {
  preview: ManualNotificationPreviewResponse;
  resendConfirmed: boolean;
  disabled: boolean;
  busy: boolean;
  confirmLabel: string;
  showTitle: boolean;
  presentation: "centered" | "side-sheet";
  error?: string | null;
  onRefreshPreview?: () => Promise<unknown> | void;
  onResendConfirmedChange: (value: boolean) => void;
  onConfirm: () => void;
}) {
  if (presentation === "centered") {
    return (
      <section
        aria-label={showTitle ? undefined : "발송 전 확인"}
        aria-labelledby={showTitle ? "manual-notification-preview-title" : undefined}
        style={{ borderTop: "1px solid var(--line-soft)", paddingTop: 16 }}
      >
        {showTitle ? (
          <h3
            id="manual-notification-preview-title"
            className="h4 editorial"
            style={{ margin: 0 }}
          >
            발송 전 확인
          </h3>
        ) : null}
        <div className="row wrap" style={{ gap: 8, marginTop: 12 }}>
          <span className="badge badge-accent badge-dot">
            앱 알림 {preview.channels.inAppEligibleCount}명
          </span>
          <span className="badge badge-accent badge-dot">
            이메일 {preview.channels.emailEligibleCount}명
          </span>
          <span className="badge">
            최종 대상 {preview.audience.finalTargetCount}명
          </span>
        </div>
        <NoticeComparison preview={preview} />
        <div className="surface-subtle" style={{ marginTop: 14, padding: 12 }}>
          <p className="label" style={{ margin: 0 }}>
            {preview.template.subject}
          </p>
          <p
            className="small"
            style={{ margin: "6px 0 0", color: "var(--text-2)" }}
          >
            {preview.template.bodyPreview}
          </p>
        </div>
        {preview.warnings.map((warning) => (
          <p
            key={warning.code}
            role="status"
            className="small"
            style={{ color: "var(--text-2)", margin: "10px 0 0" }}
          >
            {warning.message}
          </p>
        ))}
        {preview.duplicates.requiresResendConfirmation ? (
          <div
            style={{
              marginTop: 14,
              padding: "12px 0",
              borderTop: "1px solid var(--line-soft)",
            }}
          >
            <p className="body" style={{ margin: 0, fontWeight: 700 }}>
              같은 공지를 이미 요청했어요. 전달 내역을 먼저 확인하세요.
            </p>
            <label className="row" style={{ gap: 8, marginTop: 10 }}>
              <input
                type="checkbox"
                checked={resendConfirmed}
                onChange={(event) =>
                  onResendConfirmedChange(event.currentTarget.checked)}
              />
              <span className="small">재발송을 확인했습니다</span>
            </label>
          </div>
        ) : null}
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={disabled || busy}
          style={{ marginTop: 14 }}
          onClick={onConfirm}
        >
          {busy ? "발송 요청 중" : confirmLabel}
        </button>
      </section>
    );
  }

  return (
    <section
      className="rm-notification-preview rm-notification-preview--side-sheet"
      aria-label={showTitle ? undefined : "발송 전 확인"}
      aria-labelledby={showTitle ? "manual-notification-preview-title" : undefined}
    >
      {showTitle ? (
        <h3
          id="manual-notification-preview-title"
          className="h4 editorial"
          style={{ margin: 0 }}
        >
          발송 전 확인
        </h3>
      ) : null}
      {error ? (
        <div className="rm-notification-preview__error">
          <p role="alert">{error}</p>
          {onRefreshPreview ? (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={busy}
              onClick={() => void onRefreshPreview()}
            >
              미리보기 다시 만들기
            </button>
          ) : null}
        </div>
      ) : (
        <>
          <dl className="rm-notification-preview__counts">
            <div>
              <dt>최종 대상</dt>
              <dd>{preview.audience.finalTargetCount}명</dd>
            </div>
            <div>
              <dt>앱 알림 가능</dt>
              <dd>{preview.channels.inAppEligibleCount}명</dd>
            </div>
            <div>
              <dt>이메일 가능</dt>
              <dd>{preview.channels.emailEligibleCount}명</dd>
            </div>
          </dl>
          <NoticeComparison preview={preview} />
          {preview.warnings.map((warning) => (
            <p key={warning.code} role="status" className="rm-notification-preview__warning">
              {warning.message}
            </p>
          ))}
        </>
      )}
      <div className="rm-notification-preview__message">
        <span>{preview.template.label}</span>
        <strong>{preview.template.subject}</strong>
        <p>{preview.template.bodyPreview}</p>
      </div>
      {!error && preview.duplicates.requiresResendConfirmation ? (
        <div className="rm-notification-preview__resend">
          <p className="body">
            같은 공지를 이미 요청했어요. 전달 내역을 먼저 확인하세요.
          </p>
          <label className="row">
            <input
              type="checkbox"
              checked={resendConfirmed}
              onChange={(event) => onResendConfirmedChange(event.currentTarget.checked)}
            />
            <span className="small">재발송을 확인했습니다</span>
          </label>
        </div>
      ) : null}
      <button
        type="button"
        className="btn btn-primary btn-sm rm-notification-preview__confirm"
        disabled={disabled || busy}
        onClick={onConfirm}
      >
        {busy ? "발송 요청 중" : confirmLabel}
      </button>
    </section>
  );
}

export function ManualNotificationPreviewConfirmation({
  preview,
  ...props
}: ManualNotificationPreviewConfirmationProps): ReactElement {
  return (
    <ManualNotificationPreviewConfirmationState
      key={preview.previewId}
      preview={preview}
      {...props}
    />
  );
}

function ManualNotificationPreviewConfirmationState({
  preview,
  busy,
  presentation = "centered",
  error,
  onRefreshPreview,
  onConfirm,
}: ManualNotificationPreviewConfirmationProps): ReactElement {
  const [resendConfirmed, setResendConfirmed] = useState(false);
  const requiresResend = preview.duplicates.requiresResendConfirmation;
  const isSideSheet = presentation === "side-sheet";
  const resendAfter = preview.duplicates.recentDispatches?.[0]?.resendAfter;
  if (resendAfter && !error) {
    return (
      <section className="rm-delivery-wait">
        <div role="status">
          <strong>직전 요청의 전달을 기다리고 있어요</strong>
          <p className="small">같은 공지가 두 번 가지 않도록 재발송을 잠시 멈췄어요. 전달이 시작되면 바로 풀려요.</p>
          <p className="small">재발송 제한 종료 · {formatDateTimeLabel(resendAfter)}</p>
        </div>
        {onRefreshPreview && (
          <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => void onRefreshPreview()}>
            전달 상태 다시 확인
          </button>
        )}
      </section>
    );
  }

  return (
    <ManualNotificationPreviewPanel
      preview={preview}
      resendConfirmed={resendConfirmed}
      disabled={busy || Boolean(error) || (requiresResend && !resendConfirmed)}
      busy={busy}
      confirmLabel={isSideSheet
        ? `${preview.audience.finalTargetCount}명에게 알림 발송`
        : "발송 확인"}
      showTitle={!isSideSheet}
      presentation={presentation}
      error={error}
      onRefreshPreview={onRefreshPreview}
      onResendConfirmedChange={setResendConfirmed}
      onConfirm={() => void onConfirm(resendConfirmed)}
    />
  );
}
