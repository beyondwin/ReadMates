import { ReaderIcon } from "@readmates/design-system";
import { useEffect, useRef, type ReactNode } from "react";
import { attendanceText, feedbackDocumentCopy } from "@/features/archive/model/archive-model";
import type { SessionDetailQuestion, SessionDetailReadView } from "@/features/archive/model/session-detail-read-view";
import { Link } from "@/features/archive/ui/archive-link";
import {
  appFeedbackHref,
  appSessionHref,
  archiveSessionsReturnTarget,
  readmatesReturnState,
  type ReadmatesReturnTarget,
} from "@/features/archive/ui/archive-route-continuity";
import { readQuestionPage } from "@/shared/model/question-page";
import { AvatarChip } from "@/shared/ui/avatar-chip";
import { BookCover } from "@/shared/ui/book-cover";
import { formatDateOnlyLabel } from "@/shared/ui/readmates-display";
import "./session-reading.css";

function RecordReturn({ target }: { target: ReadmatesReturnTarget }) {
  const label = target.label || "이전 화면";
  return (
    <Link className="nr-record-return" to={target.href} state={target.state}
      aria-label={label.includes("돌아가기") ? label : label + " 돌아가기"}>
      <ReaderIcon name="previous" size={20} />
      {label.replace(/(?:으로|로)? 돌아가기$|으로$/, "")}
    </Link>
  );
}

export function MemberSessionDetailUnavailablePage({
  returnTarget = archiveSessionsReturnTarget,
}: { returnTarget?: ReadmatesReturnTarget }) {
  return (
    <main className="nr-record-missing">
      <p className="eyebrow">모임 없음</p>
      <h1>지난 모임을 찾을 수 없습니다.</h1>
      <p>모임 기록 목록에서 다시 확인해 주세요.</p>
      <RecordReturn target={returnTarget} />
    </main>
  );
}

type RecordProps = {
  session: SessionDetailReadView;
  returnTarget?: ReadmatesReturnTarget;
  feedbackLockedAction?: ReactNode;
  requestedId?: string;
};

