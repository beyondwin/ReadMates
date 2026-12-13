import { ReaderIcon } from "@readmates/design-system";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { ArchiveSessionRecord } from "../model/archive-model";
import { BookCover } from "@/shared/ui/book-cover";
import { Link } from "./archive-link";
import { appSessionHref, readmatesReturnState } from "./archive-route-continuity";
import { LoadMoreButton, type LoadMoreCallback } from "./archive-empty-state";
import "./reading-shelf.css";

type Book = Pick<ArchiveSessionRecord, "id" | "number" | "book" | "author" | "bookImageUrl" | "date">;
export type ShelfPosition = { search: string; selected: string; top: number };

export function ShelfExcerpt({ summary }: { summary?: string | null }) {
  const sentence = summary?.trim().split(/(?<=[.!?。！？])\s|\n/u, 1)[0];
  return sentence ? <p className="nr-shelf-excerpt">{sentence}</p> : null;
}

export function ReadingShelf({
  books,
  more,
  onLoadMore,
  onList,
  onRemember,
  position,
  canReadFeedback,
  guest = false,
  excerpt,
}: {
  canReadFeedback?: boolean;
  guest?: boolean;
  excerpt?: (id: string) => ReactNode;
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
  const term = search.trim().toLowerCase();
  const visible = books.filter((item) =>
    [item.book, item.author].some((text) => text.toLowerCase().includes(term)),
  );
  const current = visible.find((item) => item.id === selected) ?? visible[0];
  const index = visible.indexOf(current);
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
  function open(item: Book) {
    return {
      to: appSessionHref(item.id),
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
        <p role="status">검색 결과가 없어요.</p>
      ) : (
        <>
          <div ref={rack} className="nr-spines" role="group" aria-label="책등">
            {visible.map((item) => (
              <button
                type="button"
                key={item.id}
                aria-label={item.book}
                aria-pressed={item.id === current.id}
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
                    <ReaderIcon name={(["book", "bookmark", "tick", "calendar"] as const)[item.number % 4]} size={18} />
                  </>
                )}
              </button>
            ))}
          </div>
          <section aria-live="polite" className="nr-chosen-book">
            <div>
              <h2>{current.book}</h2>
              <p>{current.author}</p>
              <strong>
                {current.number}번째 모임 &nbsp; / &nbsp; {current.date.replace(/^\d{4}-(\d{2})-(\d{2})$/, "$1월 $2일")}
              </strong>
            </div>
            <div className="nr-shelf-step">
              <button
                type="button"
                aria-label="이전 책"
                disabled={index === 0}
                onClick={() => setSelected(visible[index - 1].id)}
              >
                <ReaderIcon name="previous" size={18} />
              </button>
              <span>
                {index + 1} / {visible.length}
                {more ? "+" : ""}
              </span>
              <button
                type="button"
                aria-label="다음 책"
                disabled={index === visible.length - 1}
                onClick={() => setSelected(visible[index + 1].id)}
              >
                <ReaderIcon name="next" size={18} />
              </button>
            </div>
            <div className="nr-shelf-memory">
              {excerpt?.(current.id)}
              <Link className="nr-write" {...open(current)}>
                기록 읽기 <ReaderIcon name="next" size={18} />
              </Link>
            </div>
          </section>
        </>
      )}
      <LoadMoreButton visible={more} onLoadMore={onLoadMore} />
      <nav aria-label="함께 읽은 기록">
        <Link to="/app/notes">
          클럽 노트 <ReaderIcon name="next" size={16} />
        </Link>
        {(canReadFeedback || guest) && (
          <Link to="/app/archive?view=report">
            피드백 모아보기 <ReaderIcon name="next" size={16} />
          </Link>
        )}
      </nav>
    </main>
  );
}
