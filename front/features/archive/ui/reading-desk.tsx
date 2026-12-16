import { useContext, useEffect, useRef, useState } from "react";
import { ReaderIcon, ReaderPortrait } from "@readmates/design-system";
import { ReaderClubName } from "@/shared/ui/reader-club";
import { BookCover } from "@/shared/ui/book-cover";
import type { Passage, PassageChange, ReadingBook } from "../model/reading-year";
import { readingYears } from "../model/reading-year";
import { Link } from "./archive-link";
import { ReadingBooks, type ReadingPositionProps } from "./reading-books";
import "./reading-desk.css";

type Props = ReadingPositionProps & {
  books: ReadingBook[];
  view: string | null;
  selected: string | null;
  year: string | null;
  onSelect: (values: Record<string, string>) => void;
  onChange: (input: PassageChange) => Promise<void>;
  onTransfer: (book: ReadingBook, passage: Passage) => void;
  busy: boolean;
  onDownload: () => void;
  message: string;
};
type Editor = { mode: "edit"; passage?: Passage } | { mode: "remove"; passage: Passage };

export function ReadingDesk(props: Props) {
  const { books, view, selected, onDownload, busy, message } = props;
  const volumes = view === "books";
  const annual = view === "year";
  const accessible = books.filter((b) => b.participating || b.passages.length);
  const book = selected
    ? accessible.find((b) => b.sessionId === selected)
    : (accessible.find((b) => b.open) ?? accessible[0]);
  return (
    <main className={annual ? "nr-desk nr-annual" : "nr-desk"}>
      {!annual && (
        <Link className="nr-desk-back" to={volumes ? "/app/me/records" : "/app/me"}>
          <ReaderIcon name="previous" size={16} />{volumes ? "내 기록" : "내 공간"}
        </Link>
      )}
      {volumes ? (
        <ReadingBooks books={books} position={props.position} onRemember={props.onRemember} />
      ) : annual ? (
        <Yearbook {...props} />
      ) : (
        <>
          <header className="nr-passage-head">
            <small>{book ? book.number + "번째 모임" : "나만 보는 기록"}</small>
            <h1>내 밑줄</h1>
            {accessible.length > 1 && (
              <label className="nr-desk-select nr-book-choice">
                <select
                  aria-label="다른 책으로 바꾸기"
                  value={book?.sessionId ?? ""}
                  onChange={(e) => props.onSelect({ book: e.target.value })}
                >
                  {!book && (
                    <option value="" disabled>
                      책을 선택하세요
                    </option>
                  )}
                  {accessible.map((item) => (
                    <option key={item.sessionId} value={item.sessionId}>
                      {item.sessionId === book?.sessionId ? "책 바꾸기" : item.number + "회 · " + item.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </header>
          {book ? (
            <Passages key={book.sessionId} {...props} book={book} />
          ) : (
            <div className="nr-desk-empty">
              <ReaderPortrait index={13} />
              <h2>{selected ? "이 책의 밑줄을 열 수 없어요." : "참여한 모임의 책에 밑줄을 남겨 보세요."}</h2>
              {selected ? (
                <button onClick={() => props.onSelect({})}>내 밑줄 전체 보기</button>
              ) : (
                <Link className="nr-desk-back" to="/app/session/current">이번 모임으로 <ReaderIcon name="next" size={16} /></Link>
              )}
            </div>
          )}
        </>
      )}
      {annual && (
        <Link className="nr-desk-back" to="/app/me">
          <ReaderIcon name="previous" size={16} />내 공간
        </Link>
      )}
      <footer>
        <Link to={annual ? "/app/me/reading" : "/app/me/reading?view=year"}>
          {annual ? "내 밑줄" : "연간 결산"} <ReaderIcon name="next" size={16} />
        </Link>
        {books.length > 0 && (
          <div>
            <button disabled={busy} onClick={onDownload}>내 기록 내려받기</button>
            <p>이 클럽의 모든 연도에 걸쳐 내가 쓴 글과 밑줄, 출석과 읽기 진행률을 한 파일로 보관해요. (JSON)</p>
          </div>
        )}
      </footer>
      {message && (
        <p role="status" className="nr-desk-note">
          {message}
        </p>
      )}
    </main>
  );
}

function Yearbook({ books, year, onSelect }: Props) {
  const clubName = useContext(ReaderClubName);
  const years = readingYears(books);
  const summary = years.find((y) => y.year === year) ?? years[0];
  return (
    <>
      <header className="nr-year-heading">
        <div>
          {summary ? (
            <label className="nr-desk-select">
              <span>{clubName ? clubName + " ·" : "연간 결산"}</span>
              <select aria-label="연간 결산 연도" value={summary.year} onChange={(e) => onSelect({ view: "year", year: e.target.value })}>
                {years.map(({ year }) => (
                  <option key={year} value={year}>
                    {year}년
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <small>연간 결산</small>
          )}
          <h1>{summary ? "함께 읽은 " + summary.entries.length + "권" : "첫 결산을 기다리며"}</h1>
          <p>
            {summary
              ? `완독 ${summary.finished}권 · 질문 ${summary.questions}개 · 밑줄 ${summary.passages}개`
              : "모임이 끝나면 출석하거나 기록을 남긴 책이 여기에 모여요."}
          </p>
        </div>
        <ReaderPortrait index={16} />
      </header>
      {summary?.entries.map((b) => (
        <Link key={b.sessionId} className="nr-year-line" to={"/app/sessions/" + b.sessionId}>
          <small>
            {Number(b.date.slice(5, 7))}월 {Number(b.date.slice(8))}일
          </small>
          <div className="nr-year-cover">
            <BookCover decorative title={b.title} imageUrl={b.image} author={b.author} width={52} />
          </div>
          <div>
            <strong>{b.title}</strong>
            <p>{b.line || b.questions[0] || b.author}</p>
          </div>
          <ReaderIcon name="next" size={18} />
        </Link>
      ))}
    </>
  );
}

function Passages({ book, busy, onChange, onTransfer }: Props & { book: ReadingBook }) {
  const [editor, setEditor] = useState<Editor>();
  const [notice, setNotice] = useState("");
  const add = () => setEditor({ mode: "edit" });
  return (
    <>
      <div className="nr-desk-row">
        <h2>{book.title}</h2>
        {book.participating && book.passages.length > 0 && (
          <button onClick={add}>
            <ReaderIcon name="plus" size={16} />
            남기기
          </button>
        )}
      </div>
      <p>나만 볼 수 있어요. 질문에 옮겨 저장하면 멤버에게 보여요.</p>
      {!book.passages.length && (
        <div className="nr-desk-empty">
          <ReaderPortrait index={13} />
          <h2>다시 펼칠 쪽을 남겨 두세요.</h2>
          {book.participating && (
            <button className="nr-write" onClick={add}>
              첫 밑줄 남기기
            </button>
          )}
        </div>
      )}
      {book.passages.map((p) => (
        <article className="nr-excerpt" key={p.id}>
          <small>{p.page}쪽</small>
          <p>{p.text}</p>
          <div>
            <button disabled={busy} onClick={() => setEditor({ mode: "edit", passage: p })}>
              수정
            </button>
            <button disabled={busy} onClick={() => setEditor({ mode: "remove", passage: p })}>
              삭제
            </button>
            {book.open && book.participating && (
              <button disabled={busy} onClick={() => onTransfer(book, p)}>
                질문으로 옮기기
              </button>
            )}
          </div>
        </article>
      ))}
      <p role="status">{notice}</p>
      <Link className="nr-desk-back" to={book.open ? "/app/session/current" : "/app/sessions/" + book.sessionId}>
        <ReaderIcon name="previous" size={16} />
        {book.open ? "이번 모임으로" : "그날의 기록으로"}
      </Link>
      {editor && (
        <PassageDialog
          editor={editor}
          sessionId={book.sessionId}
          busy={busy}
          onChange={onChange}
          close={(text) => {
            setNotice(text);
            setEditor(undefined);
          }}
        />
      )}
    </>
  );
}

function PassageDialog({
  editor,
  sessionId,
  busy,
  onChange,
  close,
}: Pick<Props, "busy" | "onChange"> & { editor: Editor; sessionId: string; close: (message: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const { passage } = editor;
  const remove = editor.mode === "remove";
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  async function submit(form: HTMLFormElement) {
    if (busy) return;
    const data = new FormData(form);
    const text = String(data.get("text") ?? "").trim();
    if (!remove && !text) return setError("문장을 입력해 주세요.");
    setError("");
    try {
      await onChange(
        editor.mode === "remove"
          ? { remove: editor.passage }
          : { ...passage, sessionId, page: Number(data.get("page")), text },
      );
      dialog.current?.close();
      close(remove ? "밑줄을 삭제했어요." : "내 밑줄에 저장했어요.");
    } catch (cause) {
      setError(
        (cause as { status?: number })?.status === 409
          ? "밑줄이나 참여 상태가 바뀌었어요. 목록에서 다시 확인해 주세요."
          : "저장하지 못했어요. 입력한 내용을 확인하고 다시 시도해 주세요.",
      );
    }
  }
  return (
    <dialog
      ref={dialog}
      className="nr-passage-dialog"
      aria-labelledby="passage-heading"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) {
          dialog.current?.close();
          close("");
        }
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit(e.currentTarget);
        }}
      >
        <h2 id="passage-heading">{remove ? "밑줄을 삭제할까요?" : passage ? "밑줄 수정" : "밑줄 남기기"}</h2>
        {remove ? (
          <p>
            {passage?.page}쪽 · {passage?.text}
          </p>
        ) : (
          <>
            <label>
              책 쪽수
              <input
                name="page"
                type="number"
                required
                min={1}
                max={99999}
                defaultValue={passage?.page}
                disabled={busy}
              />
            </label>
            <label>
              문장
              <textarea
                name="text"
                required
                rows={5}
                maxLength={1000}
                defaultValue={passage?.text}
                disabled={busy}
              />
            </label>
            <p>나만 볼 수 있어요. 최대 1,000자</p>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <div>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              dialog.current?.close();
              close("");
            }}
          >
            취소
          </button>
          <button className="nr-write" disabled={busy}>
            {busy ? "처리 중…" : remove ? "밑줄 삭제" : "밑줄 저장"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
