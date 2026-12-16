import { useEffect, useRef, useState } from "react";
import { ReaderIcon } from "@readmates/design-system";
import type { ReflectionChange, ReflectionSheet, ReflectionNote, Pair } from "../model/reflections";

type Props = {
  mode: "choose" | "edit" | "delete";
  sheet: ReflectionSheet;
  note?: ReflectionNote;
  draft?: string;
  pair: Pair;
  close: () => void;
  onSelect: (pair: Pair) => void;
  onWrite: (change: ReflectionChange) => Promise<boolean>;
};

export function ReflectionDialog({ mode, sheet, pair, note, draft, close, onSelect, onWrite }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [initial] = useState(note);
  const [body, setBody] = useState(draft ?? initial?.body ?? "");
  const [choice, setChoice] = useState(pair);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const editing = mode === "edit";
  const choosing = mode === "choose";
  const match = sheet.notes.find(
    (saved) =>
      (saved.firstId === choice.firstId && saved.secondId === choice.secondId) ||
      (saved.firstId === choice.secondId && saved.secondId === choice.firstId),
  );
  const blocked = busy || (editing && !body.trim()) || (choosing && choice.firstId === choice.secondId);
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  function dismiss() {
    dialog.current?.close();
    close();
  }
  async function submit() {
    if (blocked) return;
    if (choosing) {
      onSelect(choice);
      dismiss();
      return;
    }
    const change = editing
      ? { ...pair, body: body.trim(), version: initial?.version ?? null }
      : initial
        ? { ...pair, version: initial.version }
        : null;
    if (!change) return;
    setBusy(true);
    setFailed(false);
    // Hold the version shown when editing began, even if another tab updates the query.
    const done = await onWrite(change);
    if (done) dismiss();
    else {
      setFailed(true);
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-labelledby="nr-reflection-dialog-title"
      className="nr-reflection-dialog"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) dismiss();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <header>
          <h2 id="nr-reflection-dialog-title">
            {choosing ? "회차 바꾸기" : editing ? "나만의 회고" : "회고를 삭제할까요?"}
          </h2>
          <button type="button" disabled={busy} aria-label="닫기" onClick={dismiss}>
            <ReaderIcon name="close" size={24} />
          </button>
        </header>
        {choosing ? (
          <>
            {(["firstId", "secondId"] as const).map((key) => (
              <label key={key}>
                {key === "firstId" ? "첫 번째 모임" : "두 번째 모임"}
                <select value={choice[key]} onChange={(e) => setChoice({ ...choice, [key]: e.target.value })}>
                  {sheet.entries.map((item) => (
                    <option key={item.linkId} value={item.linkId}>
                      {item.sessionNumber}회 · {item.bookTitle}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <p role="status">
              {choice.firstId === choice.secondId
                ? "서로 다른 두 모임을 골라 주세요."
                : match
                  ? "이 두 모임에 남긴 회고가 있어요."
                  : "먼저 열린 모임부터 보여 드려요."}
            </p>
            {sheet.notes.length > 0 && (
              <SavedPairs sheet={sheet} version={match?.version} onChange={setChoice} />
            )}
          </>
        ) : editing ? (
          <>
            <textarea
              value={body}
              maxLength={500}
              aria-label="나만의 회고"
              aria-describedby="nr-retention"
              disabled={busy}
              placeholder="다른 사람의 이야기를 듣고 무엇이 바뀌었나요?"
              onChange={(e) => setBody(e.target.value)}
            />
            <p className="nr-reflection-count">
              <span>나만 볼 수 있어요.</span>
              <span>{body.length} / 500</span>
            </p>
            <p id="nr-retention">
              두 발언 중 하나라도 연결을 지우거나 피드백이 교체되면 회고도 삭제돼요. 클럽을 탈퇴해도 삭제돼요.
            </p>
          </>
        ) : (
          <p>이 두 모임에 남긴 회고만 삭제돼요. 발언 연결과 피드백 원문은 남아요.</p>
        )}
        {failed && <p role="alert">처리하지 못했어요. 잠시 후 다시 시도해 주세요.</p>}
        <div>
          <button className="nr-write" type="submit" disabled={blocked}>
            {busy
              ? "처리 중…"
              : choosing
                ? match
                  ? "회고 이어 읽기"
                  : "두 모임 보기"
                : editing
                  ? "회고 저장"
                  : "회고 삭제"}
          </button>
          {!editing && (
            <button type="button" disabled={busy} onClick={dismiss}>
              취소
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}

function SavedPairs({
  sheet,
  version,
  onChange,
}: {
  sheet: ReflectionSheet;
  version?: string;
  onChange: (selection: Pair) => void;
}) {
  const positions = new Map(sheet.entries.map((row, index) => [row.linkId, index]));
  const options = sheet.notes.flatMap((note) => {
    const i = positions.get(note.firstId);
    const j = positions.get(note.secondId);
    if (i === undefined || j === undefined) return [];
    const past = sheet.entries[Math.max(i, j)];
    const recent = sheet.entries[Math.min(i, j)];
    return [
      {
        version: note.version,
        pair: { firstId: past.linkId, secondId: recent.linkId },
        label:
          past.sessionNumber +
          "회 · " +
          past.bookTitle +
          " / " +
          recent.sessionNumber +
          "회 · " +
          recent.bookTitle,
      },
    ];
  });
  return (
    <label>
      저장한 회고
      <select
        value={version ?? ""}
        onChange={(e) => {
          const option = options.find((option) => option.version === e.target.value);
          if (option) onChange(option.pair);
        }}
      >
        <option value="" disabled>
          다른 회고에서 두 모임 고르기
        </option>
        {options.map((option) => (
          <option key={option.version} value={option.version}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
