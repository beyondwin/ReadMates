import { QuestionDraftNotice } from "./question-draft-notice";
import { QuestionPosition, findQuestion, positionOf, questionHref } from "@/shared/routing/question-position";
import { type ComponentProps, type ReactNode, useState, useEffect, useRef, useContext } from "react";
import { ReaderClubName } from "@/shared/ui/reader-club";
import { ReaderIcon, ReaderPortrait } from "@readmates/design-system";
import { AvatarChip } from "@/shared/ui/avatar-chip";
import { meetingDeadline } from "@/shared/ui/meeting-date";
import { formatDateLabel } from "@/shared/ui/readmates-display";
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
  canOpenQuestion,
  panel,
  questionNumber,
  passages,
  questions,
  line,
  review,
  backdrop,
}: {
  session: CurrentSession;
  link: InternalLinkComponent;
  writable: boolean;
  canOpenQuestion: boolean;
  panel: "board" | "reviews" | "write" | "after" | "review";
  questionNumber: number;
  passages: ReactNode;
  questions: Editor;
  backdrop: ReactNode;
  line: ReactNode;
  review: ReactNode;
}) {
  const clubName = useContext(ReaderClubName);
  const board = panel === "board";
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const sheet = dialog.current;
    if (!sheet) return;
    sheet.showModal();
    sheet.querySelector("textarea")?.focus({ preventScroll: true });
    return () => sheet.close();
  }, [panel]);
  const [expanded, setExpanded] = useState(false);
  const { questions: entries, longReviews } = session.board;
  const position = useContext(QuestionPosition);
  const restored = board && canOpenQuestion && position?.saved ? findQuestion(entries, position.saved) : null;
  function readAt(index: number) {
    const id = entries[index].questionId;
    return id ? questionHref("/app", session.sessionId, id)
      : `/app?session=${encodeURIComponent(session.sessionId)}&question=${index + 1}`;
  }
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (restored === null) return;
    const frame = requestAnimationFrame(() => {
      const row = restored < 0
        ? list.current?.querySelector<HTMLElement>('[role="status"]')
        : list.current?.querySelectorAll<HTMLElement>(".nr-question-pick")[restored];
      row?.focus({ preventScroll: true });
      row?.scrollIntoView?.({ block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [restored]);
  const title = {
    board: "모임 질문",
    reviews: "서평",
    write: "질문 쓰기",
    after: "나의 한줄평",
    review: "서평",
  }[panel];
  if (panel === "after" || panel === "review") {
    const isLine = panel === "after";
    return (
      <main className="nr-writing">
        {backdrop}
        <dialog ref={dialog} aria-labelledby="nr-writing-title" className="nr-dialog nr-writing-sheet"
          onCancel={event => {
            event.preventDefault();
            dialog.current?.querySelector<HTMLAnchorElement>(".nr-writing-close")?.click();
          }}>
          <header>
            <h2 id="nr-writing-title">{title}</h2>
            <Link className="nr-writing-close" href={current}>
              <ReaderIcon name="close" size={24} /><span className="rm-sr-only">이번 모임으로 돌아가기</span>
            </Link>
          </header>
          {isLine ? line : review}
        </dialog>
      </main>
    );
  }
  if (panel === "write") {
    const deadline = meetingDeadline(session.questionDeadlineAt);
    return (
      <main className="nr-paper nr-compose">
        <header>
          <div>
            <h1>{session.bookTitle}</h1>
            <small>
              {session.sessionNumber}회 · {deadline ? deadline + " 마감" : "마감 미정"}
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
        {questions.privateDraft?.loading ? <QuestionDraftNotice draft={questions.privateDraft} /> : position?.requested && "questionId" in position.requested ? (
          <LinkedNotebook
            key={position.requested.questionId}
            id={position.requested.questionId}
            editor={questions}
            passages={passages}
            link={Link}
          />
        ) : <Notebook {...questions} questionNumber={questionNumber} passages={passages} />}
        <Link className="nr-paper-back" href={current + "?panel=board"}>
          모임 질문 보기 →
        </Link>
      </main>
    );
  }
  return (
    <main className={`nr-paper ${board ? "nr-question-board" : panel === "reviews" ? "nr-review-book" : ""}`}>
      <header className={board ? "is-board" : ""}>
        <p className="eyebrow">{board ? session.sessionNumber + "번째 모임" : clubName || formatDateLabel(session.date)}</p>
        <h1>{title}</h1>
        <strong>{session.bookTitle}</strong>
        {board && <ReaderPortrait index={10} />}
        {writable && (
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
              session.myLongReview ? "내 서평 수정" : "서평 쓰기"
            )}
          </Link>
        )}
      </header>
      <div className="nr-paper-body" ref={list}>
        {restored === -1 && (
          <p role="status" tabIndex={-1}>
            선택한 질문을 찾을 수 없어요. <Link href={current + "?panel=board"}>모임 질문에서 다시 고르기</Link>
          </p>
        )}

            {board && (
              <div className="nr-paper-rule">
                <h2>{entries.length}개의 질문</h2>
                {canOpenQuestion && entries.length > 1 && (
                  <Link {...position?.link(positionOf(entries, 0))} href={readAt(0)}>한 명씩 읽기 →</Link>
                )}
              </div>
            )}
            {board ? (
              <>
                {entries.map((q, i) => {
                  const { text, page } = readQuestionPage(q.text);
                  const content = (
                    <>
                      <AvatarChip avatarKey={q.avatarKey} name={q.authorName} label="" size={46} />
                      <div>
                        <b>{q.authorName}{page && " · " + page + "쪽"}</b>
                        <p>{text}</p>
                      </div>
                    </>
                  );
                  return (
                    <article key={q.questionId ?? i} data-selected={restored === i}>
                      {canOpenQuestion ? (
                        <Link className="nr-question-pick" {...position?.link(positionOf(entries, i))} href={readAt(i)}>
                          {content}
                        </Link>
                      ) : (
                        <div className="nr-question-pick">{content}</div>
                      )}
                      {q.draftThought && (
                        <details>
                          <summary>질문에 담긴 생각</summary>
                          {q.draftThought}
                        </details>
                      )}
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
        <div className="nr-paper-links">
          <Link href={current + (board ? "?panel=reviews" : "?panel=board")} className="nr-paper-back">
            {board ? "서평" : "모임 질문"} <ReaderIcon name="next" size={16} />
          </Link>
          <Link href={current} className="nr-paper-back">이번 모임</Link>
          <button
            type="button"
            className="nr-paper-back"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            모임 정보 {expanded ? "접기" : "보기"}
          </button>
        </div>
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

// Resolve once when opening an editor. Reordering or removing a row while
// editing must not unmount the notebook or change the user's selection.
function LinkedNotebook({ id, editor, passages, link: Link }: {
  id: string;
  editor: Editor;
  passages: ReactNode;
  link: InternalLinkComponent;
}) {
  const [index] = useState(() => id ? editor.questionInputs.findIndex(item => item.questionId === id) : -1);
  return index < 0 ? (
    <p role="status">
      선택한 질문을 찾을 수 없어요. <Link href={current + "?panel=write"}>내 질문에서 다시 고르기</Link>
    </p>
  ) : <Notebook {...editor} questionNumber={index + 1} passages={passages} />;
}

function Notebook({
  questionNumber,
  passages,
  questionInputs: inputs,
  privateDraft,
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
  const busy = saveStatus === "saving" || privateDraft?.blocked;
  const [held, setHeld] = useState<typeof inputs | null>(null);
  const [pendingPages, setPendingPages] = useState<Record<string, string>>({});
  const { text, page: savedPage } = readQuestionPage(active.text);
  const page = text.trim() ? savedPage : (pendingPages[active.clientId] ?? "");
  function move(offset: number) {
    const target = index + offset;
    if (!privateDraft || !inputs[target]) return;
    const ordered = inputs.slice();
    ordered.splice(index, 1);
    ordered.splice(target, 0, active);
    privateDraft.edit(ordered);
    setIndex(target);
  }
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
        disabled={privateDraft?.blocked}
        onCompositionStart={() => privateDraft?.compose(true)}
        onCompositionEnd={() => privateDraft?.compose(false)}
        onChange={(e) => update(e.target.value, page)}
        placeholder="함께 이야기하고 싶은 대목은요?"
      />
      <div className="nr-page-number">
        <label>
          책 쪽수{" "}
          <input
            disabled={privateDraft?.blocked}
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
      <p className="small">{privateDraft ? "질문 두 개를 준비해요. 최대 5개까지 남길 수 있고, 모임 공개 설정에 따라 게스트도 읽을 수 있어요." : "질문 두 개를 준비해요. 최대 5개까지 함께 저장하며, 비운 질문은 삭제돼요. 저장하면 참여자에게 보여요."}</p>
      {validationMessage && <p role="alert">{validationMessage}</p>}
      <div className="nr-paper-footer">
        <button
          type="button"
          disabled={busy || (privateDraft && (!privateDraft.dirty || !!privateDraft.remote || privateDraft.phase === "saving"))}
          onClick={() => privateDraft ? void privateDraft.flush() : setHeld(inputs)}
        >
          임시 저장
        </button>
        <button
          type="button"
          className="nr-write"
          disabled={busy || !!privateDraft?.remote}
          onClick={() => {
            setHeld(null);
            onSaveQuestions();
          }}
        >
          <ReaderIcon name="tick" size={20} />
          질문 남기기
        </button>
      </div>
      {privateDraft ? <QuestionDraftNotice draft={privateDraft} /> : held === inputs ? (
        <div role="status">이 탭에 임시 저장했어요.</div>
      ) : (
        <SaveFeedback scope="question" status={saveStatus} />
      )}
      {!privateDraft && <p className="small">이 탭을 열어 두면 작성 중인 질문을 이어 쓸 수 있어요.</p>}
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
        {privateDraft && writtenQuestionCount > 1 && (
          <div className="nr-move-question" role="group" aria-label="질문 순서 바꾸기">
            <button type="button" disabled={busy || !index} aria-label="앞으로 옮기기" onClick={() => move(-1)}>
              <ReaderIcon name="previous" size={19} />
            </button>
            <button type="button" disabled={busy || index === inputs.length - 1} aria-label="뒤로 옮기기" onClick={() => move(1)}>
              <ReaderIcon name="next" size={19} />
            </button>
          </div>
        )}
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
