import { HostConfirmation } from "../host-confirmation";
import { useState } from "react";
import type { RecordMeeting } from "../../model/record-composition";
import type { SessionRecordDraftEntry } from "./session-record-draft-panel";

export function RecordEntries({ kind, entries, attendees, errorId, locked = false, onChange }: {
  kind: "highlights" | "oneLineReviews";
  entries: SessionRecordDraftEntry[];
  attendees: RecordMeeting["attendees"];
  errorId?: string;
  locked?: boolean;
  onChange: (entries: SessionRecordDraftEntry[]) => void;
}) {
  const [selected, setSelected] = useState("");
  const [removal, setRemoval] = useState<{ index: number; entry: SessionRecordDraftEntry } | null>(null);
  const removing = removal && entries[removal.index];
  const review = kind === "oneLineReviews";
  const label = review ? "한줄평" : "하이라이트";
  const choices = attendees.filter(person => person.participationStatus === "ACTIVE"
    && (!review || !entries.some(entry => entry.membershipId === person.membershipId)));
  const author = choices.find(person => person.membershipId === selected);
  const full = !review && entries.length >= 6;
  function add() {
    if (!author || full) return;
    onChange([...entries, { membershipId: author.membershipId, authorDisplayName: author.accountName, text: "" }]);
    setSelected("");
    requestAnimationFrame(() => document.getElementById(kind + "-" + entries.length)?.focus());
  }
  return <>
    {entries.map((entry, index) => {
      const name = label + " " + (index + 1) + " · " + entry.authorDisplayName;
      return <div key={entry.membershipId + "-" + index} className="nr-record-line">
        <div className="row-between">
          <label htmlFor={kind + "-" + index}>{entry.authorDisplayName}</label>
          <button type="button" className="btn btn-ghost btn-sm" aria-label={name + " 삭제"} disabled={locked}
            onClick={() => setRemoval({index, entry})}>삭제</button>
        </div>
        <textarea id={kind + "-" + index} className="input" rows={review ? 2 : 3} aria-label={name} readOnly={locked}
          aria-invalid={!!errorId || undefined} aria-describedby={errorId} value={entry.text}
          onChange={event => {
            const value = event.target.value;
            const text = review ? value.replace(/[\r\n]+/g, " ") : value;
            onChange(entries.map((item, i) => i === index ? { ...item, text } : item));
          }} />
      </div>;
    })}
    {!locked && removal && removing && removing.membershipId === removal.entry.membershipId && removing.text === removal.entry.text && (
      <HostConfirmation
        target={removing.authorDisplayName + " · " + label}
        title="초안에서 이 글을 뺄까요?"
        impact="초안은 자동 저장됩니다. 이미 반영한 기록은 새 버전을 반영할 때까지 유지됩니다."
        confirmLabel="초안에서 삭제"
        onCancel={() => setRemoval(null)}
        onConfirm={() => {
          onChange(entries.filter((_, i) => i !== removal.index));
          setRemoval(null);
        }}
      >
        <blockquote>{removing.text}</blockquote>
      </HostConfirmation>
    )}
    {choices.length && !full ? <div className="nr-record-add">
      <select className="input" aria-label={label + " 작성자"} value={author?.membershipId ?? ""} disabled={locked}
        onChange={event => setSelected(event.target.value)}>
        <option value="">작성자 선택</option>
        {choices.map(person => <option key={person.membershipId} value={person.membershipId}>
          {person.accountName}{person.accountName === person.displayName ? "" : " · " + person.displayName}
        </option>)}
      </select>
      <button type="button" className="btn btn-quiet btn-sm" disabled={locked || !author} onClick={add}>{label} 추가</button>
    </div> : <p className="small">{full ? "하이라이트는 여섯 개까지 남길 수 있습니다."
      : review && entries.length ? "한줄평은 한 사람당 하나씩 남길 수 있습니다." : "작성자로 선택할 수 있는 참여자가 없습니다."}</p>}
  </>;
}
