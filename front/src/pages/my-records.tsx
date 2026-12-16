import { useQuestionDraftHint } from "@/features/current-session/queries/question-draft-queries";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLoaderData, useParams } from "react-router";
import type { MyRecordsData } from "@/features/archive/route/my-records-data";
import { useReadingBooks } from "@/features/archive/queries/personal-reading";
import { PreviousLines } from "@/features/archive/ui/my-records-page";
import { MyRecordsRoute } from "@/features/archive/route/my-records-route";
import { MyCurrentWriting } from "@/features/archive/ui/my-current-writing";
import { MAX_QUESTION_INPUT_COUNT } from "@/features/current-session/model/current-session-form-model";
import { currentSessionQuery } from "@/features/current-session/queries/current-session-queries";
import { preparationKey } from "@/features/current-session/queries/preparation-drafts";
import { memberCurrentSessionReadPage } from "@/shared/model/current-session-read-view";
import { MEMBER_READ_SURFACE_CAPABILITIES } from "@/shared/model/read-surface-capabilities";

function CurrentWriting({ reader }: { reader: NonNullable<MyRecordsData["reader"]> }) {
  const client = useQueryClient();
  const { clubSlug } = useParams();
  const books = useReadingBooks(clubSlug, reader.membershipId);
  const lines = books.isFetchedAfterMount && !books.isError
    ? books.data?.flatMap(({ open, participating, line, sessionId, title }) =>
        !open && participating && line?.trim() ? [{ sessionId, title, text: line }] : [],
      )
    : undefined;
  const current = useQuery({ ...currentSessionQuery({ clubSlug }), staleTime: 0 });
  const session = current.isFetchedAfterMount && !current.isError && current.data
    ? memberCurrentSessionReadPage(
        current.data, MEMBER_READ_SURFACE_CAPABILITIES, reader.membershipId,
      ).currentSession
    : undefined;
  const hint = useQuestionDraftHint(reader.userId, clubSlug, reader.membershipId, session?.sessionId,
    Boolean(session?.capabilities.canWrite && session.questionSubmissionVersion !== undefined));
  const draft = session?.capabilities.canWrite && session.questionSubmissionVersion === undefined
    ? client.getQueryData<string[]>([
        ...preparationKey(reader.userId, clubSlug, reader.membershipId, session.sessionId), "question",
      ])
    : undefined;
  const changed = draft?.findIndex((text, index) =>
    text !== (session?.myQuestions.find((q) => q.priority === index + 1)?.text ?? ""),
  );
  return (
    <>
      <MyCurrentWriting
        session={session}
        questionLimit={MAX_QUESTION_INPUT_COUNT}
        draftSlot={hint && !hint.needsAttention ? 1 : changed !== undefined && changed >= 0 ? changed + 1 : undefined}
        retry={current.isError ? () => void current.refetch() : undefined}
      />
      <PreviousLines
        key={reader.membershipId}
        lines={lines}
        retry={books.isError ? () => void books.refetch() : undefined}
      />
    </>
  );
}

export default function MyRecordsRoutePage() {
  const { reader } = useLoaderData() as MyRecordsData;
  return <MyRecordsRoute currentWriting={reader && <CurrentWriting reader={reader} />} />;
}
