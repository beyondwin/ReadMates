import { ReaderIcon } from "@readmates/design-system";
import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

export type AdminOnboardingModalProps = {
  title?: string;
  busy?: boolean;
  isDirty: boolean;
  onRequestClose: () => void;
  children: ReactNode;
};

export function AdminOnboardingModal({ title = "새 클럽", busy, isDirty, onRequestClose, children }: AdminOnboardingModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  function requestClose() {
    if (busy) return;
    if (isDirty) {
      const ok = window.confirm("작성 중인 내용이 사라집니다. 닫을까요?");
      if (!ok) return;
    }
    onRequestClose();
  }

  useEffect(() => {
    if (!isDirty) return;
    function onBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty]);

  useEffect(() => {
    const node = dialogRef.current;
    if (!node) return;
    if (node.showModal) node.showModal();
    else node.setAttribute("open", "");
    node.querySelector("button")?.focus();
    return () => node.close?.();
  }, []);

  return (
    <dialog
      className="admin-onboarding-modal"
      ref={dialogRef}
      aria-labelledby="admin-onboarding-modal-title"
      onCancel={event => { event.preventDefault(); requestClose(); }}
      onKeyDown={event => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          requestClose();
        }
      }}
    >
      <div className="admin-onboarding-modal__backdrop" onClick={requestClose} aria-hidden="true" />
      <div className="admin-onboarding-modal__dialog">
        <header className="admin-onboarding-modal__header">
          <h1 id="admin-onboarding-modal-title" className="h2">{title}</h1>
          <button
            type="button"
            className="admin-onboarding-modal__close"
            onClick={() => requestClose()}
            disabled={busy}
            aria-label="닫기"
          >
            <ReaderIcon name="close" size={22} />
          </button>
        </header>
        <div className="admin-onboarding-modal__body">{children}</div>
      </div>
    </dialog>
  );
}
