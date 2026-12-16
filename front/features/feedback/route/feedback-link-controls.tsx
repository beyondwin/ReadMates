import { useEffect, useMemo, useRef, useState } from "react";
import { feedbackLinks } from "../api/feedback-links";
import type { HostChoices, SpeakerLink, LinkDecision } from "../model/speaker-link";
import type { FeedbackDocumentView } from "../model/feedback-document-model";
import { SpeakerProposal, PersonalSpeaker } from "../ui/speaker-links";
import { isReadmatesApiError } from "@/shared/api/errors";

type Props = {
  host: boolean;
  clubSlug?: string;
  document: FeedbackDocumentView;
  showSpeaker: (number: number) => void;
  onReload: () => void;
};
export function FeedbackLinkControls({ host, clubSlug, document: doc, showSpeaker, onReload }: Props) {
  const version = doc.documentVersion ?? "";
  const api = useMemo(() => feedbackLinks(doc.sessionId, version, clubSlug), [doc.sessionId, version, clubSlug]);
  const [link, setLink] = useState<SpeakerLink | null>(null);
  const [open, setOpen] = useState(false);
  const [choices, setChoices] = useState<HostChoices>();
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const [changed, setChanged] = useState(false);
  const writing = useRef(false);
  const request = useRef<AbortController | null>(null);
  const match = doc.participants.find((p) => p.blockKey && p.blockKey === link?.blockKey);
  function outOfDate() {
    setChoices(undefined);
    setLink(null);
    setChanged(true);
    setFailure("문서가 바뀌었어요. 최신 문서에서 다시 확인해 주세요.");
  }
  useEffect(() => {
    const read = async () => {
      if (writing.current || window.document.hidden) return;
      request.current?.abort();
      const controller = new AbortController();
      request.current = controller;
      try {
        const personal = await api.read(controller.signal);
        if (controller.signal.aborted) return;
        if (personal.documentVersion !== version) return outOfDate();
        setLink(personal.link);
        setFailure("");
      } catch (error) {
        if (controller.signal.aborted) return;
        setLink(null);
        if (!isReadmatesApiError(error) || ![403, 404].includes(error.status)) {
          setFailure("내 발언 연결을 확인하지 못했어요.");
        }
      }
      if (!open || !host || controller.signal.aborted) return;
      try {
        const options = await api.choices(controller.signal);
        if (controller.signal.aborted) return;
        if (options.documentVersion !== version) return outOfDate();
        setChoices(options);
      } catch {
        if (controller.signal.aborted) return;
        setChoices(undefined);
        setFailure("제안할 수 있는 참석자를 확인하지 못했어요.");
      }
    };
    void read();
    window.document.addEventListener("visibilitychange", read);
    return () => {
      request.current?.abort();
      window.document.removeEventListener("visibilitychange", read);
    };
  }, [api, version, host, open, reload]);

  async function write(task: () => Promise<void>) {
    if (writing.current) return;
    request.current?.abort();
    writing.current = true;
    setBusy(true);
    setMessage("");
    setFailure("");
    try {
      await task();
    } catch (error) {
      const status = isReadmatesApiError(error) ? error.status : 0;
      setChoices(undefined);
      setLink(null);
      if (status === 409) setFailure("제안이나 문서가 변경됐어요. 최신 상태를 확인해 주세요.");
      else if (status === 403 || status === 401) {
        setOpen(false);
        onReload();
      } else setFailure("변경 결과를 확인하지 못했어요. 연결 상태를 다시 확인해 주세요.");
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }
  const decide = (decision: LinkDecision) =>
    write(async () => {
      if (!link) return;
      const next = await api.decide(link, decision);
      if (next.documentVersion !== version) return outOfDate();
      setLink(next.link);
      setMessage(
        decision === "ACCEPT"
          ? "내 발언으로 연결했어요."
          : decision === "REMOVE"
            ? "연결을 지웠어요. 원문은 그대로 남아요."
            : "제안을 거절했어요.",
      );
      if (open) setReload((n) => n + 1);
    });
  const propose = (block: string, member: string) =>
    write(async () => {
      const result = await api.propose(block, member, crypto.randomUUID());
      if (result.documentVersion !== version) return outOfDate();
      setChoices(result);
      setMessage("연결을 제안했어요. 본인이 확인한 뒤에만 연결돼요.");
      setReload((n) => n + 1);
    });
  if (!host && !match && !message && !failure) return null;
  return (
    <div className="speaker-links" aria-busy={busy}>
      {match && link && (
        <PersonalSpeaker
          key={link.proposalId + link.version}
          person={match}
          link={link}
          busy={busy}
          onDecide={decide}
          onShow={() => showSpeaker(match.number)}
        />
      )}
      {host && !changed && (
        <SpeakerProposal
          busy={busy}
          open={open}
          participants={doc.participants}
          choices={choices}
          onOpen={() => {
            setChoices(undefined);
            setOpen(!open);
          }}
          onShow={showSpeaker}
          onPropose={propose}
        />
      )}
      {message && <p role="status">{message}</p>}
      {failure && (
        <div role="alert">
          <p>{failure}</p>
          <button type="button" disabled={busy} onClick={changed ? onReload : () => setReload((n) => n + 1)}>
            {changed ? "문서 다시 열기" : "연결 다시 확인"}
          </button>
        </div>
      )}
    </div>
  );
}
