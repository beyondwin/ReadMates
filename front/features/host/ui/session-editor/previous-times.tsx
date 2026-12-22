import { useEffect, useRef, useState } from "react";
import { questionDeadlineLabelFromSessionDate } from "../../model/host-session-editor-model";
import { nextMeetingDates, scheduleDateLabel, type LoadTimes, type TimeSource } from "../../model/previous-times";
import { ReaderIcon } from "@readmates/design-system";
import "./previous-times.css";

export function PreviousTimes({ load, apply, start, end, date }: {
  load: LoadTimes; apply: (source: TimeSource, nextDate?: string) => void; start: string; end: string; date?: string;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<TimeSource[]>([]);
  const [cursor, setCursor] = useState<string | null>();
  const [choice, setChoice] = useState<TimeSource>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [applied, setApplied] = useState<{ source: TimeSource; date?: string }>();

  async function more() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const result = await load(cursor ?? undefined);
      setItems((prev) => cursor ? [...prev, ...result.items] : result.items);
      setCursor(result.nextCursor);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return <div className="nr-previous-time">
    <button ref={trigger} type="button" aria-expanded={open} onClick={() => {
      if (!open && cursor === undefined) void more();
      setChoice(undefined);
      setOpen(!open);
    }}>지난 모임 일정 가져오기 <ReaderIcon name="next" size={18} /></button>
    {open && !choice && <div>
      {items.map((item) => <button type="button" key={item.sessionId} onClick={() => setChoice(item)}>
        <b>{item.sessionNumber}회 · {item.bookTitle}</b>
        <span>{item.date} · {item.startTime}–{item.endTime}</span>
      </button>)}
      {busy ? <p role="status">지난 모임을 찾는 중…</p> : failed ? (
        <><p role="alert">시간을 불러오지 못했어요. 직접 입력할 수도 있어요.</p>
          <button type="button" onClick={() => void more()}>다시 확인</button></>
      ) : cursor ? <button type="button" onClick={() => void more()}>이전 모임 더 보기</button>
        : !items.length && <p>아직 마친 모임이 없어요.</p>}
    </div>}
    {open && choice && <ScheduleChoice source={choice} date={date} start={start} end={end}
      cancel={() => { setChoice(undefined); trigger.current?.focus(); }}
      confirm={(nextDate) => {
        if (nextDate) apply(choice, nextDate);
        else apply(choice);
        setApplied({ source: choice, date: nextDate });
        setOpen(false);
        setChoice(undefined);
        trigger.current?.focus();
      }} />}
    {applied && !open && applied.source.startTime === start && applied.source.endTime === end &&
      (!applied.date || applied.date === date) && (
        <p role="status">{applied.source.sessionNumber}회와 같은 시간으로 정했어요. {applied.date
          ? "날짜와 질문 마감을 확인한 뒤 저장해 주세요."
          : "모임 날짜는 그대로예요."}</p>
    )}
  </div>;
}

function ScheduleChoice({ source, start, end, date, cancel, confirm }: {
  source: TimeSource; start: string; end: string; date?: string;
  cancel: () => void; confirm: (date?: string) => void;
}) {
  const first = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState("");
  const [expired, setExpired] = useState(false);
  const dates = nextMeetingDates(source.date);
  const invalid = Boolean(picked && !dates.includes(picked));
  useEffect(() => { first.current?.focus(); }, []);

  function apply() {
    if (picked && !nextMeetingDates(source.date).includes(picked)) {
      setExpired(true);
      setPicked("");
      first.current?.focus();
      return;
    }
    confirm(picked || undefined);
  }

  return <section className="nr-schedule-choice" aria-label="지난 모임 일정 확인">
    <h3>{source.sessionNumber}회 · {source.bookTitle}</h3>
    <p>{scheduleDateLabel(source.date)} · {source.startTime}–{source.endTime}</p>
    <fieldset>
      <legend>새 모임 날짜</legend>
      <label>
        <input ref={first} type="radio" name="previous-date" checked={!picked}
          onChange={() => { setPicked(""); setExpired(false); }} />
        {date ? scheduleDateLabel(date) + " 유지" : "날짜는 직접 입력"}
      </label>
      {dates.length > 0 && <span>같은 요일로 잡기</span>}
      {dates.map((option) => <label key={option}>
        <input type="radio" name="previous-date" value={option} checked={picked === option}
          onChange={() => { setPicked(option); setExpired(false); }} />
        {scheduleDateLabel(option)}
      </label>)}
    </fieldset>
    {(expired || invalid) && <p role="alert">날짜가 바뀌었어요. 새 일정을 다시 선택해 주세요.</p>}
    <div aria-live="polite" className="nr-schedule-preview">
      <p><span>모임 시간</span> {start && end && (start !== source.startTime || end !== source.endTime) &&
        <del>{start}–{end}</del>} <strong>{source.startTime}–{source.endTime}</strong></p>
      <p><span>질문 마감</span> {picked || date ? questionDeadlineLabelFromSessionDate(picked || date || "") : "날짜를 정하면 표시돼요"}</p>
    </div>
    <footer>
      <button type="button" onClick={cancel}>취소</button>
      <button className="nr-write" type="button" onClick={apply}>
        {picked ? "날짜와 시간 적용" : "시간만 적용"}
      </button>
    </footer>
  </section>;
}
