import { QuestionPosition, findQuestion, positionOf, questionHref } from "@/shared/routing/question-position";
import { AvatarChip } from "@/shared/ui/avatar-chip";
import { ReaderIcon, ReaderPortrait } from "@readmates/design-system";
import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { CurrentSessionReadView, CurrentSessionQuestion } from "@/shared/model/current-session-read-view";
import type { RsvpStatus } from "@/shared/model/current-session-contracts";
import { meetingDate, meetingDeadline, meetingHour } from "@/shared/ui/meeting-date";
import { PlainMemberHomeLink, type MemberHomeLinkComponent } from "./member-home-link";
import { readQuestionPage } from "@/shared/model/question-page";
import { homePreparationAction, questionDeadlinePassed, type HomeDraftHint } from "../model/member-home-view-model";
import "./question-table.css";

type ResponseStatus = Exclude<RsvpStatus, "NO_RESPONSE">;
type Session = Pick<
  CurrentSessionReadView,
  "bookTitle" | "date" | "startTime" | "myOneLineReview" | "myQuestions" | "myRsvpStatus"
> & {
  locationLabel?: string | null;
  questionDeadlineAt?: string;
  sessionId?: string;
  myCheckin?: CurrentSessionReadView["myCheckin"];
  attendees?: CurrentSessionReadView["attendees"];
  board: { questions: CurrentSessionQuestion[] };
};
const labels = { NO_RESPONSE: "참석 응답",GOING: "참석", MAYBE: "아직 미정", DECLINED: "불참" };
const choices: ResponseStatus[] = ["GOING", "MAYBE", "DECLINED"];

