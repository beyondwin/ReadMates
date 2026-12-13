import { queryOptions } from "@tanstack/react-query";
import { fetchSharedLines } from "../api/member-home-api";

export function sharedLinesQuery(sessionId: string, membershipId: string, clubSlug?: string) {
  return queryOptions({
    queryKey: ["shared-lines", clubSlug, membershipId, sessionId],
    queryFn: ({ signal }) => fetchSharedLines(sessionId, signal, { clubSlug }),
    gcTime: 0,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    retry: false,
  });
}
