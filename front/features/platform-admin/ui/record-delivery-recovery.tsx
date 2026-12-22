import { useLayoutEffect, useRef, useState } from "react";
import type { AdminNotificationOutboxEvent, RecordDeliveryRecovery } from "../model/platform-admin-notifications-model";

type Props = {
  event: AdminNotificationOutboxEvent;
  busy: boolean;
  recover: (request: RecordDeliveryRecovery) => Promise<void>;
};

export function RecordDeliveryRecoveryForm({ event, busy, recover }: Props) {
  const [review, setReview] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const sending = useRef(false);
  useLayoutEffect(() => {
    if (review) panel.current?.focus();
  }, [review]);

  const dispatch = event.manualDispatch;
  const appCount = dispatch?.expectedInAppCount;
  const emailCount = dispatch?.expectedEmailCount;
  if (event.source !== "MANUAL" || event.status !== "PUBLISHED" || event.waitingSeconds == null || event.waitingSeconds < 120 ||
    !["SESSION_RECORD_UPDATED", "FEEDBACK_DOCUMENT_PUBLISHED"].includes(event.eventType) ||
    !dispatch?.manualDispatchId || !Number.isInteger(dispatch.targetCount) || dispatch.targetCount < 1 || dispatch.targetCount > 500 ||
    appCount == null || emailCount == null || !Number.isInteger(appCount) || !Number.isInteger(emailCount) ||
    appCount < 0 || emailCount < 0 || appCount + emailCount === 0 ||
    Math.max(appCount, emailCount) > dispatch.targetCount) return null;

  const request = { clubId: event.club.clubId, eventId: event.eventId, manualDispatchId: dispatch.manualDispatchId, appCount, emailCount };
  async function submit() {
    if (busy || sending.current) return;
    sending.current = true;
    try {
      await recover(request);
    } finally {
      sending.current = false;
      setReview(false);
      trigger.current?.focus();
    }
  }

  return (
    <div className="nr-record-recovery">
      <button ref={trigger} type="button" className="nr-mail-open" disabled={busy}
        aria-expanded={review} onClick={() => setReview(!review)}>전달 복구 검토</button>
      {review && (
        <div ref={panel} role="group" tabIndex={-1} aria-label="기록 공지 전달 복구">
          <strong>요청 당시 {dispatch.targetCount}명 · 앱 알림 {appCount}건 · 메일 {emailCount}건</strong>
          <p>처리가 늦어지고 있을 수 있습니다. 기존 요청을 한 번만 처리하며 원문이나 대상이 달라지면 복구를 중단합니다.</p>
          {emailCount > 0 && <p>메일은 발송 대기에 넣고 보내기 전에 수신 설정을 다시 확인합니다.</p>}
          <button type="button" disabled={busy} className="nr-mail-open"
            onClick={() => { setReview(false); trigger.current?.focus(); }}>취소</button>
          <button type="button" disabled={busy} className="nr-mail-open" onClick={submit}>기존 요청으로 복구</button>
        </div>
      )}
    </div>
  );
}
