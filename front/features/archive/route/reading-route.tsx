import { useQueryClient } from "@tanstack/react-query";
import type { RecordPosition } from "../model/reading-search";
import { useState, useEffect, useMemo } from "react";
import { useLoaderData, useParams, useSearchParams } from "react-router";
import type { MemberAppAccess } from "@/shared/auth/member-app-loader";
import { canWriteMemberActivity } from "@/shared/auth/member-app-access";
import type { ReadingBook, Passage } from "../api/personal-reading-contracts";
import { usePersonalReading } from "../queries/personal-reading";
import { readingFile } from "../model/reading-year";
import { ReadingDesk } from "../ui/reading-desk";

export function ReadingRoute({
  prepare,
}: {
  prepare: (sessionId: string, passage: Passage) => Promise<string | undefined>;
}) {
  const { auth } = useLoaderData() as MemberAppAccess;
  const { clubSlug } = useParams();
  const [params, setParams] = useSearchParams();

  const client = useQueryClient();
  const positionKey = useMemo(
    () => ["reading-return", clubSlug, auth.userId, auth.membershipId],
    [clubSlug, auth.userId, auth.membershipId],
  );
  const active = canWriteMemberActivity(auth);
  const { books, change } = usePersonalReading(clubSlug, active ? auth.membershipId : null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const view = params.get("view");
  useEffect(() => {
    // Only the next return to this reader and club may restore the in-memory search.
    if (!active || (view === "books" && (books.data || books.isError))) {
      client.removeQueries({ queryKey: positionKey, exact: true });
    }
  }, [active, books.data, books.isError, client, positionKey, view]);
  if (!active)
    return (
      <main className="nr-desk">
        <h1>내 독서 기록</h1>
        <p>활동 중인 멤버만 개인 기록을 열 수 있어요.</p>
      </main>
    );
  if (books.isError)
    return (
      <main className="nr-desk">
        <p role="alert">독서 기록을 불러오지 못했어요.</p>
        <button className="btn" onClick={() => void books.refetch()}>
          다시 시도
        </button>
      </main>
    );
  if (!books.data)
    return (
      <main className="nr-desk" role="status">
        내 기록을 펼치고 있어요.
      </main>
    );

  async function transfer(book: ReadingBook, passage: Passage) {
    setBusy(true);
    setMessage("");
    try {
      setMessage((await prepare(book.sessionId, passage)) ?? "");
    } catch {
      setMessage("이번 모임을 확인하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    setBusy(true);
    setMessage("");
    try {
      const result = await books.refetch({ throwOnError: true });
      if (!result.data) return;
      const url = URL.createObjectURL(
        new Blob([readingFile(result.data)], { type: "application/json;charset=utf-8" }),
      );
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "ReadMates-" + (clubSlug ?? "reading") + ".json";
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
      setMessage("내 글과 밑줄이 담긴 파일을 안전한 곳에 보관해 주세요.");
    } catch {
      setMessage("기록을 내려받지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <ReadingDesk
      key={JSON.stringify(positionKey)}
      position={client.getQueryData<RecordPosition>(positionKey)}
      onRemember={(position) => client.setQueryData(positionKey, position)}
      books={books.data}
      view={view}
      selected={params.get("book")}
      year={params.get("year")}
      onSelect={(values) => {
        setMessage("");
        setParams(values);
      }}
      onChange={change.mutateAsync}
      busy={busy || change.isPending}
      onTransfer={transfer}
      onDownload={download}
      message={message}
    />
  );
}
