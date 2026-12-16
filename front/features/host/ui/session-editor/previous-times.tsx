import { useState } from "react";
import type { LoadTimes, TimeSource } from "../../model/previous-times";
import { ReaderIcon } from "@readmates/design-system";
import "./previous-times.css";

export function PreviousTimes({ load, apply, start, end }: {
  load: LoadTimes; apply: (source: TimeSource) => void; start: string; end: string;
}) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<TimeSource[]>([]);
  const [cursor, setCursor] = useState<string | null>();
  const [choice, setChoice] = useState<TimeSource>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [applied, setApplied] = useState<TimeSource>();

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
    <button type="button" aria-expanded={open} onClick={() => {
      if (!open && cursor === undefined) void more();
      setChoice(undefined);
      setOpen(!open);
    }}>지난 모임 시간 가져오기 <ReaderIcon name="next" size={18} /></button>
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
    {open && choice && <div>
      <p>{choice.sessionNumber}회 · {choice.bookTitle} ({choice.date})</p>
      <p>{start && end && <>지금 입력한 {start}–{end} 대신 </>}{choice.startTime}–{choice.endTime}을 적용할까요?</p>
      <div>
        <button type="button" onClick={() => setChoice(undefined)}>취소</button>
        <button className="nr-write" type="button" onClick={() => {
          apply(choice);
          setApplied(choice);
          setOpen(false);
          setChoice(undefined);
        }}>시간만 적용</button>
      </div>
    </div>}
    {applied && !open && applied.startTime === start && applied.endTime === end && (
      <p role="status">{applied.sessionNumber}회 시간을 가져왔어요. 새 날짜와 질문 마감을 확인해 주세요.</p>
    )}
  </div>;
}
