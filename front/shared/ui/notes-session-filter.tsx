import { ReaderClubName } from "./reader-club";
import { ReaderIcon } from "@readmates/design-system";

import {
  createContext,
  createElement,
  useContext,
  type AnchorHTMLAttributes,
  type ComponentType,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
} from "react";
import type { FeedFilter, NoteSessionItem } from "@/shared/model/notes-feed-model";
import {
  mobileRecentSessions,
  noteSessionNumberLabel,
  noteSessionSearchPlaceholder,
  sessionBookTitle,
  sessionHref,
  sessionMatchesQuery,
  sessionRecordSummary,
} from "@/shared/model/notes-feed-model";
import { formatDateOnlyLabel } from "@/shared/ui/readmates-display";
import { noteSessionIsSelected } from "@/shared/model/notes-read-primitives";

const mobileSessionCardWidth = "156px";
export type NotesLinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
  to: string;
  children: ReactNode;
  viewTransition?: boolean;
};
function DefaultNotesLink({ to, children, viewTransition: _viewTransition, ...props }: NotesLinkProps) {
  void _viewTransition;
  return (
    <a {...props} href={to}>
      {children}
    </a>
  );
}
const NotesLinkContext = createContext<ComponentType<NotesLinkProps>>(DefaultNotesLink);
export function NotesLinkProvider({
  LinkComponent,
  children,
}: {
  LinkComponent?: ComponentType<NotesLinkProps>;
  children: ReactNode;
}) {
  return <NotesLinkContext.Provider value={LinkComponent ?? DefaultNotesLink}>{children}</NotesLinkContext.Provider>;
}
function Link(props: NotesLinkProps) {
  return createElement(useContext(NotesLinkContext), props);
}

