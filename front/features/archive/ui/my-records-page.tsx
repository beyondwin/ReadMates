import { type ReactNode, useContext, useState } from "react";
import { ReaderClubName } from "@/shared/ui/reader-club";
import { ReaderIcon } from "@readmates/design-system";
import type { ArchiveQuestionItem, ArchiveReviewItem } from "../model/archive-model";
import { Link } from "./archive-link";
import { appSessionHref, readmatesReturnState } from "./archive-route-continuity";
import { MyReadingJourney, type MyReadingJourneyProps } from "./my-page/my-reading-journey";

type MyRecordsProps = MyReadingJourneyProps & {
  currentWriting?: ReactNode;
  questions?: ArchiveQuestionItem[] | null;
  reviews?: ArchiveReviewItem[] | null;
};

type PreviousLine = { sessionId: string; title: string; text: string };

export function PreviousLines({ lines, retry }: { lines?: PreviousLine[]; retry?: () => void }) {
  const [limit, setLimit] = useState(6);
  return (
    <section className="nr-writings" aria-label="지난 한줄평">
      <header><h2>지난 한줄평</h2></header>
      {retry ? (
        <button type="button" className="btn btn-quiet" onClick={retry}>한줄평 다시 불러오기</button>
      ) : !lines ? (
        <p role="status">한줄평을 불러오고 있어요.</p>
      ) : !lines.length ? (
        <p>아직 남긴 한줄평이 없어요.</p>
      ) : (
        <>
          {lines.slice(0, limit).map(({ sessionId, title, text }) => (
            <Link
              key={sessionId}
              to={appSessionHref(sessionId, "my-line")}
              state={readmatesReturnState({ href: "/app/me/records", label: "내 기록" })}
            >
              <strong>{text}</strong>
              <span>{title}</span>
              <ReaderIcon name="next" size={18} />
            </Link>
          ))}
          {lines.length > limit && (
            <button type="button" className="btn btn-quiet" onClick={() => setLimit(limit + 6)}>
              지난 한줄평 더 보기
            </button>
          )}
        </>
      )}
    </section>
  );
}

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
          내 {label} 전체 보기 <ReaderIcon name="next" size={18} />
        </Link>
      </header>
      {items === null ? (
        <p role="status">{label}을 불러오지 못했어요.</p>
      ) : items.length === 0 ? (
        <p>아직 남긴 {label}이 없어요.</p>
      ) : (
        items.slice(0, 2).map((item) => (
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

export function MyRecordsPage({ currentWriting, questions, reviews, ...props }: MyRecordsProps) {
  const clubName = useContext(ReaderClubName);
  const journey = <MyReadingJourney {...props} heading="전체 기록" />;
  const hasWriting = Boolean(questions?.length || reviews?.length);
  return (
    <main className="rm-my-records-page">
      <header className="rm-my-records-page__header">
        {clubName ? <p className="eyebrow">{clubName}</p> : <p className="rm-my-shelf-kicker desktop-only">내 공간</p>}
        <div className="nr-record-views">
          <h1>내 기록</h1>
          {questions !== undefined && (
            <Link to="/app/me/reading?view=books">책으로 보기 <ReaderIcon name="library" size={18} /></Link>
          )}
        </div>
      </header>
      {currentWriting}
      {questions !== undefined && <PersonalWriting kind="questions" items={questions} />}
      {reviews !== undefined && <PersonalWriting kind="reviews" items={reviews} />}
      {hasWriting && props.items.length > 0 ? (
        <details className="nr-my-history">
          <summary>책별 기록과 피드백</summary>
          {journey}
        </details>
      ) : journey}
      {!props.items.length && !props.hasMore && <p>참석한 모임의 책이 여기에 쌓여요.</p>}
    </main>
  );
}
