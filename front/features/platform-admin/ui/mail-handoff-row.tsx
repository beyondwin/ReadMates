import { useRef, useState } from "react";
import type {
  AdminNotificationDelivery, MailCheck, MailHandoff, MailHandoffRequest,
} from "../model/platform-admin-notifications-model";

const checks: Record<MailCheck, string> = {
  WAITING_LOG: "메일 서비스 기록 대기",
  NO_REFERENCE: "발송 번호 확인 불가",
  OWNER_REVIEW: "소유자 대조 필요",
};

export function MailHandoffRow({ delivery, handoff, owner, busy, onChange, formatTime }: {
  delivery: AdminNotificationDelivery;
  handoff: MailHandoff;
  owner?: boolean;
  busy: boolean;
  onChange?: (request: MailHandoffRequest) => Promise<void>;
  formatTime: (value: string) => string;
}) {
  const [step, setStep] = useState<MailCheck | "">("");
  const [release, setRelease] = useState(false);
  const saving = useRef(false);
  const mine = handoff.assignment === "MINE";
  const free = handoff.assignment === "FREE";
  const state = owner && handoff.ownerReason === "ACCESS_LOST" ? "담당 재지정 필요"
    : free ? "담당자 없음" : mine ? "내 담당" : "다른 운영자 담당";
  const id = "check-" + delivery.deliveryId;

  async function save(action: MailHandoffRequest["action"]) {
    if (!onChange || busy || saving.current) return;
    saving.current = true;
    try {
      await onChange({
        action, key: handoff.key, version: handoff.version, clubId: delivery.club.clubId,
        eventId: delivery.eventId, deliveryId: delivery.deliveryId,
      });
    } finally {
      saving.current = false;
      setRelease(false);
      setStep("");
    }
  }

  return (
    <section className="nr-mail-handoff" aria-label="메일 조사 인계">
      <p><strong>메일 조사 · {state}</strong></p>
      {owner && handoff.ownerReason === "ACCESS_LOST" && (
        <p><strong>현재 담당자에게 조사 권한이 없습니다.</strong> 확인 내역을 검토하고 담당을 해제해 주세요.</p>
      )}
      {owner && handoff.ownerReason === "INACTIVE" && (
        <p><strong>24시간 이상 조사 활동이 없습니다.</strong> 담당자가 계속 조사할 수 있는지 확인하세요.</p>
      )}
      {handoff.changedAt && <p>최근 활동 {formatTime(handoff.changedAt)}</p>}
      {handoff.lastCheck && handoff.checkedAt && (
        <p>마지막 확인 · {checks[handoff.lastCheck]} · {formatTime(handoff.checkedAt)}</p>
      )}
      {onChange && (release ? (
        <>
          <p>{mine ? "조사를 다음 담당자에게 넘길까요?" : "다른 운영자의 담당을 해제할까요?"} 확인 기록은 남고 메일은 보류됩니다.</p>
          <div>
            <button className="nr-mail-open" type="button" disabled={busy} onClick={() => void save("RELEASE")}>담당 해제 확인</button>
            <button className="nr-mail-open" type="button" disabled={busy} onClick={() => setRelease(false)}>취소</button>
          </div>
        </>
      ) : (
        <>
          {mine && (
            <div>
              <label htmlFor={id}>조사 상황</label>
              <select id={id} disabled={busy} value={step} onChange={e => setStep(e.target.value as MailCheck | "")}>
                <option value="">확인한 내용 선택</option>
                {Object.entries(checks).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
              </select>
              <button className="nr-mail-open" type="button" disabled={busy || !step}
                onClick={() => step && void save(step)}>확인 기록 저장</button>
            </div>
          )}
          {free ? (
            <button className="nr-mail-open" type="button" disabled={busy} onClick={() => void save("TAKE")}>조사 맡기</button>
          ) : (owner || mine) && (
            <button className="nr-mail-open" type="button" disabled={busy}
              onClick={() => setRelease(true)}>{mine ? "다음 담당자에게 넘기기" : "담당 해제"}</button>
          )}
        </>
      ))}
      {handoff.closingCaseId && <a className="nr-mail-open" href={"/admin/today?case=" + encodeURIComponent(handoff.closingCaseId)}>회차 마감 업무</a>}
    </section>
  );
}
