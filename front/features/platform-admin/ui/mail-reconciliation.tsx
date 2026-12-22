import { useLayoutEffect, useRef, useState } from "react";
import type { AdminNotificationDelivery, MailReconciliation } from "../model/platform-admin-notifications-model";

type Props = {
  delivery: AdminNotificationDelivery;
  onSave: (command: MailReconciliation) => Promise<void>;
  busy: boolean;
  onClose: () => void;
};

const referencePattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function MailReconciliationForm({ delivery, onSave, busy, onClose }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [attemptId, setAttemptId] = useState("");
  const [decision, setDecision] = useState<MailReconciliation["decision"]>();
  const [reason, setReason] = useState<MailReconciliation["reason"]>();
  const previousDecision = delivery.providerDecision;
  const title = previousDecision ? "대조 결과 정정" : "발송 기록 대조";
  const [confirmed, setConfirmed] = useState(false);
  const [failed, setFailed] = useState(false);
  const submitting = useRef(false);
  const matches = referencePattern.test(attemptId) && !!delivery.attemptSuffix && attemptId.endsWith(delivery.attemptSuffix);

  useLayoutEffect(() => { heading.current?.focus(); }, []);

  async function submit() {
    if (!(previousDecision ? reason && delivery.reviewId : decision) || !matches || !confirmed || busy || submitting.current) return;
    submitting.current = true;
    setFailed(false);
    try {
      const target = {
        clubId: delivery.club.clubId, eventId: delivery.eventId, deliveryId: delivery.deliveryId, attemptId,
        ...(delivery.reviewId ? { reviewId: delivery.reviewId } : {}),
      };
      if (previousDecision) await onSave({ ...target, decision: "REOPEN", previousDecision, reason });
      else if (decision) await onSave({ ...target, decision });
      onClose();
    } catch {
      setFailed(true);
      setConfirmed(false);
    } finally {
      submitting.current = false;
    }
  }

  return (
    <form className="nr-mail-check" aria-label={title} onSubmit={event => {
      event.preventDefault();
      void submit();
    }}>
      <h2 className="h3" ref={heading} tabIndex={-1}>{title}</h2>
      <p>{delivery.club.name} · 요청 {delivery.eventId.slice(0, 8)} · {delivery.maskedRecipient ?? "수신자 비공개"}</p>
      <p>메일 서비스 기록에서 <b>X-ReadMates-Attempt</b> 값이 <strong>{delivery.attemptSuffix}</strong>로 끝나는 발송을 찾으세요.
        수신자가 알려준 번호만으로는 처리할 수 없어요.</p>
      <label htmlFor="mail-reference">발송 번호 전체</label>
      <textarea id="mail-reference" rows={2} autoComplete="off" spellCheck={false} maxLength={64}
        value={attemptId} disabled={busy} aria-describedby="mail-reference-hint"
        onChange={event => { setAttemptId(event.target.value.trim().toLowerCase()); setConfirmed(false); setFailed(false); }} />
      <p id="mail-reference-hint" aria-live="polite">{attemptId && !matches
        ? "번호 형식과 끝 여덟 자리를 다시 확인하세요."
        : matches ? "번호 형식과 끝 여덟 자리가 일치해요." : "하이픈까지 포함해 붙여넣으세요."}</p>
      {previousDecision ? (
        <>
          <p>현재 판정 · {previousDecision === "ACCEPTED" ? "수락 확인" : "최종 거절 확인"}</p>
          <fieldset disabled={busy}>
            <legend>정정 사유</legend>
            {(["MISREAD", "CONFLICTING_LOG"] as const).map(value => (
              <label key={value}>
                <input type="radio" name="reopen-reason" checked={reason === value}
                  onChange={() => { setReason(value); setConfirmed(false); }} />
                {value === "MISREAD" ? "응답을 잘못 선택함" : "메일 서비스 기록이 서로 다름"}
              </label>
            ))}
          </fieldset>
          <p>이 메일은 다시 보류되고 회차 마감에 확인할 일이 생길 수 있어요. 이미 보낸 메일은 취소되지 않습니다.</p>
        </>
      ) : <>
      <fieldset disabled={busy}>
        <legend>메일 서비스의 최종 응답</legend>
        {(["ACCEPTED", "REJECTED"] as const).map(value => (
          <label key={value}>
            <input type="radio" name="provider-decision" checked={decision === value}
              onChange={() => { setDecision(value); setConfirmed(false); }} />
            {value === "ACCEPTED" ? "수락 확인" : "최종 거절 확인"}
          </label>
        ))}
      </fieldset>
      <p>{decision === "ACCEPTED" ? "메일 수락으로 기록합니다. 실제 수신함 도착 여부는 알 수 없어요."
        : decision === "REJECTED" ? "재시도 중단으로 기록합니다. 다시 보내려면 별도 복구 절차가 필요해요."
        : "응답이 불명확하거나 일시 거절이면 보류를 유지하세요."}</p>
      </>}
      <label>
        <input type="checkbox" disabled={busy} checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />
        {previousDecision ? "현재 판정과 정정 사유를 확인했습니다." : "메일 서비스 기록에서 이 발송의 최종 응답을 확인했습니다."}
      </label>
      <p>처리 이력은 감사 기록에 남습니다. 메일이나 앱 알림은 발송되지 않습니다.</p>
      {failed && <p role="alert">저장 결과를 확인하지 못했습니다. 번호와 최신 전달 이력을 다시 확인하세요.</p>}
      <div>
        <button type="submit" className="btn btn-primary" disabled={busy || !matches || !(previousDecision ? reason : decision) || !confirmed}>
          {previousDecision ? "다시 보류" : "확인 결과 저장"}
        </button>
        <button type="button" className="btn btn-quiet" disabled={busy} onClick={onClose}>{previousDecision ? "판정 유지" : "보류 유지"}</button>
      </div>
    </form>
  );
}
