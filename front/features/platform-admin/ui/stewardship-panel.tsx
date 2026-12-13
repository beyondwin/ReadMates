import { useState, useRef, useEffect } from "react";
import { AdminOnboardingModal } from "./admin-onboarding-modal";
import {
  actionLabels,
  reasons,
  impact,
  type ClubAction,
  type ClubCommand,
  type ClubReview,
} from "../model/stewardship";

type Props = {
  name: string;
  slug: string;
  suspended: boolean;
  review: (command: ClubCommand) => Promise<ClubReview>;
  commit: (command: ClubReview) => Promise<void>;
};
export function StewardshipPanel(props: Props) {
  const [action, setAction] = useState<ClubAction>();
  const [message, setMessage] = useState("");
  const options: ClubAction[] = props.suspended ? ["RESTORE"] : ["TRANSFER", "SUSPEND"];
  return (
    <section className="nr-host-status" aria-label="운영 권한과 클럽 상태">
      <div>
        <strong>운영 권한과 클럽 상태</strong>
        <p role="status">
          {message ||
            (props.suspended
              ? "클럽 접근이 중단되었습니다."
              : "소유자만 변경할 수 있습니다. 조치 내역은 감사 기록에 남습니다.")}
        </p>
      </div>
      <div className="nr-host-actions">
        {options.map((key) => (
          <button
            className="btn"
            key={key}
            onClick={() => {
              setMessage("");
              setAction(key);
            }}
          >
            {actionLabels[key]}
          </button>
        ))}
      </div>
      {action && options.includes(action) && (
        <ActionForm
          {...props}
          action={action}
          close={(success = false) => {
            if (success) setMessage(actionLabels[action] + " 처리를 완료했습니다.");
            setAction(undefined);
          }}
        />
      )}
    </section>
  );
}

function ActionForm({
  name,
  slug,
  action,
  review,
  commit,
  close,
}: Props & { action: ClubAction; close: (success?: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const [proof, setProof] = useState<ClubReview>();
  const [error, setError] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [reason, setReason] = useState<ClubCommand["reason"]>(
    action === "TRANSFER" ? "SUCCESSION" : action === "RESTORE" ? "RESOLVED" : "HOST_REQUEST",
  );
  const heading = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, [proof]);

  async function submit() {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      if (proof) {
        await commit(proof);
        close(true);
      } else {
        setProof(await review({ action, reason, from: from.trim(), to: to.trim() }));
      }
    } catch (cause) {
      const status = (cause as { status?: number })?.status;
      setProof(undefined);
      setError(
        status === 400
          ? "현재 호스트와 활성 멤버의 클럽 표시 이름을 정확히 입력하세요."
          : status === 403
            ? "이 계정으로는 해당 변경을 할 수 없습니다."
            : "상태가 바뀌었거나 결과를 확인하지 못했습니다. 클럽과 감사 기록을 다시 확인하세요.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <AdminOnboardingModal
      title={actionLabels[action] + (proof ? " 확인" : "")}
      busy={busy}
      isDirty={false}
      onRequestClose={() => close()}
    >
      <div className="nr-host-form">
        <p ref={heading} tabIndex={-1} className="nr-host-context">
          {proof?.name ?? name} · {proof?.slug ?? slug}
        </p>
        <p>{impact[action]}</p>
        {proof ? (
          <>
            {proof.from && (
              <p>
                <strong>
                  {proof.from} → {proof.to}
                </strong>
              </p>
            )}
            <p>사유 · {reasons[proof.reason]}</p>
            <div className="nr-host-actions">
              <button className="btn" disabled={busy} onClick={() => setProof(undefined)}>
                수정
              </button>
              <button className="btn btn-primary" disabled={busy} onClick={() => void submit()}>
                {busy ? "처리 중…" : actionLabels[action] + " 확정"}
              </button>
            </div>
          </>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            {action === "TRANSFER" && (
              <>
                <label>
                  현재 호스트 표시 이름
                  <input
                    className="input"
                    disabled={busy}
                    required
                    maxLength={50}
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                  />
                </label>
                <label>
                  새 호스트로 지정할 멤버 표시 이름
                  <input
                    className="input"
                    disabled={busy}
                    required
                    maxLength={50}
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                  />
                </label>
              </>
            )}
            {action === "SUSPEND" ? (
              <fieldset disabled={busy}>
                <legend>정지 사유</legend>
                {(["HOST_REQUEST", "POLICY"] as const).map((choice) => (
                  <label key={choice}>
                    <input
                      type="radio"
                      name="reason"
                      checked={reason === choice}
                      onChange={() => setReason(choice)}
                    />
                    {reasons[choice]}
                  </label>
                ))}
              </fieldset>
            ) : (
              <p>사유 · {reasons[reason]}</p>
            )}
            <button
              className="btn btn-primary"
              disabled={
                busy || (action === "TRANSFER" && (!from.trim() || !to.trim() || from.trim() === to.trim()))
              }
            >
              {busy ? "확인 중…" : "변경 내용 확인"}
            </button>
          </form>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </AdminOnboardingModal>
  );
}
