import { useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { ReaderIcon, ReaderPortrait } from "@readmates/design-system";
import { ReaderClubName } from "@/shared/ui/reader-club";
import { BookCover } from "@/shared/ui/book-cover";
import { recordedBooks, type ReadingBook } from "../model/reading-year";
import { questionHref } from "@/shared/routing/question-position";
import { Link } from "./archive-link";
import { readmatesReturnState } from "./archive-route-continuity";
import {
  findRecords,
  initialFilters,
  recordKinds,
  type RecordPosition,
  type RecordFilters,
} from "../model/reading-search";

const pageSize = 24;
export type ReadingPositionProps = {
  position?: RecordPosition;
  onRemember?: (position: RecordPosition) => void;
};

export function ReadingBooks({
  books,
  position,
  onRemember,
}: { books: ReadingBook[] } & ReadingPositionProps) {
  const clubName = useContext(ReaderClubName);
  const entries = useMemo(() => recordedBooks(books), [books]);
  const [filters, setFilters] = useState(position?.filters ?? initialFilters);
  const [limit, setLimit] = useState(position?.limit ?? pageSize);
  const [expanded, setExpanded] = useState<string | null>(position?.sessionId ?? null);
  const matches = useMemo(() => findRecords(entries, filters), [entries, filters]);
  const years = [...new Set(entries.map((book) => book.date.slice(0, 4)))];
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [returning] = useState(position);

  useEffect(() => {
    if (!returning) return;
    const frame = requestAnimationFrame(() => {
      const button = list.current?.querySelector<HTMLButtonElement>('button[aria-expanded="true"]');
      const question = returning.questionId && Array.from(
        list.current?.querySelectorAll<HTMLAnchorElement>("a[data-question-id]") ?? [],
      ).find((link) => link.dataset.questionId === returning.questionId);
      (question || button || input.current)?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [returning]);

  function filter(next: Partial<RecordFilters>) {
    setFilters({ ...filters, ...next });
    setExpanded(null);
    setLimit(pageSize);
  }
  function clear() {
    filter(initialFilters);
    input.current?.focus();
  }
  function more() {
    setLimit(limit + pageSize);
    requestAnimationFrame(() =>
      list.current?.querySelectorAll<HTMLButtonElement>("h2 button")[limit]?.focus(),
    );
  }
  return (
    <>
      <header className="nr-book-index">
        <small>
          {clubName && clubName + " · "}전체 {entries.length}회
        </small>
        <h1>책으로 보기</h1>
      </header>
      {entries.length === 0 && (
        <div className="nr-desk-empty">
          <ReaderPortrait index={13} />
          <h2>아직 기록을 남긴 책이 없어요.</h2>
          <Link className="nr-desk-back" to="/app/session/current">
            이번 모임으로 <ReaderIcon name="next" size={16} />
          </Link>
        </div>
      )}
      {entries.length > 0 && (
        <div className="nr-record-filters">
          <input
            type="search"
            ref={input}
            aria-label="내 기록 검색"
            autoComplete="off"
            placeholder="책 제목, 저자, 내 글 검색"
            value={filters.keyword}
            onChange={(event) => filter({ keyword: event.target.value })}
            onKeyDown={(event) => {
              if (event.key === "Escape" && !event.nativeEvent.isComposing) {
                event.preventDefault();
                clear();
              }
            }}
          />
          <select
            aria-label="모임 연도"
            value={filters.year}
            onChange={(event) => filter({ year: event.target.value })}
          >
            <option value="">모든 연도</option>
            {years.map((year) => (
              <option key={year} value={year}>
                {year}년
              </option>
            ))}
          </select>
          <select
            aria-label="기록 종류"
            value={filters.kind}
            onChange={(event) => filter({ kind: event.target.value })}
          >
            <option value="">전체 기록</option>
            {recordKinds.map((kind) => (
              <option key={kind}>{kind}</option>
            ))}
          </select>
          <div>
            <span role="status">
              {matches.length ? "모임 " + matches.length + "회" : "검색 결과가 없어요."}
            </span>
            {(filters.keyword || filters.year || filters.kind) && (
              <button type="button" onClick={clear}>
                검색 지우기
              </button>
            )}
          </div>
        </div>
      )}
      <div ref={list}>
        {matches.slice(0, limit).map(({ book, preview }) => (
          <BookEntry
            key={book.sessionId}
            book={book}
            preview={preview}
            open={expanded === book.sessionId}
            toggle={() => setExpanded(expanded === book.sessionId ? null : book.sessionId)}
            remember={(questionId) => onRemember?.({ filters, limit, sessionId: book.sessionId, questionId })}
          />
        ))}
      </div>
      {matches.length > limit && (
        <button type="button" className="nr-book-more" onClick={more}>
          기록 더 보기 · {limit} / {matches.length} <ReaderIcon name="more" size={16} />
        </button>
      )}
    </>
  );
}

function BookEntry({
  book,
  preview,
  open,
  toggle,
  remember,
}: {
  book: ReadingBook;
  preview: string;
  open: boolean;
  toggle: () => void;
  remember: (questionId?: string) => void;
}) {
  const panel = useId();
  const entries = book.questionEntries;
  // Never attach an ID to a legacy string by matching its text or position.
  const questions = entries?.length === book.questions.length
    ? entries
    : book.questions.map((body) => ({ body, questionId: undefined }));
  const destination = book.open
    ? "/app/session/current?panel=board"
    : "/app/sessions/" + book.sessionId;
  const returnState = readmatesReturnState({ href: "/app/me/reading?view=books", label: "책으로 보기" });
  const button = useRef<HTMLButtonElement>(null);
  return (
    <article
      className="nr-book-entry"
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          toggle();
          button.current?.focus();
        }
      }}
    >
      <h2>
        <button
          ref={button}
          type="button"
          aria-labelledby={panel + "-title"}
          aria-expanded={open}
          aria-controls={panel}
          onClick={toggle}
        >
          <span className="nr-year-cover">
            <BookCover
              decorative
              title={book.title}
              imageUrl={book.image}
              author={book.author}
              width={52}
            />
          </span>
          <span>
            <span id={panel + "-title"}>
              <small>
                {book.number}회 · <time dateTime={book.date}>{book.date.replaceAll("-", ".")}</time>
              </small>
              <strong>{book.title}</strong>
            </span>
            <span>{open ? book.author : preview}</span>
          </span>
          <ReaderIcon name="more" size={18} />
        </button>
      </h2>
      <div id={panel} hidden={!open}>
        {open && (
          <>
            {(book.attended || book.progress !== null) && (
              <p>
                {[book.attended && "출석", book.progress !== null && "읽기 " + book.progress + "%"]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
            {book.questions.length > 0 && (
              <section>
                <h3>내 질문</h3>
                {questions.map(({ body, questionId }, index) => (
                  <p key={index}>
                    {body}
                    {questionId && entries?.filter((q) => q.questionId === questionId).length === 1 && (
                      <Link
                        className="nr-desk-back nr-question-origin"
                        data-question-id={questionId}
                        aria-label={index + 1 + "번째 질문 원문 보기"}
                        state={returnState}
                        to={questionHref(destination, book.sessionId, questionId)}
                        onClick={(event) => {
                          if (!event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey)
                            remember(questionId);
                        }}
                      >
                        질문 원문 보기 <ReaderIcon name="next" size={16} />
                      </Link>
                    )}
                  </p>
                ))}
              </section>
            )}
            {book.passages.length > 0 && (
              <section>
                <h3>밑줄 · 나만 보기</h3>
                {book.passages.map((passage) => (
                  <div key={passage.id}>
                    <small>{passage.page}쪽</small>
                    <p>{passage.text}</p>
                  </div>
                ))}
              </section>
            )}
            {book.line && (
              <section>
                <h3>한줄평</h3>
                <p>{book.line}</p>
              </section>
            )}
            {book.review && (
              <section>
                <h3>서평</h3>
                <p>{book.review}</p>
              </section>
            )}
            <div className="nr-book-links">
              {(book.participating || book.passages.length > 0) && (
                <Link
                  className="nr-desk-back"
                  onClick={() => remember()}
                  to={"/app/me/reading?book=" + book.sessionId}
                >
                  내 밑줄 <ReaderIcon name="next" size={16} />
                </Link>
              )}
              <Link
                className="nr-desk-back"
                onClick={() => remember()}
                state={returnState}
                to={book.open ? "/app/session/current" : "/app/sessions/" + book.sessionId}
              >
                {book.open ? "이번 모임" : "그날의 모임 기록"} <ReaderIcon name="next" size={16} />
              </Link>
            </div>
          </>
        )}
      </div>
    </article>
  );
}
