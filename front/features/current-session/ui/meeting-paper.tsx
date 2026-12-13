import { type ComponentProps, type ReactNode, useState, useEffect, useRef } from "react";
import { ReaderIcon, ReaderPortrait } from "@readmates/design-system";
import { AvatarChip } from "@/shared/ui/avatar-chip";
import { formatDateLabel, formatDeadlineLabel } from "@/shared/ui/readmates-display";
import {
  MAX_QUESTION_INPUT_COUNT,
  canRemoveQuestionInput,
  canAddQuestionInput,
} from "../model/current-session-form-model";
import type { QuestionEditor } from "./current-session-question-editor";
import { SaveFeedback } from "./current-session-primitives";
import type { CurrentSession, InternalLinkComponent } from "./current-session-types";
import { readQuestionPage, withQuestionPage } from "@/shared/model/question-page";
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
  if (panel === "write") {
    return (
      <main className="nr-paper nr-compose">
        <header>
          <div>
            <h1>{session.bookTitle}</h1>
            <small>
              {session.sessionNumber}차 ·{" "}
              {session.questionDeadlineAt
                ? formatDeadlineLabel(session.questionDeadlineAt) + " 마감"
                : "마감 미정"}
            </small>
          </div>
          <ReaderPortrait index={10} />
        </header>
        <div className="nr-paper-rule">
          <h2>질문 쓰기</h2>
          <Link href={current} className="nr-paper-back">
            <ReaderIcon name="close" size={24} />
            <span className="rm-sr-only">이번 모임으로 돌아가기</span>
          </Link>
        </div>
        <Notebook {...questions} questionNumber={questionNumber} passages={passages} />
        <Link className="nr-paper-back" href={current + "?panel=board"}>
          모임 질문 보기 →
        </Link>
      </main>
    );
  }
  return (
    <main className={`nr-paper ${board ? "nr-question-board" : panel === "reviews" ? "nr-review-book" : ""}`}>
      <header className={board ? "is-board" : ""}>
        <p className="eyebrow">{board ? session.sessionNumber + "번째 모임" : formatDateLabel(session.date)}</p>
        <h1>{title}</h1>
        <strong>{session.bookTitle}</strong>
        {board && <ReaderPortrait index={10} />}
        {shared && writable && (
          <Link
            className={board ? "nr-write" : "nr-paper-back"}
            href={current + (board ? "?panel=write" : "?panel=review")}
          >
            {board ? (
              <>
                <ReaderIcon name="pen" size={17} />
                질문 쓰기
              </>
            ) : (
              "서평 쓰기"
            )}
          </Link>
        )}
      </header>
      <div className="nr-paper-body">
        {shared ? (
          <>
            {board && (
              <div className="nr-paper-rule">
                <h2>{entries.length}개의 질문</h2>
                <Link href="/app">한 명씩 읽기 →</Link>
              </div>
            )}
            {board ? (
              <>
                {entries.map((q, i) => {
                  const { text, page } = readQuestionPage(q.text);
                  return (
                    <article key={i}>
                      <AvatarChip avatarKey={q.avatarKey} name={q.authorName} label="" size={46} />
                      <div>
                        <b>
                          {q.authorName}
                          {page && " · " + page + "쪽"}
                        </b>
                        <p>{text}</p>
                        {q.draftThought && (
                          <details>
                            <summary>초안 생각 펼치기</summary>
                            {q.draftThought}
                          </details>
                        )}
                      </div>
                    </article>
                  );
                })}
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
          <Link href={current + (board ? "?panel=reviews" : "?panel=board")} className="nr-paper-back">
            {board ? "서평" : "모임 질문"} →
          </Link>
        )}
        <Link href={current} className="nr-paper-back">
          이번 모임
        </Link>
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
      </div>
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
  const [held, setHeld] = useState<typeof inputs | null>(null);
  const [pendingPages, setPendingPages] = useState<Record<string, string>>({});
  const { text, page: savedPage } = readQuestionPage(active.text);
  const page = text.trim() ? savedPage : (pendingPages[active.clientId] ?? "");
  function update(next: string, leaf: string) {
    setPendingPages((previous) => ({ ...previous, [active.clientId]: leaf }));
    onChangeQuestion(index, withQuestionPage(next, leaf));
  }
  return (
    <>
      <textarea
        key={active.clientId}
        ref={field}
        aria-label={"질문 " + (index + 1) + " 내용"}
        value={text}
        rows={4}
        onChange={(e) => update(e.target.value, page)}
        placeholder="함께 이야기하고 싶은 대목은요?"
      />
      <div className="nr-page-number">
        <label>
          책 쪽수{" "}
          <input
            inputMode="numeric"
            maxLength={5}
            placeholder="선택"
            value={page}
            onChange={(e) => update(text, e.target.value.replace(/\D/g, "").replace(/^0+/, ""))}
          />
        </label>
        <span>
          {Array.from(text).length} / 300{Array.from(text).length > 300 && " (권장 분량 초과)"}
        </span>
      </div>
      {passages}
      <p className="small">저장하면 참여자에게 보여요. 최대 5개까지 함께 저장하며, 비운 질문은 삭제돼요.</p>
      {validationMessage && <p role="alert">{validationMessage}</p>}
      <div className="nr-paper-footer">
        <button type="button" disabled={busy} onClick={() => setHeld(inputs)}>
          임시 저장
        </button>
        <button
          type="button"
          className="nr-write"
          disabled={busy}
          onClick={() => {
            setHeld(null);
            onSaveQuestions();
          }}
        >
          <ReaderIcon name="tick" size={20} />
          질문 남기기
        </button>
      </div>
      {held === inputs ? (
        <div role="status">이 탭에 임시 저장했어요.</div>
      ) : (
        <SaveFeedback scope="question" status={saveStatus} />
      )}
      <p className="small">이 탭을 열어 두면 작성 중인 질문을 이어 쓸 수 있어요.</p>
      <div className="nr-paper-rule nr-sheet-tabs" role="group" aria-label="다른 질문 편집">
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
      <div className="nr-paper-footer">
        <span>
          내 질문 {writtenQuestionCount} / {MAX_QUESTION_INPUT_COUNT}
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
    </>
  );
}
