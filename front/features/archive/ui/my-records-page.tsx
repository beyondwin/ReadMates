import { ReaderIcon } from "@readmates/design-system";
import type { ArchiveQuestionItem, ArchiveReviewItem } from "../model/archive-model";
import { Link } from "./archive-link";
import { appSessionHref, readmatesReturnState } from "./archive-route-continuity";
import { MyReadingJourney, type MyReadingJourneyProps } from "./my-page/my-reading-journey";

type MyRecordsProps = MyReadingJourneyProps & {
  questions?: ArchiveQuestionItem[] | null;
  reviews?: ArchiveReviewItem[] | null;
};

function PersonalWriting({
  kind,
  items,
}: {
  kind: "questions" | "reviews";
  items: (ArchiveQuestionItem | ArchiveReviewItem)[] | null;
}) {
  const questions = kind === "questions";
  const label = questions ? "질문" : "서평";
  return (
    <section className="nr-writings">
      <header>
        <h2>{questions ? "지난 질문" : "최근 서평"}</h2>
        <Link to={"/app/archive?view=" + kind}>
          내 {label} <ReaderIcon name="next" size={18} />
        </Link>
      </header>
      {items === null ? (
        <p role="status">{label}을 불러오지 못했어요.</p>
      ) : items.length === 0 ? (
        <p>아직 남긴 {label}이 없어요.</p>
      ) : (
        items.map((item) => (
          <Link
            key={item.sessionId + "-" + ("priority" in item ? item.priority : kind)}
            to={appSessionHref(item.sessionId, questions ? "questions" : "long-reviews")}
            state={readmatesReturnState({ href: "/app/me/records", label: "내 기록" })}
          >
            <strong>{item.text}</strong>
            <span>{item.bookTitle}</span>
            <ReaderIcon name="next" size={18} />
          </Link>
        ))
      )}
    </section>
  );
}

export function MyRecordsPage({ questions, reviews, ...props }: MyRecordsProps) {
  return (
    <main className="rm-my-records-page">
      <header className="rm-my-records-page__header">
        <p className="rm-my-shelf-kicker desktop-only">내 공간</p>
        <h1>내 기록</h1>
      </header>
      {questions !== undefined && (
        <>
          <div className="nr-my-meeting">
            <h2>이번 모임</h2>
            <Link to="/app/session/current" className="nr-write">
              모임 보기 <ReaderIcon name="next" size={18} />
            </Link>
          </div>
          <PersonalWriting kind="questions" items={questions} />
        </>
      )}
      {reviews !== undefined && <PersonalWriting kind="reviews" items={reviews} />}
      <MyReadingJourney {...props} heading="전체 기록" />
      {!props.items.length && !props.hasMore && <p>참석한 모임의 책이 여기에 쌓여요.</p>}
    </main>
  );
}
