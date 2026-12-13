import { ReaderIcon } from "@readmates/design-system";
import { ReaderClubName } from "@/shared/ui/reader-club";
import { useContext, type KeyboardEvent, type ReactNode, useEffect, useState } from "react";
import type {
  ArchiveQuestionItem,
  ArchiveReviewItem,
  ArchiveSessionItemLike,
  ArchiveSessionRecord,
  ArchiveView,
  FeedbackDocumentListItem,
} from "@/features/archive/model/archive-model";
import { archiveTabs, toArchiveSessionRecords } from "@/features/archive/model/archive-model";
import { restoreReadmatesArchiveScroll } from "@/features/archive/ui/archive-route-continuity";
import type { PagedResponse } from "@/shared/model/paging";
import type { ReadSurfaceCapabilities } from "@/shared/model/read-surface-capabilities";
import { ArchiveRows } from "./archive-rows";
import "./archive-index.css";
import { LoadMoreButton, type LoadMoreCallback } from "./archive-empty-state";

export type { ArchiveView } from "@/features/archive/model/archive-model";

function moveArchiveTabFocus(nextView: ArchiveView) {
  globalThis.setTimeout(() => {
    document.getElementById(`archive-tab-${nextView}`)?.focus();
  }, 0);
}

function handleArchiveTabKeyDown(
  event: KeyboardEvent<HTMLElement>,
  view: ArchiveView,
  setView: (view: ArchiveView) => void,
) {
  const keys = archiveTabs.map((tab) => tab.key);
  const currentIndex = keys.indexOf(view);
  const lastIndex = keys.length - 1;
  const nextIndex =
    event.key === "ArrowRight"
      ? (currentIndex + 1) % keys.length
      : event.key === "ArrowLeft"
        ? (currentIndex - 1 + keys.length) % keys.length
        : event.key === "Home"
          ? 0
          : event.key === "End"
            ? lastIndex
            : -1;

  if (nextIndex < 0) {
    return;
  }

  event.preventDefault();
  const nextView = keys[nextIndex];
  setView(nextView);
  moveArchiveTabFocus(nextView);
}

type ArchivePageAccessProps = {
  capabilities: ReadSurfaceCapabilities;
  feedbackLockedAction?: ReactNode;
};

function feedbackHiddenSessionRecord(session: ArchiveSessionItemLike): ArchiveSessionRecord {
  return {
    id: session.sessionId,
    number: session.sessionNumber,
    date: session.date,
    book: session.bookTitle,
    author: session.bookAuthor,
    bookImageUrl: session.bookImageUrl,
    attendance: session.attendance,
    total: session.total,
    published: session.published,
    state: session.state,
    feedbackDocument: {
      available: false,
      readable: false,
      lockedReason: "ACTIVE_MEMBERSHIP_REQUIRED",
      title: null,
      uploadedAt: null,
    },
  };
}

