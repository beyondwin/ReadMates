import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { isReadmatesApiError } from "@/shared/api/errors";
import { sharedLinesQuery } from "../queries/shared-lines";
import { SharedLines } from "../ui/shared-lines";
import type { MemberHomeLinkComponent } from "../ui/member-home-link";

export function SharedLinesPanel({ sessionId, membershipId, clubSlug, renderEditor, ...props }: {
  sessionId: string;
  membershipId: string;
  clubSlug?: string;
  sessionNumber: number;
  renderEditor: (mine: string | undefined, refresh: () => void) => ReactNode;
  Link: MemberHomeLinkComponent;
}) {
  const result = useQuery(sharedLinesQuery(sessionId, membershipId, clubSlug));
  const denied = isReadmatesApiError(result.error) && [403, 404].includes(result.error.status);
  return <SharedLines {...props}
    editor={renderEditor(result.data?.find(line => line.mine)?.text, () => void result.refetch())}
    state={result.isPaused ? "error" : result.isFetching && result.data ? "refreshing"
      : result.isFetching || result.isPending ? "pending"
      : result.isError ? denied ? "denied" : "error" : "ready"}
    reviews={result.data ?? []} retry={() => void result.refetch()} />;
}
