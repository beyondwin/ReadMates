import { ReaderIcon } from "@readmates/design-system";
import { ReaderClubName } from "@/shared/ui/reader-club";
import { useContext, type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import type {
  ArchiveQuestionItem,
  ArchiveReviewItem,
  ArchiveSessionItemLike,
  ArchiveSessionRecord,
  ArchiveView,
  FeedbackDocumentListItem,
} from "@/features/archive/model/archive-model";
import { archiveExcerpt, archiveSearchKey, archiveTabs, toArchiveSessionRecords } from "@/features/archive/model/archive-model";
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
    summaryExcerpt: archiveExcerpt(session.summaryExcerpt),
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
  onRetryReports,
  retryingReports,
}: {
  onShelf?: (search: string) => void;
  initialSearch?: string;
  onSearch?: (q: string) => void;
  sessions: PagedResponse<ArchiveSessionItemLike>;
  questions: PagedResponse<ArchiveQuestionItem>;
  reviews: PagedResponse<ArchiveReviewItem>;
  reports: PagedResponse<FeedbackDocumentListItem> & { unavailable?: "forbidden" | "temporary" };
  onRetryReports?: () => void;
  retryingReports?: boolean;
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
  const inputRef = useRef<HTMLInputElement>(null);
  const searchToggle = useRef<HTMLButtonElement>(null);
  const term = archiveSearchKey(query);
  const matches = (...fields: (string | null | undefined)[]) =>
    !term || fields.some((field) => field && archiveSearchKey(field).includes(term));

  function changeSearch(value: string) {
    setLocalSearch(value);
    onSearch?.(value);
  }

  function clearSearch(close = false) {
    changeSearch("");
    if (close) setShowSearch(false);
    requestAnimationFrame(() => (close ? searchToggle.current : inputRef.current)?.focus());
  }
  const clubName = useContext(ReaderClubName);
  const sessionItems = sessions.items;
  const questionItems = personal ? questions.items : [];
  const reviewItems = personal ? reviews.items : [];
  const canReadFeedback = capabilities.canReadFeedback && reports.unavailable !== "forbidden";
  const reportIssue = view === "report" && capabilities.canReadFeedback && reports.unavailable;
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
    if (key === view) return;
    setLocalSearch("");
    setShowSearch(false);
    handleViewChange(key);
  }
  const navigation = personal && (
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
  );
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
      {view !== "sessions" && navigation}
      {!locked && !reportIssue && (view !== "sessions" || showSearch || query) && (
        <input
          ref={inputRef}
          autoFocus={view === "sessions" && !initialSearch}
          onKeyDown={(event) => {
            if (event.key === "Escape" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              clearSearch(view === "sessions");
            }
          }}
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
          onChange={(e) => changeSearch(e.currentTarget.value)}
        />
      )}
      {more[view] && term && <p>지금까지 불러온 기록에서 검색해요.</p>}
      {reportIssue ? (
        <section className="nr-search-empty">
          <p role="status">
            {reportIssue === "forbidden"
              ? "이 클럽의 피드백을 열람할 권한이 없어요."
              : "피드백 목록을 불러오지 못했어요."}
          </p>
          {onRetryReports && (
            <button type="button" disabled={retryingReports} onClick={onRetryReports}>
              {retryingReports ? "다시 확인하는 중…" : "다시 확인"}
            </button>
          )}
        </section>
      ) : (
        <ArchiveRows
          key={view}
          listTools={
            <div className="nr-list-tools">
              {onShelf && (
                <button type="button" className="nr-to-shelf" onClick={() => onShelf(query)}>
                  <ReaderIcon name="library" size={18} /> 책장
                </button>
              )}
              <button
                type="button"
                className="nr-to-shelf"
                ref={searchToggle}
                aria-expanded={showSearch || Boolean(query)}
                onClick={() => {
                  if (showSearch || query) {
                    clearSearch(true);
                  } else {
                    setShowSearch(true);
                  }
                }}
              >
                <ReaderIcon name={showSearch || query ? "close" : "search"} size={18} />
                {showSearch || query ? "검색 닫기" : "검색"}
              </button>
            </div>
          }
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
          onResetSearch={() => clearSearch()}
        />
      )}
      <LoadMoreButton key={view + "-more"} visible={Boolean(more[view])} onLoadMore={load[view]} />
      {view === "sessions" && navigation}
    </main>
  );
}
export default ArchivePage;