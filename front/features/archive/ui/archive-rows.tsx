import { ReaderIcon } from "@readmates/design-system";
import { type ReactNode, useId } from "react";
import type {
  ArchiveQuestionItem,
  ArchiveReviewItem,
  ArchiveSessionRecord,
  ArchiveView,
  FeedbackDocumentListItem,
} from "@/features/archive/model/archive-model";
import {
  feedbackReportActionLabel,
  formatSessionMonthDayLabel,
  groupArchiveSessionsByYear,
} from "@/features/archive/model/archive-model";
import {
  appFeedbackHref,
  appSessionHref,
  archiveViewHref,
  readmatesReturnState,
} from "@/features/archive/ui/archive-route-continuity";
import { Link } from "@/features/archive/ui/archive-link";
import { feedbackDocumentPdfDownloadsEnabled } from "@/shared/config/readmates-feature-flags";
import { BookCover } from "@/shared/ui/book-cover";
import { formatDateOnlyLabel } from "@/shared/ui/readmates-display";
import { ArchiveSearchEmpty, EmptyState } from "./archive-empty-state";

function reportDate(value: string, meetingDate?: string) {
  const date = formatDateOnlyLabel(value);
  const [year, month, day] = date.split(".");
  if (!day) return date;
  const yearLabel = meetingDate?.startsWith(year + "-") ? "" : year + "년 ";
  return `${yearLabel}${Number(month)}월 ${Number(day)}일`;
}

