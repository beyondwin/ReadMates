import { ReaderIcon } from "@readmates/design-system";
import type { CurrentSessionReadView } from "@/shared/model/current-session-read-view";
import { readQuestionPage } from "@/shared/model/question-page";
import { AvatarChip } from "@/shared/ui/avatar-chip";
import { Link } from "./archive-link";
import { questionHref } from "@/shared/routing/question-position";

const current = "/app/session/current";
const editor = current + "?panel=write";

function questionAction(questions: CurrentSessionReadView["myQuestions"], limit: number, draftSlot?: number) {
  if (draftSlot) return { label: "이어서 쓰기", slot: draftSlot };
  if (!questions.length) return { label: "질문 쓰기", slot: null };
  if (questions.length === 1) return { label: "두 번째 질문", slot: questions[0].priority === 1 ? 2 : 1 };
  return { label: questions.length >= limit ? "내 질문 관리" : "내 질문 보기", slot: questions[0].priority };
}

export function MyCurrentWriting({ session, questionLimit, draftSlot, retry }: {
  session: CurrentSessionReadView | null | undefined;
  questionLimit: number;
  draftSlot?: number;
  retry?: () => void;
}) {
  const writing = session?.capabilities.canWrite ? session : null;
  const action = writing && questionAction(writing.myQuestions, questionLimit, draftSlot);
  function editQuestion(slot: number) {
    const id = writing?.myQuestions.find(item => item.priority === slot)?.questionId;
    return id ? questionHref(editor, writing?.sessionId, id) : editor + "&question=" + slot;
  }
  return (
    <section className="nr-my-current" aria-label="이번 모임">
      <header className="nr-my-meeting">
        <h2>이번 모임</h2>
        {action ? (
          <Link className="nr-write" to={draftSlot ? editor + "&question=" + draftSlot : action.slot ? editQuestion(action.slot) : editor}>
            <ReaderIcon name="pen" size={17} /> {action.label}
          </Link>
        ) : session ? (
          <Link className="nr-write" to={current + "?panel=board"}>
            모임 질문 보기 <ReaderIcon name="next" size={17} />
          </Link>
        ) : retry && (
          <button type="button" className="nr-write" onClick={retry}>다시 시도</button>
        )}
      </header>
      {retry ? (
        <p role="status">이번 모임을 불러오지 못했어요.</p>
      ) : session === undefined ? (
        <p role="status">이번 모임을 불러오고 있어요.</p>
      ) : !session ? (
        <p>아직 열린 모임이 없어요.</p>
      ) : !writing ? (
        <p>이번 모임은 참여한 독자만 글을 남길 수 있어요.</p>
      ) : (
        <>
          {!writing.myQuestions.length && <p>아직 질문이 없어요.</p>}
          {writing.myQuestions.map((question) => {
            const { page, text } = readQuestionPage(question.text);
            return (
              <Link key={question.questionId ?? question.priority} to={editQuestion(question.priority)}>
                <AvatarChip avatarKey={question.avatarKey} name={question.authorName} label="" size={46} />
                <span>
                  <small>{question.authorName}{page && " · " + page + "쪽"}</small>
                  {text}
                </span>
                <ReaderIcon name="pen" size={18} />
                <span className="rm-sr-only">질문 {question.priority} 수정</span>
              </Link>
            );
          })}
          {writing.myOneLineReview && (
            <Link to={current + "?panel=after"}>
              <strong>{writing.myOneLineReview.text}</strong>
              <small>한줄평</small>
              <ReaderIcon name="pen" size={18} />
            </Link>
          )}
          {writing.myLongReview && (
            <Link to={current + "?panel=review"}>
              <strong>{writing.myLongReview.body}</strong>
              <small>서평</small>
              <ReaderIcon name="pen" size={18} />
            </Link>
          )}
        </>
      )}
    </section>
  );
}
