import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ReaderIcon } from "@readmates/design-system";
import { candidate, candidateField, candidateKey, maxCandidates, type Poll, type PollAction } from "../model/ballot";

type Props = {
  poll: Poll;
  busy: boolean;
  warning: string;
  onChange: (action: PollAction) => Promise<boolean>;
};

export function PollHeading({ poll, busy, warning, onChange }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLInputElement>(null);
  const author = useRef<HTMLInputElement>(null);
  const label = useId();
  const [message, setMessage] = useState("");
  const [problem, setProblem] = useState("");
  const [failed, setFailed] = useState(false);
  const full = poll.books.length >= maxCandidates;
  const blocked = poll.closed ? "이미 마감된 투표예요." : full ? "후보 여덟 권이 모두 찼어요." : "";

  useEffect(() => {
    // Restore focus only after the updated ballot has re-enabled the trigger.
    if (message) dialog.current?.close();
  }, [message]);

  function open() {
    setMessage("");
    setProblem("");
    setFailed(false);
    dialog.current?.showModal();
    title.current?.focus();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || blocked || !title.current || !author.current) return;
    const book = candidate({ title: title.current.value, author: author.current.value });
    setFailed(false);
    if (!book) {
      setProblem("책 제목과 저자를 각각 255자 이내로 적어 주세요.");
      (candidateField(title.current.value) ? author.current : title.current).focus();
      return;
    }
    if (poll.books.some((other) => candidateKey(other) === candidateKey(book))) {
      setProblem("이미 후보에 있는 책이에요.");
      title.current?.focus();
      return;
    }
    setProblem("");
    if (await onChange({ type: "suggest", id: poll.id, book })) {
      setMessage("추천한 책을 후보에서 확인해 보세요. 기존 투표는 그대로예요.");
    } else {
      setFailed(true);
    }
  }

  return (
    <>
      <header className="poll-heading">
        <h2 ref={heading} tabIndex={-1}>
          {poll.selected ? "독서 예정일 " : ""}{Number(poll.readingDate.slice(5, 7))}월 {Number(poll.readingDate.slice(8))}일{poll.selected ? "" : "에 읽을 책"}
        </h2>
        {!poll.closed && (full ? <small>후보 8권</small> : (
          <button type="button" ref={trigger} aria-haspopup="dialog" disabled={busy} onClick={open}>
            <ReaderIcon name="plus" size={16} /> 추천
          </button>
        ))}
      </header>
      {message && !poll.closed && <p role="status">{message}</p>}
      <dialog
        className="poll-suggestion"
        aria-labelledby={label}
        ref={dialog}
        onClose={() => {
          dialog.current?.querySelector("form")?.reset();
          (trigger.current ?? heading.current)?.focus();
        }}
      >
        <header>
          <h2 id={label}>다음 책 추천</h2>
          <button type="button" aria-label="닫기" onClick={() => dialog.current?.close()}>
            <ReaderIcon name="close" size={24} />
          </button>
        </header>
        {blocked ? <p role="alert">{blocked}</p> : (
          <form
            onSubmit={submit}
            aria-busy={busy}
            onChange={() => {
              setProblem("");
              setFailed(false);
            }}
          >
            <label>책 제목<input ref={title} required maxLength={255} readOnly={busy} /></label>
            <label>저자<input ref={author} required maxLength={255} readOnly={busy} /></label>
            <p>후보에 추가해도 투표는 바뀌지 않아요.</p>
            {(problem || (failed && warning)) && <p role="alert">{problem || warning}</p>}
            <button disabled={busy} className="nr-write">{busy ? "추가하는 중…" : "후보에 추가"}</button>
          </form>
        )}
      </dialog>
    </>
  );
}
