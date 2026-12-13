import { ReaderIcon } from "@readmates/design-system";
import { AvatarChip } from "@/shared/ui/avatar-chip";
import { formatDateLabel } from "@/shared/ui/readmates-display";
import type { CurrentSession, InternalLinkComponent } from "./current-session-types";
import "./guest-meeting.css";

type Meeting = Pick<
  CurrentSession,
  "sessionNumber" | "bookTitle" | "bookAuthor" | "date" | "startTime" | "endTime" | "board"
>;

export function GuestMeeting({
  session,
  internalLinkComponent: Link,
}: {
  session: Meeting | null;
  internalLinkComponent: InternalLinkComponent;
}) {
  const { questions, longReviews } = session?.board ?? { questions: [], longReviews: [] };
  return (
    <main className="nr-guest-meeting">
      <header>
        <div>
          <p className="eyebrow">게스트 · {session ? session.sessionNumber + "번째 모임" : "이번 모임"}</p>
          <h1>{session?.bookTitle ?? "아직 열린 모임이 없습니다"}</h1>
          {session && <p>{session.bookAuthor}</p>}
        </div>
        <span className="nr-book-fish" aria-hidden="true" />
        <div className="nr-guest-schedule">
          {session && (
            <strong>
              <time dateTime={session.date}>{formatDateLabel(session.date)}</time>
              {" · "}
              {session.startTime.slice(0, 5)}–{session.endTime.slice(0, 5)}
            </strong>
          )}
          <p>
            {session
              ? "멤버가 되면 모임에 참석하고 질문을 남길 수 있어요."
              : "지난 모임에서 나눈 이야기를 읽어 보세요."}
          </p>
        </div>
      </header>
      {session && (
        <div className="nr-guest-writings">
          <section aria-label="모임 질문">
            <h2>
              모임 질문 <small>{questions.length}개</small>
            </h2>
            {questions.length === 0 && <p>아직 공유된 질문이 없어요.</p>}
            {questions.map((item, index) => (
              <article key={index}>
                <strong>
                  <AvatarChip name={item.authorName} avatarKey={item.avatarKey} label="" size={44} />
                  {item.authorName}
                </strong>
                <p>{item.text}</p>
                {item.draftThought && (
                  <details>
                    <summary>질문에 담긴 생각</summary>
                    <p>{item.draftThought}</p>
                  </details>
                )}
              </article>
            ))}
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
