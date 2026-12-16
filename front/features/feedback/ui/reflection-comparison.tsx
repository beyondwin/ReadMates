import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ReaderIcon, ReaderPortrait } from "@readmates/design-system";
import {
  hasMatchingEvidence,
  type Analyze,
  type ReflectionEntry,
  type ReflectionInsight,
} from "../model/reflections";

type Props = {
  past: ReflectionEntry;
  recent: ReflectionEntry;
  analyze: Analyze;
  children: ReactNode;
};

type Step =
  | { view: "idle" | "review" | "pending" }
  | { view: "error"; message: string; follow: boolean }
  | { view: "result"; insight: ReflectionInsight; follow: boolean };

// Check the waiting panel before replacing it. A reader can move on by tapping
// another control or simply scrolling to an earlier quote without changing focus.
function stillWaiting(panel: HTMLElement | null) {
  if (!panel || document.querySelector("dialog[open]")) return false;
  const active = document.activeElement;
  if (active !== document.body && !panel.contains(active)) return false;
  const { top, bottom } = panel.getBoundingClientRect();
  return bottom >= 0 && top < window.innerHeight;
}

export function ReflectionComparison({ past, recent, analyze, children }: Props) {
  const [step, setStep] = useState<Step>({ view: "idle" });
  const current = useRef<AbortController | null>(null);
  const start = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);

  // A refetch can replace text under the same IDs without replacing the personal note.
  const [source, setSource] = useState({ past, recent });
  if (
    source.past.quote !== past.quote || source.recent.quote !== recent.quote ||
    source.past.sessionId !== past.sessionId || source.recent.sessionId !== recent.sessionId
  ) {
    setSource({ past, recent });
    setStep({ view: "idle" });
  }

  useLayoutEffect(() => {
    function discard() {
      current.current?.abort();
      current.current = null;
    }
    function reset() {
      discard();
      setStep({ view: "idle" });
    }
    window.addEventListener("pagehide", reset);
    return () => {
      discard();
      window.removeEventListener("pagehide", reset);
    };
  }, [source]);

  useLayoutEffect(() => {
    const region = panel.current;
    if (!region || document.querySelector("dialog[open]")) return;
    if ("follow" in step && !step.follow) return;
    region.focus({ preventScroll: true });
    // Leave room for the persistent navigation when the disclosure opens near the bottom.
    const bounds = region.getBoundingClientRect();
    if (bounds.top < 80 || bounds.bottom > window.innerHeight - 80) {
      region.scrollIntoView?.({ block: "start" });
    }
  }, [step]);

  function close() {
    current.current?.abort();
    current.current = null;
    setStep({ view: "idle" });
    requestAnimationFrame(() => start.current?.focus());
  }

  async function request() {
    if (current.current) return;
    const controller = new AbortController();
    current.current = controller;
    setStep({ view: "pending" });
    const answer = await analyze({ firstId: past.linkId, secondId: recent.linkId }, controller.signal);
    if (controller.signal.aborted) return;
    current.current = null;
    const follow = stillWaiting(panel.current);
    if (!answer) {
      if (follow) close();
      else setStep({ view: "idle" });
    } else if ("error" in answer) {
      setStep({ view: "error", follow, message: answer.error });
    } else if (!answer.insight || !hasMatchingEvidence(answer.insight, past, recent)) {
      setStep({ view: "error", follow, message: "두 발언에서 질문의 근거를 찾지 못했어요. 인용문을 확인해 주세요." });
    } else {
      setStep({ view: "result", follow, insight: answer.insight });
    }
  }

  if (step.view === "result") {
    const { title, observation, firstEvidence, secondEvidence } = step.insight;
    return (
      <section ref={panel} className="nr-comparison" aria-label="두 발언으로 만든 AI 질문" tabIndex={-1}>
        <div className="nr-reflection-finding">
          <h2>{title}</h2>
          <ReaderPortrait className="is-highlighted" index={14} />
        </div>
        <p>{observation}</p>
        <small>AI가 아래 두 구절을 읽고 만든 질문이에요.</small>
        <Excerpt entry={past} text={firstEvidence} />
        <Excerpt entry={recent} text={secondEvidence} />
        <div className="nr-comparison-actions">
          <button type="button" onClick={close}>AI 질문 닫기</button>
          <small>질문은 저장되지 않아요. 회차를 바꾸거나 화면을 나가면 사라져요.</small>
        </div>
      </section>
    );
  }

  return (
    <>
      {children}
      {step.view === "idle" ? (
        <button type="button" className="nr-comparison-start" ref={start} onClick={() => setStep({ view: "review" })}>
          AI로 두 발언 살펴보기 <ReaderIcon name="next" size={17} />
        </button>
      ) : (
        <section
          className="nr-comparison nr-comparison-review"
          ref={panel}
          tabIndex={-1}
          aria-label={step.view === "review" ? "AI에 보낼 두 발언" : step.view === "pending" ? "AI 질문 기다리는 중" : "AI 질문 요청 실패"}
        >
          {step.view === "review" && (
            <>
              <h3>AI에 보낼 두 발언</h3>
              <Excerpt entry={past} text={past.quote} />
              <Excerpt entry={recent} text={recent.quote} />
              <p>서버의 로컬 AI가 두 발언만 읽고 회고를 위한 질문 하나를 만들어요. 인용문 속 이름도 그대로 보내요.</p>
              <small>나만의 회고는 보내지 않아요. 질문은 저장하거나 다른 사람과 공유하지 않아요.</small>
            </>
          )}
          {step.view === "pending" && <p role="status">AI가 두 발언을 살펴보고 있어요. 기다리는 동안 회고를 쓸 수 있어요.</p>}
          {step.view === "error" && <p role="alert">{step.message}</p>}
          <div className="nr-comparison-actions">
            {step.view === "review" && (
              <button type="button" className="nr-write" onClick={request}>두 발언만 보내고 질문 받기</button>
            )}
            {step.view === "error" && (
              <button type="button" onClick={() => setStep({ view: "review" })}>다시 확인하기</button>
            )}
            <button type="button" onClick={close}>
              {step.view === "review" ? "취소" : step.view === "pending" ? "기다리기 중단" : "닫기"}
            </button>
          </div>
        </section>
      )}
    </>
  );
}

function Excerpt({ entry, text }: { entry: ReflectionEntry; text: string | null }) {
  return (
    <figure>
      <figcaption>{entry.sessionNumber}회 · {entry.bookTitle}</figcaption>
      <blockquote>{text}</blockquote>
    </figure>
  );
}
