import { useQuery } from "@tanstack/react-query";
import { hasRecentFeedback } from "../api/member-home-api";

// Between meetings, show the shortcut only when the recent document list
// confirms this exact session. Do not fetch the document body for home.
export function useRecentFeedbackSession(
  clubSlug: string | undefined,
  membershipId: string | null | undefined,
  sessionId: string | undefined,
) {
  const enabled = Boolean(membershipId && sessionId);
  const query = useQuery({
    queryKey: ["home-feedback", clubSlug, membershipId, sessionId],
    queryFn: ({ signal }) => hasRecentFeedback(sessionId!, signal, { clubSlug }),
    enabled,
    gcTime: 0,
    retry: false,
  });
  return enabled && query.isSuccess && !query.isFetching && query.data ? sessionId : undefined;
}