export default function MemberSessionDetailPage({
  session, returnTarget = archiveSessionsReturnTarget, feedbackLockedAction, requestedId,
}: RecordProps) {
  const target = useRef<HTMLHeadingElement>(null);
  const requested = requestedId !== undefined && session.capabilities.canWrite;
  const matches = requested && requestedId && session.myQuestions.some((q) => q.questionId === requestedId)
    ? session.clubQuestions.filter((q) => q.questionId === requestedId)
    : [];
  const selected = matches.length === 1 ? matches[0] : undefined;
  useEffect(() => {
    if (!requested) return;
    const frame = requestAnimationFrame(() => {
      const heading = target.current;
      const more = heading?.closest("details");
      if (more) more.open = true;
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView?.({ block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [requested, requestedId, selected?.questionId, session.sessionId]);

  // Old mobile bookmarks and links from personal records must reach the same text.
  useEffect(() => {
    if (requested) return;
    let frame: number;
    function reveal() {
      const id = window.location.hash.slice(1).replace(/^mobile-/, "");
      if (!["summary", "highlights", "questions", "long-reviews", "my-line"].includes(id)) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const section = document.getElementById(id);
        const more = section?.closest("details") ?? section?.querySelector("details");
        if (more) more.open = true;
        section?.scrollIntoView?.({ block: "start" });
      });
    }
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", reveal);
    };
  }, [requested, session.sessionId]);

  const mine = session.capabilities.canViewPersonalState;
  const state = { OPEN: "진행 중", DRAFT: "예정", PUBLISHED: "기록 발행", CLOSED: "모임 마감" }[session.state];
  const summary = session.publicSummary?.trim() ?? "";
  const lead = summary.match(/^.{1,82}?(?:[.!?。！？](?=\s|$)|(?=\n|$))/u)?.[0];
  const rest = summary.slice(lead?.length ?? 0).trimStart();
  const title = session.title.replace(/^\d+회(?:차)?\s*[·:–-]\s*/, "").trim();
  const customTitle = title && title !== session.bookTitle ? title : null;
  const [first, ...more] = session.clubQuestions;
  return (
    <main className="rm-member-session-detail-page nr-record" key={session.sessionId}>
      <header className="nr-detail-cover">
        <BookCover title={session.bookTitle} author={session.bookAuthor} imageUrl={session.bookImageUrl}
          width="100%" decorative />
        <p className="eyebrow">{session.sessionNumber}번째 모임 &nbsp; / &nbsp; <time dateTime={session.date}>{formatDateOnlyLabel(session.date).replace(/^\d{4}\.0?(\d{1,2})\.0?(\d{1,2})$/, "$1월 $2일")}</time></p>
        <h1>{session.bookTitle}</h1>
        <p>{session.bookAuthor}</p>
      </header>
      <article className="nr-record-text">
        <RecordReturn target={returnTarget} />
        <section id="summary">
          <h2 className={lead && lead.length > 52 ? "nr-record-lead nr-record-lead-long" : "nr-record-lead"}>{lead || customTitle || "그날의 이야기"}</h2>
          {rest && <p>{rest}</p>}
          {!summary && <p>아직 모임 요약이 없어요.</p>}
        </section>
        <section id="questions">
          <h2 ref={requested && !selected ? target : undefined} tabIndex={requested && !selected ? -1 : undefined}>그날의 질문</h2>
          {requested && !selected && <p role="status">이 질문의 원문을 찾을 수 없어요.</p>}
          {first ? <Question item={first} target={selected === first ? target : undefined} /> : <p>함께 남긴 질문이 없어요.</p>}
          {more.length > 0 && (
            <details className="nr-other-questions">
              <summary>다른 질문 {more.length}개</summary>
              {more.map((item, index) => <Question key={index} item={item} target={selected === item ? target : undefined} />)}
            </details>
          )}
        </section>
        {mine && session.myOneLineReview?.text && (
          <section className="nr-record-mine" id="my-line">
            <h2>나의 한줄평</h2>
            <p>{session.myOneLineReview.text}</p>
          </section>
        )}
        <FeedbackRow session={session} returnTarget={returnTarget} feedbackLockedAction={feedbackLockedAction} />
        <details className="nr-record-more">
          <summary>모임 정보와 함께 남긴 글
            <small>하이라이트 {session.publicHighlights.length} · 한줄평 {session.clubOneLiners.length} · 서평 {session.publicLongReviews.length}</small>
          </summary>
        <section id="highlights">
          {session.publicHighlights.length > 0 && (
            <>
              <h2>그날의 하이라이트</h2>
              {session.publicHighlights.map((item, index) => (
                <Voice key={index} author={item}><p>{item.text}</p></Voice>
              ))}
            </>
          )}
          {session.clubOneLiners.length > 0 && (
            <>
              <h2>함께 남긴 한줄평</h2>
              {session.clubOneLiners.map((item, index) => (
                <Voice key={index} author={item}><p>{item.text}</p></Voice>
              ))}
            </>
          )}
          {!session.publicHighlights.length && !session.clubOneLiners.length && (
            <p className="nr-record-note">아직 하이라이트나 한줄평이 없어요.</p>
          )}
        </section>
        <section id="long-reviews">
          <h2>공개 서평</h2>
          {session.publicLongReviews.map((item, index) => (
            <Voice key={index} author={item}><p>{item.body}</p></Voice>
          ))}
          {!session.publicLongReviews.length && <p className="nr-record-note">공개된 서평이 없어요.</p>}
        </section>
        <footer>
          {customTitle && lead && <strong>{customTitle}</strong>}
          <span>{session.sessionNumber}회 · {state}</span>
          {session.total > 0 && <span>참석 {session.attendance}/{session.total}</span>}
          {mine && session.myAttendanceStatus && <span>나의 참석 상태 · {attendanceText(session.myAttendanceStatus)}</span>}
          {mine && session.isHost && (
            <Link to={`/app/host/sessions/${encodeURIComponent(session.sessionId)}/edit`}>모임 편집</Link>
          )}
        </footer>
        </details>
        <Link className="nr-record-return" to={archiveSessionsReturnTarget.href}>
          다른 모임 기록 보기 <ReaderIcon name="next" size={20} />
        </Link>
      </article>
    </main>
  );
}

function Voice({ author, page, children }: {
  page?: string;
  author: { authorName: string | null; avatarKey: string | null };
  children: ReactNode;
}) {
  return (
    <article className="nr-record-voice">
      {author.authorName && <AvatarChip avatarKey={author.avatarKey} name={author.authorName} label="" size={60} />}
      <div>
        {author.authorName && <small>{author.authorName}{page && " · " + page + "쪽"}</small>}
        {children}
      </div>
    </article>
  );
}

function Question({ item, target }: { item: SessionDetailQuestion; target?: React.RefObject<HTMLHeadingElement | null> }) {
  const { text, page } = readQuestionPage(item.text);
  return (
    <Voice author={item} page={page}>
      <h3 ref={target} tabIndex={target ? -1 : undefined}>{text}</h3>
      {item.draftThought && <p>{item.draftThought}</p>}
    </Voice>
  );
}

function FeedbackRow({ session, returnTarget = archiveSessionsReturnTarget, feedbackLockedAction }: RecordProps) {
  if (!session.capabilities.canReadFeedback) {
    return (
      <div className="nr-record-feedback">
        {feedbackLockedAction || <p>피드백 문서는 정식 멤버에게만 열립니다.</p>}
      </div>
    );
  }
  const feedback = session.feedbackDocument;
  if (!feedback?.readable) {
    return <p className="nr-record-note">{feedback ? feedbackDocumentCopy(feedback).helper : "이 모임에는 피드백 문서가 없어요."}</p>;
  }
  const target = returnTarget.label === "지난 모임 회고" ? returnTarget : {
    href: appSessionHref(session.sessionId),
    label: "모임으로 돌아가기",
    state: readmatesReturnState(returnTarget),
  };
  return (
    <div className="nr-record-feedback">
      <Link to={appFeedbackHref(session.sessionId)} state={readmatesReturnState(target)} aria-label="피드백 보기">
        피드백 보기
        <span>정식 멤버 전용</span>
        <ReaderIcon name="next" size={20} />
      </Link>
    </div>
  );
}
