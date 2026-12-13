import { AvatarChip } from "@/shared/ui/avatar-chip";
import { ReaderIcon, ReaderPortrait } from "@readmates/design-system";
import { useRef, useState, type ReactNode } from "react";
import type { CurrentSessionReadView, CurrentSessionQuestion } from "@/shared/model/current-session-read-view";
import type { RsvpStatus } from "@/shared/model/current-session-contracts";
import { meetingDate } from "@/shared/ui/meeting-date";
import { PlainMemberHomeLink, type MemberHomeLinkComponent } from "./member-home-link";
import { readQuestionPage } from "@/shared/model/question-page";
import "./question-table.css";

type ResponseStatus = Exclude<RsvpStatus, "NO_RESPONSE">;
type Session = Pick<
  CurrentSessionReadView,
  "bookTitle" | "date" | "startTime" | "myOneLineReview" | "myQuestions" | "myRsvpStatus"
> & {
  locationLabel?: string | null;
  attendees?: CurrentSessionReadView["attendees"];
  board: { questions: CurrentSessionQuestion[] };
};
const labels = { NO_RESPONSE: "참석 의사", GOING: "참석", MAYBE: "아직 미정", DECLINED: "불참" };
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
        aria-label={confirmed === "NO_RESPONSE" ? "참석 응답" : undefined}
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

function Questions({ questions, attendees, Link }: {
  questions: CurrentSessionQuestion[];
  attendees: Session["attendees"];
  Link: MemberHomeLinkComponent;
}) {
  const [index, setIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const current = index % questions.length;
  const question = questions[current];
  const readers = new Map<string, number[]>();
  questions.forEach((item, i) => {
    const key = JSON.stringify([item.authorName, item.avatarKey]);
    const indices = readers.get(key) ?? [];
    indices.push(i);
    readers.set(key, indices);
  });
  function select(next: number) {
    setExpanded(false);
    setIndex((next + questions.length) % questions.length);
  }
  const roster = attendees?.filter((person) => person.participationStatus === "ACTIVE" && person.rsvpStatus === "GOING"
    && !questions.some((item) => item.authorName === person.displayName && item.avatarKey === person.avatarKey)) ?? [];
  const { text, page } = readQuestionPage(question.text);
  const comma = text.indexOf(",");
  const split = comma > 0 && comma < text.length * .7 ? comma + 1 : text.indexOf(" ", Math.floor(text.length * .32));
  const mark = text.length < 48 && split > 0 && split < text.length * .7;
  const long = text.length > 75;
  return (
    <div
      className="nr-talk"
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
        <button
          type="button"
          aria-label="이전 질문"
          disabled={questions.length === 1}
          onClick={() => select(current - 1)}
        >
          <i className="nr-icon nr-prev" />
        </button>
        <div aria-live="polite">
          <h1 className={long ? "nr-long" : ""}>
            {mark ? <><span>{text.slice(0, split)}</span><br />{text.slice(split)}</>
              : long && !expanded ? text.slice(0, 75) + "…" : text}
          </h1>
          {long && (
            <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
              {expanded ? "접기" : "펼쳐 읽기"}
            </button>
          )}
          <p>
            <Link to="/app/session/current?panel=board" aria-label="모두의 질문">
              {question.authorName}의 질문{page && " · " + page + "쪽"}{questions.length > 1 && <> · {current + 1} / {questions.length}</>}
              <ReaderIcon name="more" size={16} />
            </Link>
          </p>
        </div>
        <button
          type="button"
          aria-label="다음 질문"
          disabled={questions.length === 1}
          onClick={() => select(current + 1)}
        >
          <i className="nr-icon nr-next" />
        </button>
      </div>
      <div className="nr-faces">
        {Array.from(readers, ([key, indices]) => {
          const position = indices.indexOf(current);
          return (
            <button
              key={key}
              type="button"
              aria-pressed={position >= 0}
              onClick={() => select(indices[(position + 1) % indices.length])}
            >
              <AvatarChip avatarKey={questions[indices[0]].avatarKey} name={questions[indices[0]].authorName} label="" />
              {questions[indices[0]].authorName}
            </button>
          );
        })}
        {roster.map((person) => (
          <span className="nr-attending-reader" key={person.renderKey}>
            <AvatarChip avatarKey={person.avatarKey} name={person.displayName} label="" />
            {person.displayName}<span className="rm-sr-only"> · 참석 예정</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function meetingHour(time: string) {
  const hour = Number(time.slice(0, 2));
  const minute = Number(time.slice(3, 5));
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) return time;
  const period = hour < 12 ? "오전" : hour < 18 ? "오후" : "저녁";
  return period + " " + (hour % 12 || 12) + "시" + (minute ? " " + minute + "분" : "");
}

export function QuestionTable({
  session,
  Link = PlainMemberHomeLink,
  linesPanel,
  startOnLines,
  participating = true,
  onRespond,
}: {
  session: Session;
  linesPanel?: ReactNode;
  startOnLines?: boolean;
  participating?: boolean;
  Link?: MemberHomeLinkComponent;
  onRespond: (status: ResponseStatus) => Promise<void>;
}) {
  const [selectedLines, setLines] = useState(Boolean(startOnLines));
  const lines = selectedLines && Boolean(linesPanel);
  const target = "/app/session/current";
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
      {lines ? linesPanel : session.board.questions.length ? (
        <Questions questions={session.board.questions} attendees={session.attendees} Link={Link} />
      ) : (
        <div className="nr-table-empty">
          <ReaderPortrait index={0} />
          <h1>어디서 읽기를 멈췄나요?</h1>
          <p>{participating ? "이 책의 첫 질문을 남겨 주세요." : "아직 함께 남긴 질문이 없어요."}</p>
        </div>
      )}
      {!lines && <div className="nr-table-end">
        <strong>
          {meetingDate(session.date)} {meetingHour(session.startTime)}
          {session.locationLabel && <small className="nr-table-place">{session.locationLabel}</small>}
        </strong>
        {participating ? (
          <ResponsePicker initial={session.myRsvpStatus ?? "NO_RESPONSE"} onRespond={onRespond} />
        ) : (
          <span className="small nr-table-notice">이번 모임에 참여한 독자만 질문을 쓸 수 있어요.</span>
        )}
        {!session.board.questions.length && <Link to={target + "?panel=board"}>모두의 질문</Link>}
        {participating && (
          <>
            <Link className="nr-my-prep" to={target + "?panel=write"}>
              <ReaderIcon name={session.myQuestions.length >= 2 ? "tick" : "bookmark"} size={16} />
              {session.myQuestions.length >= 2 ? "질문 준비 완료 · " + session.myQuestions.length + "개"
                : "내 질문 " + session.myQuestions.length + " / 2개"}
              <ReaderIcon name="more" size={16} />
            </Link>
            <Link className="nr-write" to={target + "?panel=write"}>
              <i className="nr-icon" aria-hidden="true" />
              질문 쓰기
            </Link>
          </>
        )}
      </div>}
    </section>
  );
}