export function SelectedSessionHeader({ session }: { session: NoteSessionItem | null }) {
  const clubName = useContext(ReaderClubName);
  const sessionNumber = session ? noteSessionNumberLabel(session) : null;
  const sessionDate = session ? formatDateOnlyLabel(session.date) : null;

  return (
    <div>
      {clubName && <p className="eyebrow">{clubName}</p>}
      <h1 className="h1" style={{ margin: "0 0 20px" }}>
        클럽 노트
      </h1>
      {session && (
        <h2 className="h2" style={{ margin: "0 0 6px" }}>
          {sessionBookTitle(session)}
        </h2>
      )}
      <p className="small" style={{ color: "var(--text-2)", margin: 0 }}>
        {session && sessionNumber && sessionDate ? (
          <span
            role="group"
            aria-label={`${sessionNumber} · ${sessionDate}`}
            style={{ display: "inline-flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}
          >
            <span className="rm-session-identity rm-session-identity--compact" aria-hidden="true">
              <span className="rm-session-identity__number">{sessionNumber}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span aria-hidden="true">{sessionDate}</span>
          </span>
        ) : (
          "모임에서 나눈 질문과 문장을 모아 봅니다."
        )}
      </p>
    </div>
  );
}

export function SessionRail({
  noteSessions,
  selectedSessionId,
  filter,
  query,
  onQueryChange,
}: {
  noteSessions: NoteSessionItem[];
  selectedSessionId: string | null;
  filter: FeedFilter;
  query: string;
  onQueryChange: (query: string) => void;
}) {
  const filteredSessions = noteSessions.filter((session) => sessionMatchesQuery(session, query));

  return (
    <div>
      <div className="row-between" style={{ alignItems: "baseline", marginBottom: "12px" }}>
        <div className="eyebrow">모임별</div>
        <span className="tiny mono" style={{ color: "var(--text-3)" }}>
          최근순
        </span>
      </div>
      <label className="rm-sr-only" htmlFor="notes-session-search">
        모임 검색
      </label>
      <div style={{ position: "relative", marginBottom: "12px" }}>
        <span
          style={{
            position: "absolute",
            left: "12px",
            top: "50%",
            transform: "translateY(-50%)",
            color: "var(--text-3)",
            lineHeight: 0,
          }}
        >
          <SearchIcon size={20} />
        </span>
        <input
          id="notes-session-search"
          type="search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder={noteSessionSearchPlaceholder(noteSessions)}
          style={{
            width: "100%",
            height: "44px",
            padding: "0 12px 0 40px",
            border: "1px solid var(--line)",
            borderRadius: "var(--r-2)",
            background: "var(--bg)",
            color: "var(--text)",
          }}
        />
      </div>
      <div
        className="stack rm-notes-session-rail__list"
        style={
          {
            "--stack": "0px",
            maxHeight: "clamp(560px, calc(100dvh - 420px), 760px)",
            overflowY: "auto",
            borderTop: noteSessions.length > 0 ? "1px solid var(--line)" : 0,
          } as CSSProperties
        }
      >
        {noteSessions.length === 0 ? <SelectorEmptyState /> : null}
        {noteSessions.length > 0 && filteredSessions.length === 0 ? <SelectorSearchEmptyState /> : null}
        {filteredSessions.map((session, index) => (
          <SessionRow
            key={session.sessionId}
            session={session}
            selected={noteSessionIsSelected(session.sessionId, selectedSessionId)}
            filter={filter}
            showStrongTopBorder={index === 0}
          />
        ))}
      </div>
    </div>
  );
}

function SelectorEmptyState() {
  return (
    <p className="small" style={{ color: "var(--text-2)", margin: 0, padding: "14px 0" }}>
      표시할 모임 기록이 없습니다.
    </p>
  );
}

function SelectorSearchEmptyState() {
  return (
    <p className="small" style={{ color: "var(--text-2)", margin: 0, padding: "14px 0" }}>
      일치하는 모임이 없습니다.
    </p>
  );
}

function SessionRow({
  session,
  selected,
  filter,
  showStrongTopBorder = false,
  onClick,
}: {
  session: NoteSessionItem;
  selected: boolean;
  filter: FeedFilter;
  showStrongTopBorder?: boolean;
  onClick?: () => void;
}) {
  return (
    <Link
      viewTransition
      className="rm-notes-session-link"
      to={sessionHref(session, filter)}
      aria-current={selected ? "page" : undefined}
      aria-label={`${noteSessionNumberLabel(session)} ${sessionBookTitle(session)} 모임 보기`}
      onClick={onClick}
      style={{
        display: "block",
        width: "100%",
        textAlign: "left",
        padding: "14px 12px",
        borderTop: showStrongTopBorder ? "0" : "1px solid var(--line-soft)",
        borderLeft: selected ? "3px solid var(--accent)" : "3px solid transparent",
        color: "inherit",
        textDecoration: "none",
        background: selected ? "var(--accent-soft)" : "transparent",
      }}
    >
      <div className="row-between">
        <span className="mono tiny" style={{ color: selected ? "var(--accent)" : "var(--text-3)" }}>
          {noteSessionNumberLabel(session)}
        </span>
        {selected ? <span className="badge badge-accent badge-dot">선택됨</span> : null}
      </div>
      <div className="body" style={{ marginTop: "4px", fontSize: "14px", fontWeight: selected ? 600 : 500 }}>
        {sessionBookTitle(session)}
      </div>
      <div className="tiny" style={{ marginTop: "2px" }}>
        {formatDateOnlyLabel(session.date)} · {sessionRecordSummary(session)}
      </div>
    </Link>
  );
}

export function MobileSessionPicker({
  noteSessions,
  selectedSessionId,
  filter,
  onOpenAll,
  allSessionsButtonRef,
}: {
  noteSessions: NoteSessionItem[];
  selectedSessionId: string | null;
  filter: FeedFilter;
  onOpenAll: () => void;
  allSessionsButtonRef: RefObject<HTMLButtonElement | null>;
}) {
  const recentSessions = mobileRecentSessions(noteSessions, selectedSessionId);
  const mobileSessionRailRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!selectedSessionId) {
      return;
    }

    const rail = mobileSessionRailRef.current;
    const selected = rail?.querySelector<HTMLElement>('[aria-current="page"]');
    if (rail && selected) {
      // The rail follows the feed. Keep the reader at the beginning of the notes.
      rail.scrollLeft += selected.getBoundingClientRect().left - rail.getBoundingClientRect().left;
    }
  }, [selectedSessionId, recentSessions.length]);

  return (
    <div className="mobile-only rm-notes-feed-page__mobile-picker">
      <div className="row-between" style={{ marginBottom: "10px" }}>
        <span className="eyebrow">모임별</span>
        <button type="button" className="btn btn-quiet btn-sm" onClick={onOpenAll} ref={allSessionsButtonRef}>
          전체 보기
        </button>
      </div>
      {noteSessions.length === 0 ? (
        <SelectorEmptyState />
      ) : (
        <div
          ref={mobileSessionRailRef}
          className="m-hscroll"
          style={{
            padding: "0 0 6px",
            gap: "10px",
            scrollPaddingInline: 0,
          }}
          aria-label="최근 모임"
        >
          {recentSessions.map((session) => {
            const selected = session.sessionId === selectedSessionId;

            return (
              <Link
                key={session.sessionId}
                viewTransition
                className="rm-notes-session-link"
                to={sessionHref(session, filter)}
                aria-current={selected ? "page" : undefined}
                aria-label={`${noteSessionNumberLabel(session)} ${sessionBookTitle(session)} 모임 보기`}
                style={{
                  width: mobileSessionCardWidth,
                  padding: "12px",
                  border: `1px solid ${selected ? "var(--accent-line)" : "var(--line)"}`,
                  borderRadius: "var(--r-2)",
                  background: selected ? "var(--accent-soft)" : "var(--bg-raised)",
                  scrollSnapAlign: "start",
                }}
              >
                <div className="row-between">
                  <span className="mono tiny" style={{ color: selected ? "var(--accent)" : "var(--text-3)" }}>
                    {noteSessionNumberLabel(session)}
                  </span>
                  {selected ? <span className="tiny">선택됨</span> : null}
                </div>
                <div className="small" style={{ marginTop: "4px", color: "var(--text)" }}>
                  {sessionBookTitle(session)}
                </div>
                <div className="tiny" style={{ marginTop: "2px" }}>
                  {formatDateOnlyLabel(session.date)} · {sessionRecordSummary(session)}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function MobileSessionSheet({
  noteSessions,
  selectedSessionId,
  filter,
  query,
  onQueryChange,
  onClose,
  restoreFocusRef,
}: {
  noteSessions: NoteSessionItem[];
  selectedSessionId: string | null;
  filter: FeedFilter;
  query: string;
  onQueryChange: (query: string) => void;
  onClose: () => void;
  restoreFocusRef: RefObject<HTMLButtonElement | null>;
}) {
  const filteredSessions = noteSessions.filter((session) => sessionMatchesQuery(session, query));
  const dialogRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const restoreFocusElement = restoreFocusRef.current;
    const focusTarget = searchInputRef.current ?? closeButtonRef.current ?? dialogRef.current;
    focusTarget?.focus();

    return () => {
      if (restoreFocusElement?.isConnected) {
        restoreFocusElement.focus();
      }
    };
  }, [restoreFocusRef]);

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }

    if (event.key !== "Tab") {
      return;
    }

    const focusableElements = Array.from(
      dialogRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ) ?? [],
    );

    if (focusableElements.length === 0) {
      event.preventDefault();
      dialogRef.current?.focus();
      return;
    }

    const firstElement = focusableElements[0];
    const lastElement = focusableElements[focusableElements.length - 1];
    const activeElement = document.activeElement;
    const focusIsInsideDialog = activeElement instanceof Node && Boolean(dialogRef.current?.contains(activeElement));

    if (event.shiftKey) {
      if (activeElement === firstElement || !focusIsInsideDialog) {
        event.preventDefault();
        lastElement.focus();
      }
      return;
    }

    if (activeElement === lastElement || !focusIsInsideDialog) {
      event.preventDefault();
      firstElement.focus();
    }
  };

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="notes-mobile-session-sheet-title"
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 80,
        display: "flex",
        alignItems: "flex-end",
        background: "oklch(0 0 0 / 0.36)",
      }}
    >
      <div
        style={{
          width: "100%",
          maxHeight: "86vh",
          overflow: "hidden",
          borderRadius: "18px 18px 0 0",
          border: "1px solid var(--line)",
          background: "var(--bg)",
          boxShadow: "0 -12px 34px oklch(0 0 0 / 0.12)",
        }}
      >
        <div className="row-between" style={{ padding: "18px 18px 12px", borderBottom: "1px solid var(--line-soft)" }}>
          <h2 id="notes-mobile-session-sheet-title" className="h3 editorial" style={{ margin: 0 }}>
            모임 목록
          </h2>
          <button
            type="button"
            className="btn btn-quiet btn-sm"
            aria-label="모임 목록 닫기"
            onClick={onClose}
            ref={closeButtonRef}
          >
            닫기
          </button>
        </div>
        <div style={{ padding: "14px 18px 18px" }}>
          <label className="rm-sr-only" htmlFor="notes-mobile-session-search">
            모임 목록 검색
          </label>
          <input
            id="notes-mobile-session-search"
            type="search"
            ref={searchInputRef}
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder={noteSessionSearchPlaceholder(noteSessions)}
            style={{
              width: "100%",
              height: "40px",
              padding: "0 12px",
              border: "1px solid var(--line)",
              borderRadius: "var(--r-2)",
              background: "var(--bg-raised)",
              color: "var(--text)",
            }}
          />
        </div>
        <div style={{ maxHeight: "58vh", overflowY: "auto", padding: "0 18px 22px" }}>
          {noteSessions.length === 0 ? <SelectorEmptyState /> : null}
          {noteSessions.length > 0 && filteredSessions.length === 0 ? <SelectorSearchEmptyState /> : null}
          <div className="stack" style={{ "--stack": "0px" } as CSSProperties}>
            {filteredSessions.map((session, index) => (
              <SessionRow
                key={session.sessionId}
                session={session}
                selected={session.sessionId === selectedSessionId}
                filter={filter}
                showStrongTopBorder={index === 0}
                onClick={onClose}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function SearchIcon({ size }: { size: number }) {
  return <ReaderIcon name="search" size={size} />;
}
