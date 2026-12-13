import { ReaderIcon } from "@readmates/design-system";
import { type ReactNode } from "react";
import type {
  ArchiveQuestionItem,
  ArchiveReviewItem,
  ArchiveSessionRecord,
  ArchiveView,
  FeedbackDocumentListItem,
} from "@/features/archive/model/archive-model";
import {
  feedbackArchiveLabel,
  feedbackDocumentCopy,
  feedbackReportActionLabel,
  formatSessionMonthDayLabel,
  groupArchiveSessionsByYear,
  publicationLabel,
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
import { EmptyState } from "./archive-empty-state";

function reportDate(value: string, meetingDate?: string) {
  const date = formatDateOnlyLabel(value);
  const [year, month, day] = date.split(".");
  if (!day) return date;
  const yearLabel = meetingDate?.startsWith(year + "-") ? "" : year + "년 ";
  return `${yearLabel}${Number(month)}월 ${Number(day)}일`;
}

export function ArchiveRows({
  view,
  personal,
  canReadFeedback,
  feedbackLockedAction,
  sessions,
  questions,
  reviews,
  reports,
  reviewAuthorName,
  matches,
  search,
}: {
  view: ArchiveView;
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
}) {
  const href = archiveViewHref(view);
  const state = readmatesReturnState({ href, label: view === "report" ? "모임 기록으로 돌아가기" : "모임 기록으로" });
  const arrow = <ReaderIcon name="next" size={19} />;
  const empty = (message: string) => (
    <>
      <EmptyState message={search.trim() ? "검색 결과가 없어요." : message} />
      {!search.trim() && personal && view !== "sessions" && (
        <Link className="nr-guide" to={view === "report" ? "/app/archive" : "/app/session/current"}>
          {view === "report" ? "모임 기록 보기" : "이번 모임 보기"} {arrow}
        </Link>
      )}
    </>
  );
  if (view === "sessions") {
    const grouped = groupArchiveSessionsByYear(sessions.filter((s) => matches(s.book, s.author)));
    if (!grouped.length) return empty("아직 저장된 모임 기록이 없습니다.");
    return grouped.map((group) => (
      <section key={group.year}>
        <h2 className="nr-index-year">
          {group.year}
          {group.year === "미정" ? "" : "년"}
        </h2>
        {group.list.map((s) => (
          <Link
            key={s.id}
            className="nr-index-row rm-record-row"
            to={appSessionHref(s.id)}
            state={state}
            aria-label={`No.${s.number} ${s.book} 열기`}
          >
            <BookCover title={s.book} author={s.author} imageUrl={s.bookImageUrl} width={58} decorative />
            <div>
              <small aria-label={`No.${String(s.number).padStart(2, "0")} · ${formatSessionMonthDayLabel(s.date)}`}>
                {s.number}회 · <span>{formatSessionMonthDayLabel(s.date)}</span>{" "}
                {s.total > 0 && ` · 참석 ${s.attendance}/${s.total}`}
              </small>
              <h3>{s.book}</h3>
              <span>{s.author}</span>
              {canReadFeedback && (
                <div className="nr-index-meta">
                  <span>{publicationLabel(s.published)}</span> ·{" "}
                  <span aria-label={feedbackDocumentCopy(s.feedbackDocument).ariaLabel}>
                    {feedbackArchiveLabel(s.feedbackDocument)}
                  </span>
                </div>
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
                {r.sessionNumber}회 · {reportDate(r.date)}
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
        {q?.draftThought && <p>{q.draftThought}</p>}
        <div>
          {!q && (reviewAuthorName ?? "나") + " · "}
          <span className={q ? "rm-sr-only" : undefined}>{item.sessionNumber}회 · </span><span>{item.bookTitle}</span> {arrow}
        </div>
      </Link>
    );
  });
}
