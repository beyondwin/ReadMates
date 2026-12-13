import { HostClubName } from "./host-club-name";
import { type ReactNode, useContext, useEffect, useId, useRef } from "react";

export function HostConfirmation({
  target,
  title,
  impact,
  children,
  confirmLabel = "변경 확인",
  onCancel,
  onConfirm,
}: {
  target: string;
  title: string;
  impact: string;
  children?: ReactNode;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const club = useContext(HostClubName);
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current!;
    if (dialog.showModal) dialog.showModal();
    else dialog.open = true;
    return () => dialog.close?.();
  }, []);

  return (
    <dialog ref={ref} className="nr-dialog" aria-labelledby={id} aria-describedby={id + "-impact"} onCancel={onCancel}>
      <p className="eyebrow">
        {club && <>{club} · </>}
        {target}
      </p>
      <h2 id={id}>{title}</h2>
      {children}
      <p id={id + "-impact"}>{impact}</p>
      <div>
        <button
          type="button"
          className="btn btn-quiet"
          onClick={() => {
            ref.current?.close?.();
            onCancel();
          }}
        >
          돌아가기
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            ref.current?.close?.();
            onConfirm();
          }}
        >
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
