import { ReaderIcon } from "@readmates/design-system";
import { readQuestionPage } from "@/shared/model/question-page";
import { AvatarChip } from "@/shared/ui/avatar-chip";
import { MeetingHeading } from "./meeting-heading";
import "./meeting-overview.css";
import type { CurrentSession, InternalLinkComponent } from "./current-session-types";
import "./guest-meeting.css";

type Meeting = Pick<
  CurrentSession,
  "sessionNumber" | "bookTitle" | "bookAuthor" | "date" | "startTime" | "endTime" | "board" | "attendees"
>;

export function GuestMeeting({
  session,
  internalLinkComponent: Link,
}: {
  session: Meeting | null;
  internalLinkComponent: InternalLinkComponent;
}) {
  const { questions, longReviews } = session?.board ?? { questions: [], longReviews: [] };
  const attending = session?.attendees.filter((item) => item.participationStatus !== "REMOVED" && item.rsvpStatus === "GOING") ?? [];
  return (
    <main className="nr-guest-meeting">
      {session ? (
        <>
          <MeetingHeading session={session} guest>
            <div className="nr-seats">
              <b>{attending.length}명 참석</b>
              <div>
                {attending.slice(0, 6).map((person) => (
                  <AvatarChip key={person.renderKey} name={person.displayName} avatarKey={person.avatarKey} label="" sizeRole="member" />
                ))}
                {attending.length > 6 && <small>+{attending.length - 6}</small>}
              </div>
            </div>
          </MeetingHeading>
          <p>멤버가 되면 모임에 참석하고 질문을 남길 수 있어요.</p>
        </>
      ) : (
        <header>
          <div>
            <h1>아직 열린 모임이 없습니다</h1>
            <p>지난 모임에서 나눈 이야기를 읽어 보세요.</p>
          </div>
          <span className="nr-book-fish" aria-hidden="true" />
        </header>
      )}
      {session && (
        <div className="nr-guest-writings">
          <section aria-label="모임 질문">
            <h2>
              모임 질문 <small>{questions.length}개</small>
            </h2>
            {questions.length === 0 && <p>아직 공유된 질문이 없어요.</p>}
            {questions.map((item, index) => {
              const { page, text } = readQuestionPage(item.text);
              return (
                <article key={index}>
                  <strong>
                    <AvatarChip name={item.authorName} avatarKey={item.avatarKey} label="" size={44} />
                    {item.authorName}{page && " · " + page + "쪽"}
                  </strong>
                  <p>{text}</p>
                  {item.draftThought && (
                    <details>
                      <summary>질문에 담긴 생각</summary>
                      <p>{item.draftThought}</p>
                    </details>
                  )}
                </article>
              );
            })}
          </section>
          <section aria-label="서평">
            <h2>
              서평 <small>{longReviews.length}편</small>
            </h2>
            {longReviews.length === 0 && <p>아직 공유된 서평이 없어요.</p>}
            {longReviews.map((item, index) => (
              <article key={index}>
                <strong>
                  <AvatarChip name={item.authorName} avatarKey={item.avatarKey} label="" size={44} />
                  {item.authorName}
                </strong>
                <p>{item.body}</p>
              </article>
            ))}
          </section>
        </div>
      )}
      <nav aria-label="다른 기록 둘러보기">
        <Link href="/app/notes">
          클럽 노트 <ReaderIcon name="next" size={18} />
        </Link>
        <Link href="/app/archive">
          모임 기록 보기 <ReaderIcon name="next" size={18} />
        </Link>
      </nav>
    </main>
  );
}
