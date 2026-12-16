import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { MeetingChangedError, useSaveCurrentSessionOneLineReviewMutation } from "../queries/current-session-queries";
import { preparationKey } from "../queries/preparation-drafts";
import { LineDialog } from "../ui/line-dialog";

export function QuickLineEditor({ userId, membershipId, clubSlug, sessionId, bookTitle, initial, continueLink, onSaved }: {
  userId: string;
  membershipId: string;
  clubSlug?: string;
  sessionId: string;
  bookTitle: string;
  initial?: string;
  continueLink: ReactNode;
  onSaved: () => void;
}) {
  const client = useQueryClient();
  const key = [...preparationKey(userId, clubSlug, membershipId, sessionId), "oneLineReview"];
  const save = useSaveCurrentSessionOneLineReviewMutation({ clubSlug }, sessionId);
  const [text, setText] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  useEffect(() => {
    if (!restoreFocus.current || text !== null || save.isPending) return;
    restoreFocus.current = false;
    if (document.activeElement === document.body) trigger.current?.focus({ preventScroll: true });
  }, [text, save.isPending]);

  function close() {
    restoreFocus.current = true;
    setText(null);
  }
  async function submit() {
    if (text === null || save.isPending) return;
    const draft = client.getQueryData<string[]>(key);
    try {
      await save.mutateAsync(text);
    } catch {
      // The mutation exposes the error and the scoped draft stays available for retry.
      return;
    }
    if (client.getQueryData(key) === draft) client.removeQueries({ queryKey: key, exact: true });
    close();
    onSaved();
  }

  const draft = client.getQueryData<string[]>(key)?.[0];
  return <div className="nr-line-launch">
    <button ref={trigger} className="nr-write" aria-haspopup="dialog" type="button" onClick={() => {
      save.reset();
      setText(client.getQueryData<string[]>(key)?.[0] ?? initial ?? "");
    }} disabled={save.isPending}>
      <i className="nr-icon" aria-hidden="true" />
      {initial ? "한줄평 수정" : "한줄평 쓰기"}
    </button>
    {text === null && draft !== undefined && draft !== initial && !save.isPending && continueLink}
    {text !== null && <LineDialog
      bookTitle={bookTitle} text={text} onClose={close}
      status={save.isPending ? "saving" : save.isError ? "error" : "idle"}
      changed={save.error instanceof MeetingChangedError}
      onChange={value => {
        save.reset();
        setText(value);
        client.setQueryData(key, [value]);
      }}
      onSave={() => void submit()}
    />}
  </div>;
}