export function ArchiveRows({
  view,
  listTools,
  personal,
  canReadFeedback,
  feedbackLockedAction,
  sessions,
  questions,
  reviews,
  reports,
  reviewAuthorName,
  matches,
  onResetSearch,
  search,
}: {
  view: ArchiveView;
  listTools?: ReactNode;
  personal: boolean;
  sessions: ArchiveSessionRecord[];
  questions: ArchiveQuestionItem[];
  reviews: ArchiveReviewItem[];
  reports: FeedbackDocumentListItem[];
  canReadFeedback: boolean;
  feedbackLockedAction?: ReactNode;
  reviewAuthorName?: string | null;
  matches: (...fields: (string | null | undefined)[]) => boolean;
  search: string;
  onResetSearch: () => void;
}) {
  const descriptionId = useId();
  const href = archiveViewHref(view);
  const state = readmatesReturnState({ href, label: view === "report" ? "모임 기록으로 돌아가기" : "모임 기록으로" });
  const arrow = <ReaderIcon name="next" size={19} />;
  const empty = (message: string) => search.trim() ? <ArchiveSearchEmpty onReset={onResetSearch} /> : (
    <>
      <EmptyState message={message} />
      {personal && view !== "sessions" && (
        <Link className="nr-guide" to={view === "report" ? "/app/archive" : "/app/session/current"}>
          {view === "report" ? "모임 기록 보기" : "이번 모임 보기"} {arrow}
        </Link>
      )}
    </>
  );
  if (view === "sessions") {
    const grouped = groupArchiveSessionsByYear(sessions.filter((s) => matches(s.book, s.author)));
    if (!grouped.length) return (
      <>
        {sessions.length > 0 && <div className="nr-index-year nr-index-no-results">{listTools}</div>}
        {empty("아직 저장된 모임 기록이 없습니다.")}
      </>
    );
    return grouped.map((group, index) => (
      <section key={group.year}>
        <div className="nr-index-year">
        <h2>
          {group.year}
          {group.year === "미정" ? "" : "년"}
        </h2>
        {index === 0 && listTools}
        </div>
        {group.list.map((s, row) => (
          <Link
            key={s.id}
            className="nr-index-row rm-record-row"
            to={appSessionHref(s.id)}
            state={state}
            aria-label={`No.${s.number} ${s.book} 열기`}
            aria-describedby={s.summaryExcerpt ? `${descriptionId}-${index}-${row}` : undefined}
          >
            <BookCover title={s.book} author={s.author} imageUrl={s.bookImageUrl} width={58} decorative />
            <div>
              <small aria-label={`No.${String(s.number).padStart(2, "0")} · ${formatSessionMonthDayLabel(s.date)}`}>
                {s.number}회 · {s.author}
                {!s.summaryExcerpt && <> · <time dateTime={s.date}>{reportDate(s.date, s.date)}</time></>}
              </small>
              <h3>{s.book}</h3>
              {s.summaryExcerpt && (
                <p id={`${descriptionId}-${index}-${row}`} className="nr-index-excerpt">{s.summaryExcerpt}</p>
              )}
            </div>
            {arrow}
          </Link>
        ))}
      </section>
    ));
  }
  if (view === "report") {
    if (!canReadFeedback)
      return (
        <section role="note">
          <p>피드백 문서는 정식 멤버에게 열립니다</p>
          {feedbackLockedAction}
          {!personal && (
            <Link to="/app/archive" className="nr-guide">
              모임 기록 보기 {arrow}
            </Link>
          )}
        </section>
      );
    const items = reports.filter((r) => matches(r.title, r.bookTitle, r.bookAuthor));
    if (!items.length) return empty("아직 열람 가능한 피드백 문서가 없습니다.");
    return items.map((r) => {
      const session = sessions.find((s) => s.id === r.sessionId);
      const label = feedbackReportActionLabel(r, "읽기");
      return (
        <article key={r.sessionId}>
          <Link
            className="nr-index-row rm-record-row"
            to={appFeedbackHref(r.sessionId)}
            state={state}
            aria-label={label}
            title={label}
          >
            <BookCover
              title={r.bookTitle}
              author={r.bookAuthor ?? session?.author ?? null}
              imageUrl={r.bookImageUrl ?? session?.bookImageUrl ?? null}
              width={58}
              decorative
            />
            <div>
              <small>
                {r.sessionNumber}회 · <time dateTime={r.date}>{reportDate(r.date, r.date)}</time>
              </small>
              <h2>{r.bookTitle}</h2>
              <span className="nr-index-meta">{reportDate(r.uploadedAt, r.date)} 등록</span>
            </div>
            {arrow}
          </Link>
          {feedbackDocumentPdfDownloadsEnabled && (
            <Link
              to={appFeedbackHref(r.sessionId, true)}
              state={state}
              aria-label={feedbackReportActionLabel(r, "PDF로 저장")}
            >
              <ReaderIcon name="download" size={20} />
            </Link>
          )}
        </article>
      );
    });
  }
  const writings =
    view === "questions"
      ? questions.filter((q) => matches(q.text, q.bookTitle, q.draftThought))
      : reviews.filter((r) => matches(r.text, r.bookTitle));
  if (!writings.length)
    return empty(view === "reviews" ? "아직 작성된 서평이 없습니다." : "아직 저장된 질문이 없습니다.");
  return writings.map((item) => {
    const q = "priority" in item ? item : null;
    return (
      <Link
        key={item.sessionId + "-" + (q?.priority ?? "review")}
        className="nr-index-writing"
        to={appSessionHref(item.sessionId, q ? "questions" : "long-reviews")}
        state={state}
        aria-label={`${q ? "Q" + q.priority : "No." + item.sessionNumber} ${item.bookTitle} 모임으로`}
      >
        <small className={q ? "rm-sr-only" : undefined}>
          {q ? "Q" + q.priority : "서평"} · {formatDateOnlyLabel(item.date)}
        </small>
        <h2>{item.text}</h2>
        {q?.draftThought && <p className="nr-writing-thought">{q.draftThought}</p>}
        <div>
          <span className={q ? "rm-sr-only" : undefined}>{!q && (reviewAuthorName ?? "나") + " · "}{item.sessionNumber}회 · </span><span>{item.bookTitle}</span> {arrow}
        </div>
      </Link>
    );
  });
}
