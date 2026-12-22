
import { ReaderIcon } from "@readmates/design-system";
import { ReaderClubCadence, ReaderClubName } from "./reader-club";
import { useContext, type ComponentType, type CSSProperties, useRef, useState } from "react";
import type { FeedFilter, NoteFeedItem, NoteSessionItem } from "@/shared/model/notes-feed-model";
import { resolveSelectedSession } from "@/shared/model/notes-feed-model";
import { FeedSections, NotesFilterBar, type NotesFeedCopy } from "@/shared/ui/notes-feed-list";
import {
  MobileSessionPicker,
  MobileSessionSheet,
  SelectedSessionHeader,
  SessionRail,
  NotesLinkProvider,
  type NotesLinkProps,
} from "@/shared/ui/notes-session-filter";
import type { PagedResponse } from "@/shared/model/paging";
import { NotesLoadMore } from "@/shared/ui/notes-read-page";

type LoadMoreCallback = () => Promise<void>;

export type NotesFeedPageProps = {
  items: PagedResponse<NoteFeedItem>;
  noteSessions: PagedResponse<NoteSessionItem>;
  selectedSessionId: string | null;
  selectedSession: NoteSessionItem | null;
  overview?: boolean;
  initialFilter?: FeedFilter;
  onFilterChange?: (filter: FeedFilter) => void;
  onLoadMoreItems?: LoadMoreCallback;
  onLoadMoreNoteSessions?: LoadMoreCallback;
  canVote?: boolean;
  LinkComponent?: ComponentType<NotesLinkProps>;
  copy?: NotesFeedCopy & { description?: string };
};

