import { ReaderIcon } from "@readmates/design-system";
import { AvatarChip } from "@/shared/ui/avatar-chip";
import type { CurrentSession, InternalLinkComponent } from "./current-session-types";
import { formatDeadlineLabel } from "@/shared/ui/readmates-display";
import "./meeting-overview.css";

export type MeetingTarget = "rsvp" | "progress";

export function MeetingOverview({
  session,
  progress,
  rsvp,
  questions,
  go,
  internalLinkComponent: Link,
}: {
  session: CurrentSession;
  progress: number;
  rsvp: CurrentSession["myRsvpStatus"];
  questions: number;
  go: (target: MeetingTarget) => void;
  internalLinkComponent: InternalLinkComponent;
}) {
  const attending = session.attendees.filter(
    (a) => a.participationStatus !== "REMOVED" && a.rsvpStatus === "GOING",
  );
  return (
    <section className="nr-meeting-index" aria-label="이번 모임 바로가기">
      <div className="nr-seats">
        <b>{attending.length}명 참석</b>
        <div aria-hidden="true">
          {attending.slice(0, 6).map((person) => (
            <AvatarChip
              key={person.renderKey}
              avatarKey={person.avatarKey}
              name={person.displayName}
              sizeRole="member"
              label=""
            />
          ))}
          {attending.length > 6 && <small>+{attending.length - 6}</small>}
        </div>
        <button type="button" onClick={() => go("rsvp")}>
          {!rsvp || rsvp === "NO_RESPONSE" ? "응답하기" : "응답 변경"} <ReaderIcon name="next" size={16} />
        </button>
      </div>
      <div>
        <h2>
          읽는 중{" "}
          <button type="button" onClick={() => go("progress")}>
            {progress}% 읽음 <ReaderIcon name="pen" size={17} />
          </button>
        </h2>
        <div className="nr-reading-meter" aria-hidden="true">
          <span style={{ width: progress + "%" }} />
        </div>
        <Link href="/app/session/current?panel=write">
          내 질문{" "}
          <span>
            {questions}개 <ReaderIcon name="next" size={16} />
          </span>
        </Link>
        <div className="nr-deadline">
          <span>
            {session.questionDeadlineAt ? formatDeadlineLabel(session.questionDeadlineAt) + " 마감" : "마감 미정"}
          </span>
          <Link href="/app/session/current?panel=write" className="nr-pen-link">
            <ReaderIcon name="pen" size={17} />
            질문 쓰기
          </Link>
        </div>
        <Link href={"/app/me/reading?book=" + session.sessionId}>
          내 밑줄{" "}
          <span>
            밑줄 남기기 <ReaderIcon name="next" size={16} />
          </span>
        </Link>
      </div>
      <div>
        <h2>
          함께 읽기
          <Link href="/app/session/current?panel=after" className="nr-pen-link">
            <ReaderIcon name="pen" size={17} />
            한줄평 쓰기
          </Link>
        </h2>
        <Link href="/app?panel=lines">
          모두의 한줄평 <ReaderIcon name="next" size={16} />
        </Link>
        <Link href="/app/session/current?panel=board">
          모임 질문{" "}
          <span>
            {session.board.questions.length}개 <ReaderIcon name="next" size={16} />
          </span>
        </Link>
        <Link href="/app/session/current?panel=reviews">
          서평{" "}
          <span>
            {session.board.longReviews.length}편 <ReaderIcon name="next" size={16} />
          </span>
        </Link>
        <Link href="/app/session/current?panel=review" className="nr-review-action">
          <ReaderIcon name="plus" size={16} /> 서평 쓰기
        </Link>
      </div>
    </section>
  );
}
