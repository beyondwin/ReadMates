import { ReaderIcon } from "@readmates/design-system";
import { AvatarChip } from "@/shared/ui/avatar-chip";
import type { CurrentSession, InternalLinkComponent } from "./current-session-types";
import { meetingDeadline } from "@/shared/ui/meeting-date";
import { safeExternalHttpsUrl } from "@/shared/security/safe-external-url";
import "./meeting-overview.css";

export type MeetingTarget = "rsvp" | "progress";

export function MeetingAttendance({ session, rsvp, go }: {
  session: CurrentSession;
  rsvp: CurrentSession["myRsvpStatus"];
  go: (target: MeetingTarget) => void;
}) {
  const attending = session.attendees.filter(
    (a) => a.participationStatus !== "REMOVED" && a.rsvpStatus === "GOING",
  );
  return (
    <div className="nr-seats nr-member-seats">
      <section className="nr-my-rsvp" aria-label="내 참석 의사">
      <button type="button" onClick={() => go("rsvp")}>
        {!rsvp || rsvp === "NO_RESPONSE" ? "참석 의사" : rsvp === "GOING" ? "참석" : rsvp === "DECLINED" ? "불참" : "아직 미정"} <ReaderIcon name="more" size={16} />
      </button>
      </section>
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

    </div>
  );
}

type ReadingProps = {
  session: CurrentSession;
  internalLinkComponent: InternalLinkComponent;
};

function SharedWritingLinks({ session, internalLinkComponent: Link }: ReadingProps) {
  return (
    <>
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
    </>
  );
}

export function ViewerMeetingOverview({ session, internalLinkComponent: Link }: ReadingProps) {
  return (
    <section className="nr-meeting-index" aria-label="이번 모임 바로가기">
      <div>
        <h2>승인 전 둘러보기</h2>
        <p className="nr-viewer-guide">지금은 질문과 서평을 읽을 수 있어요. 호스트가 승인하면 참석 여부를 알리고 글을 남길 수 있어요.</p>
        <Link href="/app/pending">승인 상태 <ReaderIcon name="next" size={16} /></Link>
      </div>
      <div>
        <h2>함께 읽기</h2>
        <SharedWritingLinks session={session} internalLinkComponent={Link} />
        <Link href="/app/notes">클럽 노트 <ReaderIcon name="next" size={16} /></Link>
      </div>
    </section>
  );
}

export function MeetingOverview({
  session,
  isHost,
  progress,
  questions,
  go,
  internalLinkComponent: Link,
}: {
  session: CurrentSession;
  isHost?: boolean;
  progress: number;
  questions: number;
  go: (target: MeetingTarget) => void;
  internalLinkComponent: InternalLinkComponent;
}) {
  const deadline = meetingDeadline(session.questionDeadlineAt);
  const meetingUrl = safeExternalHttpsUrl(session.meetingUrl);
  return (
    <section className="nr-meeting-index" aria-label="이번 모임 바로가기">
      {meetingUrl && (
        <div className="nr-meeting-entry">
          <a href={meetingUrl} target="_blank" rel="noreferrer">
            화상 모임{session.meetingPasscode && <small>입장 번호 {session.meetingPasscode}</small>}
            <span>입장하기 <ReaderIcon name="next" size={16} /></span>
          </a>
        </div>
      )}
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
            {questions >= 2 ? "준비 완료 · " + questions + "개" : questions + " / 2개"} <ReaderIcon name="next" size={16} />
          </span>
        </Link>
        <div className="nr-deadline">
          <span>
            {deadline ? deadline + "까지" : "마감 미정"}
          </span>
          <Link href="/app/session/current?panel=write" className="nr-pen-link">
            <ReaderIcon name="pen" size={17} />
            질문 쓰기
          </Link>
        </div>
        <Link href={"/app/me/reading?book=" + session.sessionId}>
          <span><ReaderIcon name="lock" size={15} />내 밑줄 <ReaderIcon name="next" size={16} /></span>
          <span className="nr-passage-add"><ReaderIcon name="plus" size={16} />밑줄 남기기</span>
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
        <SharedWritingLinks session={session} internalLinkComponent={Link} />
        <Link href="/app/session/current?panel=review" className="nr-review-action">
          {session.myLongReview ? "내 서평 수정" : "서평 쓰기"}
          <span>게스트도 열람 <ReaderIcon name="pen" size={16} /></span>
        </Link>
        {session.capabilities.canReadFeedback && (
          <Link href="/app/archive?view=report">AI 피드백 <span>지난 모임 <ReaderIcon name="next" size={16} /></span></Link>
        )}
      </div>
      {isHost && <Link className="nr-meeting-host" href="/app/host">
        호스트로 보기 <span>모임 운영 <ReaderIcon name="next" size={16} /></span>
      </Link>}
    </section>
  );
}