function ResponsePicker({
  initial,
  onRespond,
}: {
  initial: RsvpStatus;
  onRespond: (status: ResponseStatus) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [confirmed, setConfirmed] = useState(initial);
  const [state, setState] = useState<"idle" | "saving" | "failed">("idle");
  async function save(status: ResponseStatus) {
    if (state === "saving") return;
    setState("saving");
    dialog.current?.close();
    try {
      await onRespond(status);
      setConfirmed(status);
      setState("idle");
    } catch {
      setState("failed");
    }
  }
  return (
    <div className="nr-response">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-disabled={state === "saving"}
        onClick={() => {
          if (state !== "saving") dialog.current?.showModal();
        }}
      >
        <span>{state === "saving" ? "저장 중" : labels[confirmed]}</span>
        <ReaderIcon name="more" size={16} />
      </button>
      {state === "failed" && <span role="alert">저장하지 못했어요. 다시 선택해 주세요.</span>}
      <dialog className="nr-dialog" ref={dialog} aria-label="참석 응답">
        <h2>이번 모임에 참석하시나요?</h2>
        {choices.map((status) => (
          <button type="button" key={status} aria-pressed={confirmed === status} onClick={() => void save(status)}>
            {labels[status]}
          </button>
        ))}
        <button type="button" onClick={() => dialog.current?.close()}>
          취소
        </button>
      </dialog>
    </div>
  );
}

function Questions({ questions, sessionId, attendees, index, setIndex, Link }: {
  sessionId?: string;
  index: number;
  setIndex: (next: number) => void;
  questions: CurrentSessionQuestion[];
  attendees: Session["attendees"];
  Link: MemberHomeLinkComponent;
}) {
  const position = useContext(QuestionPosition);
  const table = useRef<HTMLDivElement>(null);
  const restoreY = position?.scrollY;
  useEffect(() => {
    if (restoreY === undefined) return;
    const frame = requestAnimationFrame(() => {
      table.current?.querySelector<HTMLAnchorElement>(".nr-question a")?.focus({ preventScroll: true });
      window.scrollTo({ top: restoreY, behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [restoreY]);
  const start = useRef<{ x: number; y: number } | null>(null);
  const current = index % questions.length;
  const question = questions[current];
  const readers = new Map<string, number[]>();
  // The board exposes no member id. Never group indistinguishable attendees.
  const identity = (item: CurrentSessionQuestion) => JSON.stringify([item.authorName, item.avatarKey]);
  const ambiguous = new Set<string>();
  const priorities = new Set<string>();
  for (const item of questions) {
    const key = identity(item);
    const priority = key + ":" + item.priority;
    if (priorities.has(priority) || (attendees?.filter((a) =>
      a.displayName === item.authorName && a.avatarKey === item.avatarKey).length ?? 0) > 1) {
      ambiguous.add(key);
    }
    priorities.add(priority);
  }
  const keys = questions.map((item, i) => ambiguous.has(identity(item)) ? String(i) : identity(item));
  keys.forEach((key, i) => {
    const indices = readers.get(key) ?? [];
    indices.push(i);
    readers.set(key, indices);
  });
  const authorQuestions = readers.get(keys[current]) ?? [current];
  function select(next: number) {
    setIndex((next + questions.length) % questions.length);
  }
  const { text, page } = readQuestionPage(question.text);
  const split = text.indexOf(" ", Math.floor(text.length * .32));
  const mark = text.length < 32 && split > 0 && split < text.length * .7;
  return (
    <div
      ref={table}
      className="nr-talk" data-single={questions.length === 1}
      role="group"
      aria-label="모임 질문"
      onKeyDown={(event) => {
        if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
          event.preventDefault();
          select(current + (event.key === "ArrowRight" ? 1 : -1));
        }
      }}
      onTouchStart={(event) => {
        const touch = event.touches[0];
        start.current = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
      }}
      onTouchEnd={(event) => {
        const touch = event.changedTouches[0];
        if (!start.current || !touch) return;
        const dx = touch.clientX - start.current.x;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(touch.clientY - start.current.y) * 1.5)
          select(current + (dx < 0 ? 1 : -1));
        start.current = null;
      }}
    >
      <div className="nr-question">
        {questions.length > 1 && <button
          type="button"
          aria-label="이전 질문"
          onClick={() => select(current - 1)}
        >
          <i className="nr-icon nr-prev" />
        </button>}
        <div aria-live="polite">
          <h1 className={text.length > 65 ? "nr-long" : text.length > 30 ? "nr-mid" : undefined}>
            {mark ? <><span>{text.slice(0, split)}
              <svg aria-hidden="true" viewBox="0 0 196 16" preserveAspectRatio="none">
                <path fill="currentColor" d="M1 9Q36 0 130 5Q168 6 195 12Q113 6 15 12L38 8Z" />
              </svg>
            </span><br />{text.slice(split)}</> : text}
          </h1>
          <p>
            <Link {...position?.link(positionOf(questions, current))} to={questionHref("/app/session/current?panel=board", sessionId, question.questionId)} aria-label="모두의 질문">
              {questions.length === 1 && <AvatarChip avatarKey={question.avatarKey} name={question.authorName} label="" sizeRole="member" />}
              <span className="nr-byline">
                <span>
                  {question.authorName}의 질문{ambiguous.has(identity(question)) && ` ${current + 1}`}
                  {page && " · " + page + "쪽"}
                  {authorQuestions.length > 1 && <> &nbsp;{authorQuestions.indexOf(current) + 1}/{authorQuestions.length}</>}
                </span>
                <ReaderIcon name="more" size={16} />
              </span>
            </Link>
          </p>
        </div>
        {questions.length > 1 && <button
          type="button"
          aria-label="다음 질문"
          onClick={() => select(current + 1)}
        >
          <i className="nr-icon nr-next" />
        </button>}
      </div>
      {questions.length > 1 && <div className="nr-faces">
        {Array.from(readers, ([key, indices]) => {
          const position = indices.indexOf(current);
          return (
            <button
              key={key}
              type="button"
              aria-pressed={position >= 0}
              onClick={() => select(indices[(position + 1) % indices.length])}
            >
              {position >= 0 && (
                <svg className="nr-question-rays" aria-hidden="true" viewBox="0 0 28 34" fill="currentColor">
                  <path d="M7 32L0 24L9 28ZM15 23L6 4L11 6ZM23 19L22 0L26 2Z" />
                </svg>
              )}
              <AvatarChip avatarKey={questions[indices[0]].avatarKey} name={questions[indices[0]].authorName} label="" />
              {questions[indices[0]].authorName}
              {ambiguous.has(identity(questions[indices[0]])) && <span> · 질문 {indices[0] + 1}</span>}
            </button>
          );
        })}
      </div>}
    </div>
  );
}

export function QuestionTable({
  session,
  Link = PlainMemberHomeLink,
  linesPanel,
  startOnLines,
  questionNumber = 1,
  participating = true,
  draftHint,
  onRespond,
}: {
  session: Session;
  linesPanel?: ReactNode;
  startOnLines?: boolean;
  questionNumber?: number;
  participating?: boolean;
  draftHint?: HomeDraftHint;
  Link?: MemberHomeLinkComponent;
  onRespond: (status: ResponseStatus) => Promise<void>;
}) {
  const position = useContext(QuestionPosition);
  const questions = session.board.questions;
  const [selection, setSelection] = useState<{
    questions: CurrentSessionQuestion[];
    index: number;
    position: ReturnType<typeof positionOf>;
  }>();
  const saved = selection?.position ?? position?.saved;
  const initial = Number.isInteger(questionNumber) && questions[questionNumber - 1] ? questionNumber - 1 : 0;
  const index = selection?.questions === questions ? selection.index : saved ? findQuestion(questions, saved) : initial;
  function setIndex(next: number) {
    const choice = positionOf(questions, next);
    setSelection({ questions, index: next, position: choice });
    position?.remember(choice);
  }
  const [selectedLines, setLines] = useState(Boolean(startOnLines));
  const lines = selectedLines && Boolean(linesPanel);
  const target = "/app/session/current";
  const action = homePreparationAction(session, draftHint);
  const deadline = participating ? meetingDeadline(session.questionDeadlineAt) : null;
  return (
    <section className="nr-table" aria-label="이번 모임 질문과 한줄평">
      <div className="nr-table-nav">
        <Link to={target}>《{session.bookTitle}》</Link>
        <div>
          <button type="button" aria-pressed={!lines} onClick={() => setLines(false)}>
            모임 질문
          </button>
          <button type="button" aria-pressed={lines} disabled={!linesPanel} onClick={() => setLines(true)}>
            한줄평
          </button>
        </div>
      </div>
      {lines ? linesPanel : index < 0 ? (
        <div className="nr-table-empty">
          <h1>선택한 질문을 찾을 수 없어요.</h1>
          <Link to={target + "?panel=board"}>모임 질문에서 다시 고르기</Link>
        </div>
      ) : session.board.questions.length ? (
        <Questions
          sessionId={session.sessionId}
          questions={session.board.questions}
          attendees={session.attendees}
          index={index}
          setIndex={setIndex}
          Link={Link}
        />
      ) : (
        <div className="nr-table-empty">
          <ReaderPortrait index={0} />
          {participating && draftHint ? (
            <>
              <h1>{draftHint.needsAttention ? "초안을 확인해 주세요" : "쓰던 질문이 있어요"}</h1>
              <p>{draftHint.needsAttention ? "작성 화면에서 저장 상태를 확인할 수 있어요." : "등록하면 모임에 함께한 사람들과 나눌 수 있어요."}</p>
            </>
          ) : (
            <>
              <h1>어디서 읽기를 멈췄나요?</h1>
              <p>{participating && session.myRsvpStatus !== "DECLINED" ? "이 책의 첫 질문을 남겨 주세요." : "아직 함께 남긴 질문이 없어요."}</p>
            </>
          )}
        </div>
      )}
      {!lines && <div className="nr-table-end" data-respond={participating && action.emphasizeRsvp}>
        <div className="nr-table-when">
          <strong>
            {meetingDate(session.date)} {meetingHour(session.startTime)}
            {session.locationLabel && <small className="nr-table-place">{session.locationLabel}</small>}
          </strong>
          {deadline && (
            <small className="nr-table-deadline">
              {`${questionDeadlinePassed(session.questionDeadlineAt) ? "질문 마감 지남" : "질문 마감"} · ${deadline}`}
            </small>
          )}
        </div>
        {participating ? (
          <ResponsePicker initial={session.myRsvpStatus ?? "NO_RESPONSE"} onRespond={onRespond} />
        ) : (
          <span className="small nr-table-notice">이번 모임에 참여한 독자만 질문을 쓸 수 있어요.</span>
        )}
        {!session.board.questions.length && <Link to={target + "?panel=board"}>모두의 질문</Link>}
        {participating && (
          <>
            <Link className="nr-my-prep" to={target + "?panel=write"}>
              <ReaderIcon name={!draftHint && session.myQuestions.length >= 2 ? "tick" : "bookmark"} size={16} />
              {draftHint ? (
                <span className="nr-draft-progress">
                  <span>{draftHint.needsAttention ? "초안 확인 필요" : "나만 보는 초안"}</span>
                  <span>등록 {session.myQuestions.length} / 2개</span>
                </span>
              ) : session.myQuestions.length >= 2 ? "질문 준비 완료 · " + session.myQuestions.length + "개"
                : "내 질문 " + session.myQuestions.length + " / 2개"}
              <ReaderIcon name="more" size={16} />
            </Link>
            <Link className="nr-write" to={action.href}>
              {action.href.includes("panel=write")
                ? <i className="nr-icon" aria-hidden="true" />
                : <ReaderIcon name={action.href.includes("panel=progress") ? "bookmark" : "book"} size={18} />}
              {action.label}
            </Link>
          </>
        )}
      </div>}
    </section>
  );
}