export default function NotesFeedPage({
  items,
  noteSessions,
  selectedSessionId,
  selectedSession,
  canVote = false,
  overview = false,
  initialFilter = "all",
  onFilterChange,
  onLoadMoreItems,
  onLoadMoreNoteSessions,
  LinkComponent,
  copy,
}: NotesFeedPageProps) {
  const clubName = useContext(ReaderClubName);
  const cadence = useContext(ReaderClubCadence);
  const [fallbackFilter, setFallbackFilter] = useState<FeedFilter>(initialFilter);
  const [sessionQuery, setSessionQuery] = useState("");
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [mobileSessionQuery, setMobileSessionQuery] = useState("");
  const mobileAllSessionsButtonRef = useRef<HTMLButtonElement>(null);
  const jumpRef = useRef<HTMLButtonElement>(null);
  const [fromHeader, setFromHeader] = useState(false);
  const noteSessionItems = noteSessions.items;
  const feedItems = items.items;
  const displayedSession = resolveSelectedSession({ noteSessions: noteSessionItems, selectedSessionId, selectedSession });
  const activeSessionId = displayedSession?.sessionId ?? null;
  const selectedSessionItems = activeSessionId ? feedItems.filter((item) => item.sessionId === activeSessionId) : [];
  const filter = onFilterChange ? initialFilter : fallbackFilter;
  const handleFilterChange = (nextFilter: FeedFilter) => {
    // Navigating to the same URL would reload the feed and drop the pages already loaded.
    if (nextFilter === filter) return;
    if (onFilterChange) {
      onFilterChange(nextFilter);
      return;
    }

    setFallbackFilter(nextFilter);
  };

  if (overview && LinkComponent && (cadence || feedItems.length || canVote)) {
    const entries = feedItems.slice(0, 2);
    const topics = { QUESTION: "질문", ONE_LINE_REVIEW: "한줄평", LONG_REVIEW: "서평", HIGHLIGHT: "하이라이트" };
    return (
      <main className="nr-notebook">
        {clubName && <p className="eyebrow">{clubName}</p>}
        <h1 className="h1">클럽 노트</h1>
        <h2>{cadence ? "모임 안내" : "함께 남긴 것들"}</h2>
        {cadence ? (
          <>
            <article>
              <h3>{cadence}</h3>
              <p>각자 질문 두 개를 준비해요. 모임 전에 다른 분들의 질문도 미리 읽어 보세요.</p>
            </article>
            <article>
              <h3>화상 모임에 들어오면</h3>
              <p>서로의 질문을 골라 같은 책을 어디서 다르게 읽었는지 이야기해요.</p>
            </article>
          </>
        ) : entries.map((entry, index) => (
          <article key={index}>
            <h3>{entry.bookTitle} · {topics[entry.kind]}</h3>
            <p>{entry.text}</p>
          </article>
        ))}
        {canVote && <LinkComponent to="/app/book-polls">다음 책 고르기 <ReaderIcon name="next" size={19} /></LinkComponent>}
        <div>
          <LinkComponent to="/app/archive">모임 기록 <ReaderIcon name="next" size={19} /></LinkComponent>
          <LinkComponent to="/app/notes?view=feed">회차별 노트 <ReaderIcon name="next" size={19} /></LinkComponent>
        </div>
      </main>
    );
  }

  return <NotesLinkProvider LinkComponent={LinkComponent}>
    <main className="rm-notes-feed-page">
      <style>{`
        .rm-notes-feed-page__layout {
          display: grid;
          grid-template-columns: minmax(0, 1fr) 280px;
          gap: 56px;
          align-items: start;
        }

        .rm-notes-feed-page__header {
          padding-bottom: 0;
        }

        .rm-notes-feed-page__body {
          padding: 28px 0 80px;
        }

        .rm-notes-feed-page__mobile-picker {
          margin-top: 18px;
        }

        .rm-notes-session-link {
          transition:
            background-color var(--motion-fast) var(--ease-out-refined),
            border-color var(--motion-fast) var(--ease-out-refined);
        }

        @supports (view-transition-name: none) {
          .rm-notes-session-context-transition {
            view-transition-name: rm-notes-session-context;
          }

          .rm-notes-feed-content-transition {
            view-transition-name: rm-notes-feed-content;
          }

          ::view-transition-group(root),
          ::view-transition-old(root),
          ::view-transition-new(root) {
            animation: none;
          }

          ::view-transition-group(rm-notes-session-context),
          ::view-transition-group(rm-notes-feed-content) {
            animation-duration: var(--motion-page);
            animation-timing-function: var(--ease-out-refined);
          }

          ::view-transition-old(rm-notes-session-context),
          ::view-transition-old(rm-notes-feed-content) {
            animation: rm-notes-content-out var(--motion-page) var(--ease-out-refined) both;
          }

          ::view-transition-new(rm-notes-session-context),
          ::view-transition-new(rm-notes-feed-content) {
            animation: rm-notes-content-in var(--motion-page) var(--ease-out-refined) both;
          }
        }

        @keyframes rm-notes-content-out {
          to {
            opacity: 0;
            transform: translateY(-4px);
          }
        }

        @keyframes rm-notes-content-in {
          from {
            opacity: 0;
            transform: translateY(4px);
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .rm-notes-session-link {
            transition: none;
          }

          ::view-transition-group(root),
          ::view-transition-group(rm-notes-session-context),
          ::view-transition-group(rm-notes-feed-content),
          ::view-transition-old(rm-notes-session-context),
          ::view-transition-new(rm-notes-session-context),
          ::view-transition-old(rm-notes-feed-content),
          ::view-transition-new(rm-notes-feed-content) {
            animation: none;
          }
        }

        @media (max-width: 380px) {
          .nr-reader .rm-notes-session-context-transition [aria-label="클럽 노트 필터"] {
            justify-content: space-between;
            gap: 4px !important;
          }
          .nr-reader .rm-notes-feed-page .rm-notes-session-context-transition button[aria-pressed] {
            font-size: 14px !important;
            padding-inline: 2px !important;
          }
        }

        @media (max-width: 768px) {
          .rm-notes-feed-page .page-header-compact.rm-notes-feed-page__header {
            padding: 24px 0 0;
          }

          .rm-notes-feed-page__layout {
            display: block;
          }

          .rm-notes-feed-page__body {
            padding: 28px 0 80px;
          }
        }
      `}</style>

      <section className="page-header-compact rm-notes-feed-page__header">
        <div className="container">
          <div className="rm-notes-session-context-transition">
            {noteSessionItems.length>0 && <button type="button" className="mobile-only nr-notes-jump"
              ref={jumpRef} onClick={()=>{setFromHeader(true); setMobileSheetOpen(true)}}>모임 선택 ↓</button>}
            <SelectedSessionHeader session={displayedSession} />
            {copy?.description && <p>{copy.description}</p>}
            <NotesFilterBar filter={filter} onFilterChange={handleFilterChange} selectedSession={displayedSession} />
          </div>
        </div>
      </section>

      <section className="rm-notes-feed-page__body">
        <div className="container">
          <div className="rm-notes-feed-page__layout">
            <div className="stack rm-notes-feed-content-transition" style={{ "--stack": "0px" } as CSSProperties}>
              <FeedSections items={selectedSessionItems} filter={filter} selectedSession={displayedSession} hasNoteSessions={noteSessionItems.length > 0} copy={copy} />
              <NotesLoadMore visible={Boolean(items.nextCursor)} onLoadMore={onLoadMoreItems} />
            </div>
          <MobileSessionPicker
            noteSessions={noteSessionItems}
            selectedSessionId={activeSessionId}
            filter={filter}
            onOpenAll={() => {setFromHeader(false);setMobileSheetOpen(true)}}
            allSessionsButtonRef={mobileAllSessionsButtonRef}
          />
          <div className="mobile-only rm-notes-feed-page__mobile-more">
            <NotesLoadMore visible={Boolean(noteSessions.nextCursor)} onLoadMore={onLoadMoreNoteSessions} />
          </div>
            <aside className="desktop-only">
              <SessionRail
                noteSessions={noteSessionItems}
                selectedSessionId={activeSessionId}
                filter={filter}
                query={sessionQuery}
                onQueryChange={setSessionQuery}
              />
              <NotesLoadMore visible={Boolean(noteSessions.nextCursor)} onLoadMore={onLoadMoreNoteSessions} />
            </aside>
          </div>
        </div>
      </section>

      {mobileSheetOpen ? (
        <MobileSessionSheet
          noteSessions={noteSessionItems}
          selectedSessionId={activeSessionId}
          filter={filter}
          query={mobileSessionQuery}
          onQueryChange={setMobileSessionQuery}
          onClose={() => setMobileSheetOpen(false)}
          restoreFocusRef={fromHeader?jumpRef:mobileAllSessionsButtonRef}
        />
      ) : null}
    </main>
  </NotesLinkProvider>;
}
