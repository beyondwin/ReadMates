import { useQuery } from "@tanstack/react-query";
import { questionDraftApi } from "../api/question-drafts";
import { preparationKey } from "./preparation-drafts";

export function useQuestionDraftHint(
  userId: string | null | undefined, clubSlug: string | undefined,
  membershipId: string | null | undefined, sessionId: string | undefined, enabled: boolean,
): { kind: "questions"; needsAttention?: boolean } | undefined {
  const canRead = Boolean(enabled && userId && membershipId && sessionId);
  const result = useQuery({
    queryKey: [...preparationKey(userId ?? null, clubSlug, membershipId ?? null, sessionId), "question-meta"],
    queryFn: ({ signal }) => questionDraftApi(sessionId!, { clubSlug }).metadata(signal),
    enabled: canRead,
    gcTime: 0,
    staleTime: 0,
    retry: false,
  });
  if (!canRead) return;
  if (result.isError) return { kind: "questions", needsAttention: true };
  if (!result.data?.updatedAt) return;
  return { kind: "questions", needsAttention: result.data.baseSubmissionVersion !== result.data.submissionVersion };
}
