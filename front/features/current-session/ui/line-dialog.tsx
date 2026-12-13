import { ReaderIcon } from "@readmates/design-system";
import { useEffect, useRef } from "react";
import { OneLineReviewPanel } from "./one-line-review-panel";
import "./line-dialog.css";

export function LineDialog({ bookTitle, text, status, changed, onChange, onClose, onSave }: {
  bookTitle: string;
  text: string;
  status: "idle" | "saving" | "error";
  changed: boolean;
  onChange: (value: string) => void;
  onClose: () => void;
  onSave: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    el.querySelector("textarea")?.focus({ preventScroll: true });
    return () => el.close();
  }, []);
  return (
    <dialog className="nr-line-dialog" ref={dialog} aria-labelledby="quick-line-title" onCancel={onClose}>
      <div>
        <h2 id="quick-line-title">나의 한줄평</h2>
        <button type="button" aria-label="닫기" onClick={onClose}><ReaderIcon name="close" size={24} /></button>
      </div>
      <OneLineReviewPanel bookTitle={bookTitle} oneLineReview={text} onChange={onChange}
        saveStatus={status} onSave={onSave} />
      {changed && <p role="alert">모임이 바뀌어 저장하지 않았어요. 글을 복사한 뒤 이번 모임을 확인하세요.</p>}
    </dialog>
  );
}
