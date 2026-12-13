import type { ReactNode } from "react";
import { SaveFeedback } from "./current-session-primitives";
import type { SaveState } from "./current-session-types";

// Keep pasted text intact, including drafts longer than one_line_reviews.text.
const limit = 500;

export function OneLineReviewPanel({
  mobile = false,
  bookTitle,
  linesLink,
  oneLineReview,
  saveStatus,
  onChange,
  onSave,
  disabled = false,
}: {
  mobile?: boolean;
  bookTitle?: string;
  linesLink?: ReactNode;
  oneLineReview: string;
  saveStatus: SaveState;
  onChange: (value: string) => void;
  onSave: () => void;
  disabled?: boolean;
}) {
  const id = (bookTitle ? "quick" : mobile ? "mobile" : "desktop") + "-one-line-review";
  const count = Array.from(oneLineReview).length;
  const excess = count - limit;
  const blocked = disabled || saveStatus === "saving" || excess > 0 || !oneLineReview.trim();
  return (
    <section className={bookTitle ? "nr-line-editor" : mobile ? "m-card nr-line-editor" : "surface nr-line-editor"} aria-labelledby={id + "-title"}>
      {bookTitle ? <h3 id={id + "-title"}>{bookTitle}</h3> : <>
        <div className="eyebrow">한줄평</div>
        <h2 id={id + "-title"}>이 책을 한 문장으로</h2>
      </>}
      <label className="rm-sr-only" htmlFor={id}>한줄평 내용</label>
      <textarea
        id={id}
        className={mobile ? "m-textarea" : "textarea"}
        rows={3}
        aria-describedby={id + "-scope"}
        aria-invalid={excess > 0}
        value={oneLineReview}
        readOnly={Boolean(bookTitle) && saveStatus === "saving"}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        placeholder="책을 덮고 남은 한 문장은요?"
      />
      <div className="nr-line-meta">
        <p id={id + "-scope"}>
          {disabled ? "모임 참여자만 마감 전까지 작성할 수 있어요." :
            "저장하면 참여자가 함께 읽어요. 모임 기록이 공개되면 게스트 앱이나 공개 사이트에도 이름과 글이 실릴 수 있어요."}
        </p>
        <span>{count} / {limit}</span>
      </div>
      {excess > 0 && <p role="alert">{excess}자 줄이면 저장할 수 있어요. 긴 글은 서평에 남겨 주세요.</p>}
      <div className="nr-line-actions">
        {linesLink}
        {saveStatus !== "idle" && <SaveFeedback scope="oneLineReview" status={saveStatus} />}
        <button type="button" className="btn btn-primary btn-sm" disabled={blocked} onClick={onSave}>
          한줄평 저장
        </button>
      </div>
    </section>
  );
}
