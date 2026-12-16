import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { ReaderIcon, ReaderPortrait } from "@readmates/design-system";
import { appFeedbackHref, readmatesReturnState, type ReflectionRounds } from "../model/feedback-document-model";
import {
  reflectionPair,
  type Analyze,
  type ReflectionEntry,
  type ReflectionSheet,
  type ReflectionChange,
  type ChangeResult,
  type Pair,
} from "../model/reflections";
import { Link } from "./feedback-link";
import { ReflectionDialog } from "./reflection-dialog";
import { ReflectionComparison } from "./reflection-comparison";
import "./reflections.css";

type Props = {
  sheet: ReflectionSheet;
  rounds?: ReflectionRounds;
  onChoose: (rounds: ReflectionRounds) => void;
  analyze: Analyze;
  write: (change: ReflectionChange) => Promise<ChangeResult>;
  notice: string;
  clearNotice: () => void;
};

function returnToReflections(selected?: Selection) {
  return readmatesReturnState({
    href: "/app/me/reflections",
    label: "대화의 변화로 돌아가기",
    reflectionRounds: selected ? [selected.past.sessionNumber, selected.recent.sessionNumber] : undefined,
  });
}
type Selection = NonNullable<ReturnType<typeof reflectionPair>>;

export function ReflectionPage(props: Props) {
  const { sheet, rounds, notice } = props;
  // Never put personal link IDs, quotes or notes in the URL or navigation state.
  const matches = sheet.entries.filter((entry) => rounds?.includes(entry.sessionNumber));
  const chosen = matches.length === 2 ? { firstId: matches[1].linkId, secondId: matches[0].linkId } : undefined;
  const selected = reflectionPair(sheet, chosen);
  const message = notice || (rounds && !chosen && selected
    ? "고른 두 모임을 함께 볼 수 없어 발언이 연결된 최근 두 모임을 보여 드려요."
    : "");
  // This control is remounted with each new pair. Keep its focus target on the page.
  const picker = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef<Pair | null>(null);
  const pair = selected?.pair;
  useLayoutEffect(() => {
    const target = pendingFocus.current;
    if (target && target.firstId === pair?.firstId && target.secondId === pair.secondId) {
      pendingFocus.current = null;
      picker.current?.focus({ preventScroll: true });
    }
  }, [pair]);
  return (
    <main className="nr-reflection">
      <header>
        <small>나의 AI 피드백 · 두 모임의 대화</small>
        <h1>대화의 변화</h1>
      </header>
      {message && <p role="status">{message}</p>}
      {selected ? (
        <MeetingPair
          {...props}
          key={JSON.stringify(selected.pair)}
          selected={selected}
          picker={picker}
          onSelect={(choice) => {
            const next = reflectionPair(sheet, choice);
            if (!next) return;
            pendingFocus.current = next.pair;
            props.onChoose([next.past.sessionNumber, next.recent.sessionNumber]);
          }}
        />
      ) : (
        <>
          <Finding title="두 모임의 발언을 연결해 보세요." />
          <p>
            피드백에서 호스트가 제안한 발언을 확인해 주세요. 내가 한 말로 연결한 두 모임이 있으면 나만의
            회고를 쓸 수 있어요.
          </p>
          {sheet.entries[0] && <Evidence entry={sheet.entries[0]} />}
          <Link to="/app/archive?view=report">
            피드백 모아보기 <ReaderIcon name="next" />
          </Link>
        </>
      )}
      <footer>
        <Link
          to={selected ? appFeedbackHref(selected.recent.sessionId) : "/app/me"}
          state={selected ? returnToReflections(selected) : undefined}
        >
          <ReaderIcon name="previous" />
          {selected ? selected.recent.sessionNumber + "회 피드백" : "내 공간"}
        </Link>
      </footer>
    </main>
  );
}

function Finding({ title }: { title: string }) {
  return (
    <div className="nr-reflection-finding">
      <h2>{title}</h2>
      <ReaderPortrait className="is-highlighted" index={14} />
    </div>
  );
}

