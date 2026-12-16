import { ReaderIcon } from "@readmates/design-system";
import { useEffect, useRef, useState } from "react";
import { archiveSearchKey, type ArchiveSessionRecord } from "../model/archive-model";
import { BookCover } from "@/shared/ui/book-cover";
import { Link } from "./archive-link";
import { appFeedbackHref, appSessionHref, readmatesReturnState } from "./archive-route-continuity";
import { ArchiveSearchEmpty, LoadMoreButton, type LoadMoreCallback } from "./archive-empty-state";
import "./reading-shelf.css";

type Book = Pick<ArchiveSessionRecord, "id" | "number" | "book" | "author" | "bookImageUrl" | "date" | "summaryExcerpt"> & { readableFeedback?: boolean };
export type ShelfPosition = { search: string; selected: string; top: number };

export function ReadingShelf({
  books,
  more,
  onLoadMore,
  onList,
  onRemember,
  position,
  canReadFeedback,
  guest = false,
}: {
  canReadFeedback?: boolean;
  guest?: boolean;
  books: Book[];
  more: boolean;
  onLoadMore?: LoadMoreCallback;
  onList: (search: string) => void;
  onRemember: (position: ShelfPosition) => void;
  position?: ShelfPosition;
}) {
  const [search, setSearch] = useState(position?.search ?? "");
  const [searchOpen, setSearchOpen] = useState(Boolean(position?.search));
  const searchField = useRef<HTMLInputElement>(null);
  const toggleSearch = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (searchOpen) searchField.current?.focus({ preventScroll: true });
  }, [searchOpen]);
  const [selected, setSelected] = useState(position?.selected ?? "");
  const rack = useRef<HTMLDivElement>(null);
  const term = archiveSearchKey(search);
  const visible = books.filter((item) =>
    [item.book, item.author].some((text) => archiveSearchKey(text).includes(term)),
  );
  const current = visible.find((item) => item.id === selected) ?? visible[0];
  const [range, setRange] = useState<{ first: number; last: number } | null>(null);
  useEffect(() => {
    const row = rack.current;
    if (!row) return;
    function measure() {
      if (!row) return;
      const frame = row.getBoundingClientRect();
      const indices = Array.from(row.querySelectorAll("button")).flatMap((button, i) => {
        const rect = button.getBoundingClientRect();
        const center = (rect.left + rect.right) / 2;
        return center >= frame.left && center <= frame.right ? [i] : [];
      });
      setRange(row.scrollWidth > row.clientWidth + 1 && indices.length
        ? { first: indices[0], last: indices[indices.length - 1] } : null);
    }
    measure();
    row.addEventListener("scroll", measure, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(measure);
    observer?.observe(row);
    return () => {
      row.removeEventListener("scroll", measure);
      observer?.disconnect();
    };
  }, [term, current?.id, visible.length]);
  function move(index: number) {
    const next = visible[index];
    if (!next) return;
    setSelected(next.id);
    rack.current?.querySelectorAll("button")[index]?.focus({ preventScroll: true });
  }
  useEffect(() => {
    const row = rack.current;
    const book = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!row || !book) return;
    const { left, right } = book.getBoundingClientRect();
    const viewport = row.getBoundingClientRect();
    if (left < viewport.left || right > viewport.right) {
      row.scrollLeft += (left + right - viewport.left - viewport.right) / 2;
    }
  }, [current?.id, term]);
  useEffect(() => {
    if (!position?.top) return;
    const frame = requestAnimationFrame(() => window.scrollTo(0, position.top));
    return () => cancelAnimationFrame(frame);
  }, [position]);
  function open(item: Book, to = appSessionHref(item.id)) {
    return {
      to,
      state: readmatesReturnState({ href: "/app/archive", label: "모임 기록으로" }),
      onClick: () => onRemember({ search, selected: item.id, top: window.scrollY }),
    };
  }
  return (
    <main className="nr-shelf">
      <header>
        <h1 className="h1">모임 기록</h1>
        <button type="button" ref={toggleSearch} aria-expanded={searchOpen}
          onClick={() => {setSearchOpen(!searchOpen); if(searchOpen) setSearch("");}}>
          <ReaderIcon name={searchOpen ? "close" : "search"} size={18} /> {searchOpen ? "검색 닫기" : "검색"}
        </button>
        <button
          type="button"
          onClick={() => {
            onRemember({ search, selected, top: window.scrollY });
            onList(search);
          }}
        >
          <ReaderIcon name="list" size={18} /> 목록
        </button>
      </header>
      {searchOpen && <input
        ref={searchField}
        onKeyDown={(event) => {
          if (event.key === "Escape" && !event.nativeEvent.isComposing) {
            event.preventDefault();
            setSearch("");
            setSearchOpen(false);
            toggleSearch.current?.focus();
          }
        }}
        type="search"
        aria-label="제목과 저자 검색"
        placeholder="책 제목이나 저자 검색"
        value={search}
        onChange={(event) => setSearch(event.currentTarget.value)}
      />}
      {more && searchOpen && <p>지금까지 불러온 {books.length}권에서 검색해요.</p>}
      {!current ? (
        <ArchiveSearchEmpty onReset={() => {
          setSearch("");
          searchField.current?.focus();
        }} />
      ) : (
        <>
          <div ref={rack} className="nr-spines" role="group" aria-label="책등">
            {visible.map((item, index) => (
              <button
                type="button"
                key={item.id}
                aria-label={item.book}
                aria-pressed={item.id === current.id}
                onKeyDown={(event) => {
                  const target = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: visible.length - 1 };
                  if (!Object.hasOwn(target, event.key)) return;
                  event.preventDefault();
                  move(target[event.key as keyof typeof target]);
                }}
                onClick={() => setSelected(item.id)}
              >
                {item.id === current.id ? (
                  <BookCover
                    title={item.book}
                    author={item.author}
                    imageUrl={item.bookImageUrl}
                    width={176}
                    decorative
                  />
                ) : (
                  <>
                    <b>{item.number}</b>
                    <span>{item.book}</span>
                    <ReaderIcon name={(["talk", "book", "underline", "star", "time", "book"] as const)[index % 6]} size={24} />
                  </>
                )}
              </button>
            ))}
          </div>
          {range && <nav className="nr-shelf-range" aria-label="책장 넘기기">
            <button type="button" disabled={!range.first} onClick={() => move(range.first - 1)}>
              <ReaderIcon name="previous" size={16} /> 이전
            </button>
            <span>{range.first + 1}–{range.last + 1} / {visible.length}권{more && " 이상"}</span>
            <button type="button" disabled={range.last >= visible.length - 1} onClick={() => move(range.last + 1)}>
              다음 <ReaderIcon name="next" size={16} />
            </button>
          </nav>}
          <section aria-live="polite" className="nr-chosen-book">
            <div>
              <h2>{current.book}</h2>
              <p>{current.author}</p>
              <strong>
                {current.number}번째 모임 &nbsp; / &nbsp; {current.date.replace(/^\d{4}-0?(\d{1,2})-0?(\d{1,2})$/, "$1월 $2일")}
              </strong>
            </div>
            <div className="nr-shelf-memory">
              {current.summaryExcerpt && <p className="nr-shelf-excerpt">{current.summaryExcerpt}</p>}
              <div>
                <Link className="nr-write" {...open(current)}>
                  기록 읽기 <ReaderIcon name="next" size={18} />
                </Link>
                {canReadFeedback && !guest && current.readableFeedback && (
                  <Link className="nr-shelf-feedback" {...open(current, appFeedbackHref(current.id))}>
                    AI 피드백 <ReaderIcon name="next" size={18} />
                  </Link>
                )}
              </div>
            </div>
          </section>
        </>
      )}
      <LoadMoreButton visible={more} onLoadMore={onLoadMore} />
      <nav aria-label="함께 읽은 기록">
        <Link to="/app/notes" onClick={() => onRemember({ search, selected, top: window.scrollY })}>
          클럽 노트 <ReaderIcon name="next" size={16} />
        </Link>
        {(canReadFeedback || guest) && (
          <Link to="/app/archive?view=report" onClick={() => onRemember({ search, selected, top: window.scrollY })}>
            피드백 모아보기 <ReaderIcon name="next" size={16} />
          </Link>
        )}
      </nav>
    </main>
  );
}
