import { useEffect, useId, useRef, useState } from "react";

type LifecycleAction = "ACKNOWLEDGE" | "SNOOZE" | "RESOLVE";

export type AdminOperationActionMessage = {
  kind: "conflict" | "error" | "success";
  text: string;
};

type Props = {
  target: string;
  allowedActions: readonly LifecycleAction[];
  /** Only for a case that the server reports as unassigned. Acknowledging it assigns the operator. */
  unassigned?: boolean;
  pending: boolean;
  message: AdminOperationActionMessage | null;
  now?: () => Date;
  onAcknowledge: () => void;
  onSnooze: (snoozedUntil: string) => void;
  onResolve: () => void;
};

const HOUR_MS = 60 * 60 * 1_000;

export function AdminOperationStateActions({
  target,
  allowedActions,
  unassigned = false,
  pending,
  message,
  now = () => new Date(),
  onAcknowledge,
  onSnooze,
  onResolve,
}: Props) {
  const [resolveOpen, setResolveOpen] = useState(false);

  const [choosing, setChoosing] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const canResolve = allowedActions.includes("RESOLVE");
  const assignmentNoteId = useId();
  const assignsOperator = unassigned && allowedActions.includes("ACKNOWLEDGE");

  useEffect(() => {
    const element = dialog.current;
    if (!resolveOpen || !element || !canResolve) return;
    const button = trigger.current;
    if (element.showModal) element.showModal();
    else element.setAttribute("open", "");
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setResolveOpen(false);
    }
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      element.close?.();
      button?.focus();
    };
  }, [resolveOpen, canResolve]);

  function snooze(hours: number) {
    onSnooze(new Date(now().getTime() + hours * HOUR_MS).toISOString());
  }

  function confirmResolve() {
    setResolveOpen(false);
    onResolve();
  }

  return (
    <div className="admin-operation-actions">
      {assignsOperator && <p id={assignmentNoteId} className="small">확인 처리하면 내 담당이 됩니다.</p>}
      <div className="admin-operation-actions__controls">
        {allowedActions.includes("ACKNOWLEDGE") ? (
          <button type="button" className="btn btn-secondary" disabled={pending}
            aria-describedby={assignsOperator ? assignmentNoteId : undefined} onClick={onAcknowledge}>
            확인 처리
          </button>
        ) : null}
        {allowedActions.includes("SNOOZE") ? (
          <button type="button" className="btn btn-secondary" disabled={pending}
            aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>
            보류 기간
          </button>
        ) : null}
        {allowedActions.includes("RESOLVE") ? (
          <button type="button" className="btn btn-secondary" ref={trigger} disabled={pending} onClick={() => setResolveOpen(true)}>
            해결 확인
          </button>
        ) : null}
      </div>

      {choosing && allowedActions.includes("SNOOZE") && (
        <p className="small">보류해도 담당자는 바뀌지 않습니다. 기간이 지나면 다시 확인할 수 있어요.</p>
      )}
      {choosing && allowedActions.includes("SNOOZE") && (
        <div className="admin-operation-actions__controls nr-snooze-options" role="group" aria-label="보류 기간 선택">
          {[1, 4, 24, 168].map(hours => (
            <button key={hours} type="button" className="btn btn-secondary" disabled={pending} onClick={() => snooze(hours)}>
              {hours === 168 ? "7일" : hours + "시간"} 보류
            </button>
          ))}
        </div>
      )}
      {pending ? <p role="status">상태를 반영하고 있습니다.</p> : null}
      {message ? (
        <p role={message.kind === "success" ? "status" : "alert"}>
          {message.kind === "conflict"
            ? "최신 상태를 다시 불러왔습니다. 내용을 확인한 뒤 다시 시도해 주세요."
            : message.text}
        </p>
      ) : null}

      {resolveOpen && canResolve ? (
        <dialog
          ref={dialog}
          aria-labelledby="resolve-title"
          aria-describedby="resolve-target resolve-description"
          onCancel={() => setResolveOpen(false)}
          className="admin-operation-actions__backdrop"
          data-testid="resolve-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) setResolveOpen(false);
          }}
        >
          <div className="admin-operation-actions__dialog">
            <h4 id="resolve-title">해결 상태 확인</h4>
            <strong id="resolve-target">{target}</strong>
            <p id="resolve-description">원인을 다시 확인하고 문제가 사라졌을 때만 해결된 것으로 표시합니다. 알림을 보내거나 모임을 마감하지 않습니다.</p>
            <div className="admin-operation-actions__dialog-buttons">
              <button type="button" className="btn btn-secondary" onClick={() => setResolveOpen(false)}>
                닫기
              </button>
              <button type="button" className="btn btn-primary" disabled={pending} onClick={confirmResolve}>
                신호 재검증 후 해결
              </button>
            </div>
          </div>
        </dialog>
      ) : null}
    </div>
  );
}
