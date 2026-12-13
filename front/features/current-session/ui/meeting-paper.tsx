import { type ComponentProps, type ReactNode, useState, useEffect, useRef } from "react";
import { ReaderIcon } from "@readmates/design-system";
import { AvatarChip } from "@/shared/ui/avatar-chip";
import { formatDateLabel } from "@/shared/ui/readmates-display";
import {
  MAX_QUESTION_INPUT_COUNT,
  canRemoveQuestionInput,
  canAddQuestionInput,
} from "../model/current-session-form-model";
import type { QuestionEditor } from "./current-session-question-editor";
import { SaveFeedback } from "./current-session-primitives";
import type { CurrentSession, InternalLinkComponent } from "./current-session-types";
import "./meeting-paper.css";

type Editor = Omit<ComponentProps<typeof QuestionEditor>, "variant">;

const current = "/app/session/current";

export function MeetingPaper({
  session,
  link: Link,
  writable,
  panel,
  questionNumber,
  passages,
  questions,
  line,
  review,
}: {
  session: CurrentSession;
  link: InternalLinkComponent;
  writable: boolean;
  panel: "board" | "reviews" | "write" | "after" | "review";
  questionNumber: number;
  passages: ReactNode;
  questions: Editor;
  line: ReactNode;
  review: ReactNode;
}) {
  const board = panel === "board";
  const shared = board || panel === "reviews";
  const [expanded, setExpanded] = useState(false);
  const { questions: entries, longReviews } = session.board;
  const title = {
    board: "모임 질문",
    reviews: "서평",
    write: "질문 쓰기",
    after: "한줄평 쓰기",
    review: "서평 쓰기",
  }[panel];
  return (
    <main className="nr-paper">
      <Link className="nr-paper-back" href={current}>
        <ReaderIcon name="previous" size={18} /> 이번 모임
      </Link>
      <header className={board ? "is-board" : ""}>
        <p className="eyebrow">
          {session.sessionNumber}번째 모임 · {formatDateLabel(session.date)}
        </p>
        <h1>{title}</h1>
        <strong>{session.bookTitle}</strong>
        {shared && writable && (
          <Link className="nr-write" href={current + (board ? "?panel=write" : "?panel=review")}>
            <ReaderIcon name="pen" size={17} />
            {board ? "질문 쓰기" : "서평 쓰기"}
          </Link>
        )}
      </header>
      {shared ? (
        <>
          <div className="nr-paper-rule">
            <h2>{board ? entries.length + "개의 질문" : "함께 쓴 서평 · " + longReviews.length}</h2>
            <Link href={current + (board ? "?panel=reviews" : "?panel=board")}>
              {board ? "서평" : "모임 질문"} →
            </Link>
          </div>
          {board ? (
            <>
              {entries.map((q, i) => (
                <article key={i}>
                  <AvatarChip avatarKey={q.avatarKey} name={q.authorName} label="" size={46} />
                  <div>
                    <b>{q.authorName}</b>
                    <p>{q.text}</p>
                    {q.draftThought && (
                      <details>
                        <summary>초안 생각 펼치기</summary>
                        {q.draftThought}
                      </details>
                    )}
                  </div>
                </article>
              ))}
              {!entries.length && <p>아직 함께 남긴 질문이 없어요.</p>}
            </>
          ) : (
            <>
              {longReviews.map((r, i) => (
                <article key={i} className="nr-letter">
                  <AvatarChip avatarKey={r.avatarKey} name={r.authorName} label="" size={54} />
                  <b>{r.authorName}</b>
                  <p>{r.body}</p>
                </article>
              ))}
              {!longReviews.length && <p>아직 함께 쓴 서평이 없어요.</p>}
            </>
          )}
        </>
      ) : panel === "write" ? (
        <>
          <Notebook {...questions} questionNumber={questionNumber} passages={passages} />
          <Link className="nr-paper-back" href={current + "?panel=board"}>
            모임 질문 보기 →
          </Link>
        </>
      ) : (
        <>
          <nav className="nr-paper-rule" aria-label="글 종류">
            <Link
              aria-current={panel === "after" ? "page" : undefined}
              className={panel === "after" ? "is-active" : ""}
              href={current + "?panel=after"}
            >
              한줄평
            </Link>
            <Link
              aria-current={panel === "review" ? "page" : undefined}
              className={panel === "review" ? "is-active" : ""}
              href={current + "?panel=review"}
            >
              서평
            </Link>
          </nav>
          {panel === "after" ? line : review}
          <Link
            className="nr-paper-back"
            href={panel === "review" ? current + "?panel=reviews" : "/app?panel=lines"}
          >
            {panel === "review" ? "함께 쓴 서평" : "모두의 한줄평"} →
          </Link>
        </>
      )}
      {shared && (
        <button
          type="button"
          className="nr-paper-back"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          모임 정보 {expanded ? "접기" : "보기"}
        </button>
      )}
      {expanded && (
        <p>
          {formatDateLabel(session.date)} · {session.startTime.slice(0, 5)}–{session.endTime.slice(0, 5)}{" "}
          {session.locationLabel}
        </p>
      )}
    </main>
  );
}

function Notebook({
  questionNumber,
  passages,
  questionInputs: inputs,
  writtenQuestionCount,
  onChangeQuestion,
  onAddQuestion,
  onRemoveQuestion,
  onSaveQuestions,
  saveStatus,
  validationMessage,
}: Editor & { questionNumber: number; passages: ReactNode }) {
  const [selectedIndex, setIndex] = useState(
    Number.isInteger(questionNumber) && inputs[questionNumber - 1] ? questionNumber - 1 : 0,
  );
  const index = Math.min(selectedIndex, inputs.length - 1);
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    field.current?.focus({ preventScroll: true });
  }, [index]);
  const active = inputs[index];
  const busy = saveStatus === "saving";
  return (
    <>
      <div className="nr-paper-rule">
        {inputs.map((item, i) => (
          <button
            key={item.clientId}
            type="button"
            aria-pressed={index === i}
            aria-label={"질문 " + (i + 1)}
            onClick={() => setIndex(i)}
          >
            {i + 1}
            {item.text.trim() ? " ●" : ""}
          </button>
        ))}
        {canAddQuestionInput(inputs) && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              onAddQuestion();
              setIndex(inputs.length);
            }}
          >
            + 질문 추가
          </button>
        )}
      </div>
      <textarea
        key={active.clientId}
        ref={field}
        aria-label={"질문 " + (index + 1) + " 내용"}
        value={active.text}
        rows={6}
        onChange={(e) => onChangeQuestion(index, e.target.value)}
        placeholder="함께 이야기하고 싶은 대목은요?"
      />
      <div className="nr-paper-footer">
        <span>
          {Array.from(active.text).length}자 · 전체 {writtenQuestionCount}/{MAX_QUESTION_INPUT_COUNT}
        </span>
        {canRemoveQuestionInput(inputs) && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              onRemoveQuestion(index);
              setIndex(Math.max(0, index - 1));
            }}
          >
            질문 {index + 1} 삭제
          </button>
        )}
      </div>
      {passages}
      <p className="small">
        작성 중인 글은 이 탭에 잠시 보관돼요. 저장하면 모든 질문이 모임 참여자에게 보이고, 비운 질문은 삭제돼요.
      </p>
      {validationMessage && <p role="alert">{validationMessage}</p>}
      <div className="nr-paper-footer">
        <SaveFeedback scope="question" status={saveStatus} />
        <button type="button" className="btn btn-primary" disabled={busy} onClick={onSaveQuestions}>
          질문 저장
        </button>
      </div>
    </>
  );
}
