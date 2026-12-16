import { useEffect, useRef, useState } from "react";
import { useLoaderData, useParams } from "react-router";
import { isReadmatesApiError } from "@/shared/api/errors";
import { canWriteMemberActivity } from "@/shared/auth/member-app-access";
import type { MemberAppAccess } from "@/shared/auth/member-app-loader";
import { changePoll, readPoll } from "../api/book-polls";
import type { Poll, PollAction } from "../model/ballot";
import { BookPollPage, type PollLink } from "../ui/book-poll-page";

export function BookPollRoute({ LinkComponent }: { LinkComponent: PollLink }) {
  const { allowed, auth } = useLoaderData() as MemberAppAccess;
  const { clubSlug } = useParams();
  if (!allowed || !canWriteMemberActivity(auth)) {
    return (
      <main className="nr-notebook">
        <h1>다음 책 고르기</h1>
        <p>투표는 정식 멤버가 참여할 수 있어요.</p>
        <LinkComponent to="/app">홈으로</LinkComponent>
      </main>
    );
  }
  return (
    <LoadedPoll
      key={[auth.userId, auth.membershipId, auth.role, clubSlug].join("/")}
      host={auth.role === "HOST"}
      clubSlug={clubSlug}
      LinkComponent={LinkComponent}
    />
  );
}

const unavailable = "투표를 열 수 없어요. 멤버 자격과 연결 상태를 확인해 주세요.";

function LoadedPoll({
  host,
  clubSlug,
  LinkComponent,
}: {
  host: boolean;
  clubSlug?: string;
  LinkComponent: PollLink;
}) {
  const [poll, setPoll] = useState<Poll | null>();
  const [reload, setReload] = useState(0);
  const [warning, setWarning] = useState("");
  const [busy, setBusy] = useState(false);
  const writing = useRef(false);
  const serial = useRef(0);
  useEffect(() => {
    let stopped = false;
    let request: AbortController | undefined;
    const refresh = async () => {
      if (writing.current || document.hidden) return;
      request?.abort();
      request = new AbortController();
      const ticket = ++serial.current;
      try {
        const result = await readPoll(clubSlug, request.signal);
        if (!stopped && ticket === serial.current) {
          setPoll(result.poll);
          setWarning((previous) => (previous === unavailable ? "" : previous));
        }
      } catch (error) {
        if (!stopped && ticket === serial.current) {
          setWarning(unavailable);
          // Retain the editable suggestion on a temporary connection failure only.
          if (isReadmatesApiError(error) && error.status < 500) setPoll(undefined);
        }
      }
    };
    void refresh();
    const timer = window.setInterval(refresh, 15000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      stopped = true;
      request?.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [clubSlug, reload]);

  async function act(action: PollAction) {
    if (writing.current) return false;
    writing.current = true;
    serial.current++;
    setBusy(true);
    setWarning("");
    try {
      setPoll((await changePoll(action, clubSlug)).poll);
      return true;
    } catch (error) {
      const status = isReadmatesApiError(error) ? error.status : 0;
      if ([401, 403].includes(status)) setPoll(undefined);
      setWarning(
        status === 409
          ? "투표가 바뀌었어요. 최신 결과를 확인해 주세요."
          : status === 400
            ? action.type === "suggest" ? "책 제목과 저자를 다시 확인해 주세요." : "후보와 마감 시각을 다시 확인해 주세요."
            : "저장 결과를 확인하지 못했어요. 최신 결과를 다시 확인해 주세요.",
      );
      setReload((n) => n + 1);
      return false;
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  return (
    <BookPollPage
      key={poll?.id ?? "empty"}
      poll={poll}
      host={host}
      clubSlug={clubSlug}
      busy={busy}
      warning={warning}
      Link={LinkComponent}
      onChange={act}
      onRefresh={() => {
        setWarning("");
        setReload((n) => n + 1);
      }}
    />
  );
}
