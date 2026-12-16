import { useRef, useState, type ComponentType, type ReactNode } from "react";
import { ReaderIcon } from "@readmates/design-system";
import { readerPortrait, bookClubAvatarSrc } from "@/shared/ui/book-club-avatar";
import { commandFor, counts, type Question, type Round, type RoundAction, type RoundCommand } from "../model/round";
import "./round.css";

export type RoundLink = ComponentType<{ to: string; className?: string; children: ReactNode }>;

function Portrait({ avatarKey }: { avatarKey: string }) {
  const { cell } = readerPortrait(avatarKey);
  return <span aria-hidden="true" className="nr-round-portrait" style={{
    backgroundImage: "url(" + bookClubAvatarSrc(avatarKey) + ")",
    backgroundPosition: (cell % 3) * 50 + "% " + (cell % 6 < 3 ? "0%" : "100%"),
  }} />;
}

const labels = { DISCUSSED: "나눈 질문", DEFERRED: "다음으로", PENDING: "대기" };

export function RoundPage({ round, host, pending, send, refresh, Link }: {
  round: Round;
  host: boolean;
  pending: boolean;
  send: (command: RoundCommand) => Promise<Round>;
  refresh: () => void;
  Link: RoundLink;
}) {
  const stage = useRef<HTMLHeadingElement>(null);
  const [ending, setEnding] = useState<number>();
  const { current, phase, questions = [], version } = round;
  const selected = questions.find((item) => item.questionId === current?.questionId);
  const { discussed, deferred, pending: waiting } = counts(questions);
  const base = "/app/host/sessions/" + encodeURIComponent(round.sessionId);
  const live = phase === "LIVE";
  const ready = phase === "READY";
  const summary = "이야기한 질문 " + discussed + "개 · 보류 " + deferred + "개 · 대기 " + waiting + "개";
  const back = host
    ? <Link to="/app/host">모임 운영 <ReaderIcon name="next" size={18} /></Link>
    : <Link to="/app/session/current">이번 모임으로 <ReaderIcon name="next" size={18} /></Link>;

  function act(action: RoundAction, target?: Question) {
    if (pending) return;
    setEnding(undefined);
    void send(commandFor(action, round, target)).then(() => {
      requestAnimationFrame(() => {
        stage.current?.focus({ preventScroll: true });
        stage.current?.scrollIntoView?.({ block: "center" });
      });
    }, () => { /* Route displays the recovery action. */ });
  }

  return <main className="nr-round">
    <div className="nr-round-bar">
      <h1>{host ? "모임 진행" : "지금 나누는 질문"}</h1>
      {host && live ? <b>{discussed + deferred} / {questions.length} 확인</b> : back}
    </div>
    {live && current ? (
      <section className="nr-round-stage" aria-live={host ? "off" : "polite"} aria-atomic="true">
        <Portrait avatarKey={current.avatarKey} />
        <small>{current.authorName}의 질문</small>
        <h2 ref={stage} tabIndex={-1} className={current.text.length > 50 ? "is-long" : undefined}>{current.text}</h2>
        {host && selected ? (
          <div className="nr-round-controls">
            {selected.status === "PENDING" ? <>
              <button disabled={pending} onClick={() => act("DEFER", current)}>다음에 이어가기</button>
              <button disabled={pending} className="nr-write" onClick={() => act("DISCUSS", current)}>
                <ReaderIcon name="tick" size={17} /> 이야기했어요
              </button>
            </> : (
              <button disabled={pending} className="nr-round-reset" onClick={() => act("RESET", current)}>
                {labels[selected.status]} · 표시 취소
              </button>
            )}
          </div>
        ) : !host && current.draftThought ? (
          <details key={current.questionId + ":" + current.questionVersion}>
            <summary>글쓴이의 생각</summary>
            <p>{current.draftThought}</p>
          </details>
        ) : null}
      </section>
    ) : (
      <section className="nr-round-stage">
        <h2 ref={stage} tabIndex={-1}>
          {phase === "ENDED" ? "질문 나누기를 마쳤어요." : ready && !host ? "아직 모임 진행 전이에요."
            : questions.length ? "질문 " + questions.length + "개가 모였어요." : "아직 모인 질문이 없어요."}
        </h2>
        {host && phase === "ENDED" && <p>{summary}</p>}
        {host && ready && questions.length > 0 && <p>진행을 시작하면 이번 모임 참여자에게 지금 나누는 질문이 보여요.</p>}
        {host && !live && questions.length > 0 ? (
          <button className="nr-write" disabled={pending} onClick={() => act(ready ? "START" : "RESUME")}>
            {ready ? "진행 시작" : "다시 이어가기"} <ReaderIcon name="next" size={18} />
          </button>
        ) : phase !== "ENDED" && <button onClick={refresh}>다시 확인</button>}
      </section>
    )}
    {host && live && <>
      <div className="nr-round-bar">
        <h2>질문 순서</h2>
        {back}
      </div>
      {questions.map((item) => (
        <button className="nr-round-row" key={item.questionId} aria-current={current?.questionId === item.questionId || undefined}
          disabled={pending} onClick={() => act("SELECT", item)}>
          <Portrait avatarKey={item.avatarKey} />
          <b><span className="rm-sr-only">{item.authorName}의 질문 </span>{item.text}</b>
          <span>{labels[item.status]}</span>
        </button>
      ))}
      <section className="nr-round-end">
        <p>{summary}</p>
        {ending === version ? (
          <>
            <p>남은 질문을 두고 진행을 마칠까요? 출석과 모임 마감, 기록 공개는 그대로예요.</p>
            <div className="nr-round-controls">
              <button onClick={() => setEnding(undefined)}>계속 진행</button>
              <button disabled={pending} className="nr-write" onClick={() => act("END")}>진행 종료 확인</button>
            </div>
          </>
        ) : <button disabled={pending} onClick={() => setEnding(version)}>진행 마치기</button>}
      </section>
    </>}
    {host && phase === "ENDED" && (
      <nav aria-label="진행을 마친 뒤">
        <Link to={base + "/edit?section=records&source=ai"}>기록과 AI 피드백 <ReaderIcon name="next" size={19} /></Link>
        <Link to={base + "/closing"}>마감과 공개 <ReaderIcon name="next" size={19} /></Link>
      </nav>
    )}
    {!host && live && <Link className="nr-round-more" to="/app/session/current?panel=board">
      다른 질문 읽기 <ReaderIcon name="next" size={18} />
    </Link>}
  </main>;
}
