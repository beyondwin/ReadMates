import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { ReaderIcon } from "@readmates/design-system";
import { hostInstruction, hostStateLabels, type HostAction, type HostCommand, type HostReview, type HostStatus } from "../model/first-host";
import { AdminOnboardingModal } from "./admin-onboarding-modal";

type Props = {
  status: HostStatus;
  owner: boolean;
  name: string;
  onReview: (command: HostCommand) => Promise<HostReview>;
  onCommit: (command: HostCommand & {confirmation: string}) => Promise<unknown>;
  onRefresh: () => void;
};

const titles = {ASSIGN: "호스트로 지정할까요?", INVITE: "새 초대장을 보낼까요?", RESEND: "다시 보낼까요?"};
const steps = {ASSIGN: "지정 확정", INVITE: "초대장 보내기", RESEND: "초대장 다시 보내기"};
const impact = {
  ASSIGN: "이 계정에 지금 바로 클럽 운영 권한을 부여합니다.",
  INVITE: "새 초대장의 유효 기간은 30일입니다. 초대를 수락하면 운영 권한이 생깁니다.",
  RESEND: "기존 링크는 즉시 무효가 됩니다. 같은 주소로 새 링크를 보내며 수락 기한은 그대로입니다.",
};
const date = new Intl.DateTimeFormat("ko-KR", {month:"long", day:"numeric", hour:"2-digit", minute:"2-digit"});

export function FirstHostPanel(props: Props) {
  const {status, owner, onRefresh} = props;
  const [open, setOpen] = useState(false);
  const retry = status.state === "FAILED" && status.actions.includes("RESEND");
  const choose = ["EXPIRED","MISSING","REVOKED"].includes(status.state)
    && status.actions.includes("ASSIGN") && status.actions.includes("INVITE");
  const allowed = owner && (retry || choose);
  const title = retry ? "초대장 다시 보내기" : "첫 호스트 지정";
  const handoff = !owner && ["MISSING","FAILED","EXPIRED","REVOKED"].includes(status.state);
  return <section className="nr-host-status" aria-label="첫 호스트 설정">
    <div>
      <p role="status">{handoff ? "플랫폼 소유자에게 첫 호스트 설정을 요청하세요." : hostInstruction(status)}</p>
      <small>{status.expiresAt && ["FAILED","INVITED","EXPIRED"].includes(status.state) &&
        <>수락 기한 {date.format(new Date(status.expiresAt))} · </>}확인 {date.format(new Date(status.checkedAt))}</small>
    </div>
    <div className="nr-host-actions">
      {allowed && <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}>{title}</button>}
      <button type="button" className="btn btn-ghost" onClick={onRefresh}>다시 조회</button>
      <Link to={"/admin/audit?clubId=" + encodeURIComponent(status.clubId)}>감사 기록 <ReaderIcon name="next" size={16} /></Link>
    </div>
    {allowed && open && <HostForm {...props} title={title} retry={retry} close={() => setOpen(false)} />}
  </section>;
}

function HostForm({status, name, retry, title, close, onReview, onCommit, onRefresh}: Props & {
  title: string; retry: boolean; close: () => void;
}) {
  const [action, setAction] = useState<HostAction>(retry ? "RESEND" : "INVITE");
  const [email, setEmail] = useState("");
  const [reader, setReader] = useState("");
  const [review, setReview] = useState<HostReview>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [stale, setStale] = useState(false);
  const step = useRef<HTMLParagraphElement>(null);
  useEffect(() => { step.current?.focus(); }, [review, stale]);

  async function submit() {
    if (busy || stale) return;
    setBusy(true);
    setError("");
    const command = {reason: status.state, action, email: email.trim(), name: action === "INVITE" ? reader.trim() : "", version: status.version};
    try {
      if (!review) {
        setReview(await onReview(command));
      } else {
        await onCommit({...command, confirmation: review.confirmation});
        close();
      }
    } catch (cause) {
      const code = (cause as {status?: number})?.status;
      if (code === 422 && !review) {
        setError(retry ? "처음 초대할 때 사용한 이메일을 확인하세요." : "이 계정은 선택한 방식으로 지정할 수 없습니다. 이메일과 가입 여부, 기존 소속을 확인하세요.");
      } else if (review || code === 409 || code === 403) {
        setStale(true);
        setError(code === 409 ? "클럽이나 초대 상태가 바뀌었습니다. 최신 상태를 확인하세요."
          : code === 403 ? "처리 권한이 변경되었습니다. 다시 조회하세요." : "처리 결과를 확인하지 못했습니다. 다시 보내기 전에 상태를 조회하세요.");
      } else {
        setError("대상을 확인하지 못했습니다. 잠시 후 다시 시도하세요.");
      }
    } finally {
      setBusy(false);
    }
  }

  return <AdminOnboardingModal isDirty={false} busy={busy} title={review ? titles[action] : title} onRequestClose={close}>
    <div className="nr-host-form">
      <p tabIndex={-1} ref={step} className="nr-host-context">{review?.clubName ?? name} · {hostStateLabels[status.state]}</p>
      {!review && !stale && <form onSubmit={e => {e.preventDefault(); void submit();}}>
        {!retry && <fieldset disabled={busy}>
          <legend>누구에게 운영을 맡길까요?</legend>
          <label><input type="radio" name="host-mode" checked={action === "INVITE"}
            onChange={() => { setAction("INVITE"); setError(""); }} />새 독자에게 초대장 보내기</label>
          <label><input type="radio" name="host-mode" checked={action === "ASSIGN"}
            onChange={() => { setAction("ASSIGN"); setError(""); }} />기존 계정에 호스트 권한 부여</label>
        </fieldset>}
        <label>{retry ? "처음 초대한 이메일" : "독자 이메일"}
          <input type="email" className="input" required maxLength={320} autoComplete="off" autoCapitalize="none" disabled={busy}
            value={email} onChange={e => {setEmail(e.target.value); setError("");}} />
        </label>
        {action === "INVITE" && <label>초대받을 독자 이름
          <input className="input" required maxLength={50} autoComplete="off" disabled={busy}
            value={reader} onChange={e => setReader(e.target.value)} />
        </label>}
        <small>{action === "ASSIGN" ? "가입할 때 사용한 이메일로 계정을 확인합니다." :
          retry ? "처음 초대한 주소와 일치해야 다시 보낼 수 있습니다." : "이미 가입한 독자라면 기존 계정을 선택하세요."}</small>
        <button className="btn btn-primary" disabled={busy || !email.trim() || (action === "INVITE" && !reader.trim())}>
          {busy ? "확인 중…" : "대상 확인"}
        </button>
      </form>}
      {review && !stale && <>
        <dl>
          <div><dt>클럽 주소</dt><dd>/clubs/{review.slug}</dd></div>
          <div><dt>대상</dt><dd>{review.name} · {review.email}</dd></div>
          <div><dt>처리 사유</dt><dd>{hostStateLabels[status.state]}</dd></div>
        </dl>
        <p>{impact[action]} 클럽 공개 범위는 바뀌지 않습니다.</p>
        <div className="nr-host-actions">
          <button type="button" className="btn" disabled={busy} onClick={() => setReview(undefined)}>수정</button>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void submit()}>{busy ? "처리 중…" : steps[action]}</button>
        </div>
      </>}
      {error && <p role="alert">{error}</p>}
      {stale && <button className="btn" onClick={() => {close(); onRefresh();}}>다시 조회</button>}
    </div>
  </AdminOnboardingModal>;
}
