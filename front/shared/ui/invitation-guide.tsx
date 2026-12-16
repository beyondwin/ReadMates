import { useId, useRef, type ReactNode } from "react";
import "./invitation-guide.css";

export function InvitationGuide({ children, guest = false }: { children: ReactNode; guest?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const title = useId();
  return (
    <>
      <button
        type="button"
        ref={trigger}
        className="nr-write nr-invite"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        {guest ? <>받은 초대장 여는 법 <i className="nr-icon nr-next" aria-hidden="true" /></>
          : <><i className="nr-icon" aria-hidden="true" />받은 초대장 열기</>}
      </button>
      <dialog
        ref={dialog}
        className="nr-dialog nr-invitation-guide"
        aria-labelledby={title}
        onClose={() => {
          if (document.activeElement === document.body) trigger.current?.focus();
        }}
      >
        <h2 id={title}>받은 메시지에서 초대 링크를 열어 주세요.</h2>
        <p>링크를 열면 초대한 클럽을 확인하고 참여를 신청할 수 있어요.</p>
        <div>
          {children}
          <button type="button" className="nr-write" onClick={() => dialog.current?.close()}>
            닫기
          </button>
        </div>
      </dialog>
    </>
  );
}