function MeetingPair({
  sheet,
  selected,
  picker,
  onSelect,
  analyze,
  write,
  clearNotice,
}: Props & { selected: Selection; picker: RefObject<HTMLButtonElement | null>; onSelect: (choice: Pair) => void }) {
  const { past, recent, note, pair } = selected;
  const [mode, setMode] = useState<"choose" | "edit" | "delete">();
  const [draft, setDraft] = useState<string>();
  const noteAction = useRef<HTMLButtonElement>(null);
  function close() {
    setMode(undefined);
    requestAnimationFrame(() => (mode === "choose" ? picker : noteAction).current?.focus());
  }
  const rows = [past, recent];
  const feedback = (
    <>
      <Finding title="두 모임에서 받은 피드백" />
      {rows.some((e) => e.observation) ? (
        rows.map(
          (entry) =>
            entry.observation && (
              <p key={entry.linkId} className="nr-reflection-observation">
                <b>{entry.sessionNumber}회</b> <span>{entry.observation}</span>
              </p>
            ),
        )
      ) : (
        <p>두 피드백에 별도로 적힌 관찰이 없어요.</p>
      )}
    </>
  );
  return (
    <>
      {sheet.analysisAvailable === true && past.quote?.trim() && recent.quote?.trim() ? (
        <ReflectionComparison past={past} recent={recent} analyze={analyze}>
          {feedback}
        </ReflectionComparison>
      ) : feedback}
      <div className="nr-reflection-options">
        <small>
          {sheet.notes.length > 0
            ? "저장한 회고 " + sheet.notes.length + "편"
            : "회차를 열어 원문과 비교해 보세요."}
        </small>
        {sheet.entries.length > 2 && (
          <button ref={picker} type="button" onClick={() => setMode("choose")}>
            회차 바꾸기
          </button>
        )}
      </div>
      {rows.map((entry) => (
        <Evidence key={entry.linkId} entry={entry} selected={selected} />
      ))}
      <section aria-labelledby="nr-note-title">
        <div className="nr-reflection-actions">
          <h2 id="nr-note-title">나만의 회고</h2>
          <button type="button" ref={noteAction} onClick={() => setMode("edit")}>
            {draft ? "작성 중인 글 다시 열기" : note ? "수정" : "회고 쓰기"}
          </button>
          {note && (
            <button type="button" onClick={() => setMode("delete")}>
              삭제
            </button>
          )}
        </div>
        <p>{note?.body ?? "두 모임 사이에 내가 다르게 생각하게 된 것은 뭘까요?"}</p>
      </section>
      {mode && (
        <ReflectionDialog
          mode={mode}
          sheet={sheet}
          pair={pair}
          note={note}
          draft={draft}
          close={close}
          onSelect={(choice) => {
            clearNotice();
            onSelect(choice);
          }}
          onWrite={async (change) => {
            const result = await write(change);
            if (result === "failed") return false;
            setDraft(result === "conflict" && "body" in change ? change.body : undefined);
            return true;
          }}
        />
      )}
    </>
  );
}

function Evidence({ entry, selected }: { entry: ReflectionEntry; selected?: Selection }) {
  const { quote, nextStep, date, sessionNumber, bookTitle, sessionId } = entry;
  return (
    <details className="nr-reflection-evidence">
      <summary>
        <span>
          {sessionNumber}회 · {bookTitle}
        </span>
        <ReaderIcon name="more" size={17} />
      </summary>
      <small>
        <time dateTime={date}>{date.replaceAll("-", ".")}</time> · 모임에서 한 말
      </small>
      {quote ? <blockquote>{quote}</blockquote> : <p>피드백에 직접 인용한 발언이 없어요.</p>}
      {nextStep && (
        <>
          <small>다음 모임을 위한 제안</small>
          <p>{nextStep}</p>
        </>
      )}
      <Link aria-label={sessionNumber + "회 피드백 원문"} to={appFeedbackHref(sessionId)} state={returnToReflections(selected)}>
        피드백 원문 <ReaderIcon name="next" size={17} />
      </Link>
    </details>
  );
}