function ArchivePage({
  sessions,
  onShelf,
  initialSearch,
  onSearch,
  questions,
  reviews,
  reports,
  capabilities,
  feedbackLockedAction,
  initialView = "sessions",
  onViewChange,
  routePathname,
  routeSearch,
  reviewAuthorName,
  onLoadMoreSessions,
  onLoadMoreQuestions,
  onLoadMoreReviews,
  onLoadMoreReports,
}: {
  onShelf?: (search: string) => void;
  initialSearch?: string;
  onSearch?: (q: string) => void;
  sessions: PagedResponse<ArchiveSessionItemLike>;
  questions: PagedResponse<ArchiveQuestionItem>;
  reviews: PagedResponse<ArchiveReviewItem>;
  reports: PagedResponse<FeedbackDocumentListItem>;
  initialView?: ArchiveView;
  onViewChange?: (view: ArchiveView) => void;
  routePathname?: string;
  routeSearch?: string;
  reviewAuthorName?: string | null;
  onLoadMoreSessions?: LoadMoreCallback;
  onLoadMoreQuestions?: LoadMoreCallback;
  onLoadMoreReviews?: LoadMoreCallback;
  onLoadMoreReports?: LoadMoreCallback;
} & ArchivePageAccessProps) {
  const [fallbackView, setFallbackView] = useState<ArchiveView>(initialView);
  const requested = onViewChange ? initialView : fallbackView;
  const personal = capabilities.canViewPersonalState;
  const view = !personal && requested !== "report" ? "sessions" : requested;
  const [showSearch, setShowSearch] = useState(Boolean(initialSearch));
  const [query, setLocalSearch] = useState(initialSearch ?? "");
  const term = query.trim().toLocaleLowerCase();
  const matches = (...fields: (string | null | undefined)[]) =>
    fields.some((f) => f?.toLocaleLowerCase().includes(term));
  const clubName = useContext(ReaderClubName);
  const sessionItems = sessions.items;
  const questionItems = personal ? questions.items : [];
  const reviewItems = personal ? reviews.items : [];
  const canReadFeedback = capabilities.canReadFeedback;
  const reportItems = canReadFeedback ? reports.items : [];
  const archiveSessions = canReadFeedback
    ? toArchiveSessionRecords(sessionItems, reportItems)
    : sessionItems.map(feedbackHiddenSessionRecord);
  const archivePathname = routePathname ?? (typeof window === "undefined" ? "" : window.location.pathname);
  const archiveSearch = routeSearch ?? (typeof window === "undefined" ? "" : window.location.search);

  useEffect(() => {
    return restoreReadmatesArchiveScroll(archivePathname, archiveSearch);
  }, [
    archivePathname,
    archiveSearch,
    sessionItems.length,
    questionItems.length,
    reviewItems.length,
    reportItems.length,
  ]);

  const handleViewChange = (nextView: ArchiveView) => {
    if (onViewChange) {
      onViewChange(nextView);
      return;
    }

    setFallbackView(nextView);
  };

  const titles = { sessions: "모임 기록", report: "모임 피드백", questions: "내 질문", reviews: "내 서평" };
  const locked = view === "report" && !canReadFeedback;
  const more = {
    sessions: sessions.nextCursor,
    report: canReadFeedback && reports.nextCursor,
    questions: personal && questions.nextCursor,
    reviews: personal && reviews.nextCursor,
  };
  const load = {
    sessions: onLoadMoreSessions,
    report: onLoadMoreReports,
    questions: onLoadMoreQuestions,
    reviews: onLoadMoreReviews,
  };
  function select(key: ArchiveView) {
    setLocalSearch("");
    handleViewChange(key);
  }
  return (
    <main className="nr-index" data-view={view}>
      <header>
        <div>
          {view === "sessions" && clubName && <p className="eyebrow">{clubName}</p>}
          {view !== "sessions" && onShelf && (
            <button type="button" className="nr-to-shelf" onClick={() => onShelf(query)}>
              <ReaderIcon name="previous" size={18} /> 책등으로 보기
            </button>
          )}
          <h1 className="h1">{titles[view]}</h1>
        </div>
      </header>
      {view === "sessions" && !locked && <div className="nr-list-tools">
        {onShelf && <button type="button" className="nr-to-shelf" onClick={() => onShelf(query)}>
          <ReaderIcon name="library" size={18} /> 책장
        </button>}
        <button type="button" className="nr-to-shelf"
          aria-expanded={showSearch || Boolean(query)}
          onClick={() => {
            if (showSearch || query) { setLocalSearch(""); onSearch?.(""); setShowSearch(false); }
            else setShowSearch(true);
          }}>
          <ReaderIcon name={showSearch || query ? "close" : "search"} size={18}/>
          {showSearch || query ? "검색 닫기" : "검색"}
        </button>
      </div>}
      {personal && (
        <nav aria-label="기록 종류" onKeyDown={(e) => handleArchiveTabKeyDown(e, view, select)}>
          {archiveTabs.map((t) => (
            <button
              type="button"
              id={`archive-tab-${t.key}`}
              key={t.key}
              aria-pressed={view === t.key}
              onClick={() => select(t.key)}
            >
              {t.label}
            </button>
          ))}
        </nav>
      )}
      {!locked && (view !== "sessions" || showSearch || query) && (
        <input
          autoFocus={view === "sessions" && !initialSearch}
          type="search"
          aria-label="기록 검색"
          placeholder={
            view === "sessions"
              ? "책 제목이나 저자 검색"
              : view === "report"
                ? "책 제목이나 피드백 검색"
                : "책 제목이나 내용 검색"
          }
          value={query}
          onChange={(e) => {
            setLocalSearch(e.currentTarget.value);
            onSearch?.(e.currentTarget.value);
          }}
        />
      )}
      {more[view] && term && <p>지금까지 불러온 기록에서 검색해요.</p>}
      <ArchiveRows
        key={view}
        view={view}
        personal={personal}
        search={query}
        sessions={archiveSessions}
        questions={questionItems}
        reviews={reviewItems}
        reports={reportItems}
        canReadFeedback={canReadFeedback}
        feedbackLockedAction={feedbackLockedAction}
        reviewAuthorName={reviewAuthorName}
        matches={matches}
      />
      <LoadMoreButton key={view + "-more"} visible={Boolean(more[view])} onLoadMore={load[view]} />
    </main>
  );
}
export default ArchivePage;