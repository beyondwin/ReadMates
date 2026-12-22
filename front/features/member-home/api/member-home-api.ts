import { z } from "zod";
import { readmatesFetch, type ReadmatesApiContext } from "@/shared/api/client";
import type {
  MemberHomeCurrentSessionResponse,
  MemberHomeNoteFeedItem,
  MemberHomeUpcomingSession,
} from "@/features/member-home/api/member-home-contracts";
import { pagingSearchParams, type PagedResponse, type PageRequest } from "@/shared/model/paging";

export function fetchMemberHomeCurrentSession(context?: ReadmatesApiContext) {
  return readmatesFetch<MemberHomeCurrentSessionResponse>("/api/sessions/current", undefined, context);
}

export async function fetchViewerRecentRecords(context: ReadmatesApiContext) {
  const path = "/api/archive/sessions" + pagingSearchParams({ limit: 2 });
  type RecentRecord = Pick<MemberHomeNoteFeedItem, "sessionId" | "bookTitle" | "sessionNumber" | "date"> & {
    feedbackDocument?: { available: boolean; readable: boolean };
  };
  const page = await readmatesFetch<PagedResponse<RecentRecord>>(path, undefined, context);
  return page.items.map(({ sessionId, bookTitle, sessionNumber, date, feedbackDocument }) => ({
    sessionId, bookTitle, sessionNumber, date,
    feedbackReadable: feedbackDocument === undefined ? undefined
      : feedbackDocument?.available === true && feedbackDocument.readable === true,
  }));
}

export function fetchMemberHomeNoteFeed(context?: ReadmatesApiContext, page?: PageRequest) {
  return readmatesFetch<PagedResponse<MemberHomeNoteFeedItem>>(`/api/notes/feed${pagingSearchParams(page)}`, undefined, context);
}

export function fetchMemberHomeUpcomingSessions(context?: ReadmatesApiContext) {
  return readmatesFetch<MemberHomeUpcomingSession[]>("/api/sessions/upcoming", undefined, context);
}

const sharedLines = z.array(z.object({
  authorName: z.string(),
  avatarKey: z.string(),
  mine: z.boolean(),
  text: z.string(),
}));

export async function fetchSharedLines(sessionId: string, signal: AbortSignal, context?: ReadmatesApiContext) {
  const path = "/api/sessions/current/one-line-reviews?sessionId=" + encodeURIComponent(sessionId);
  return sharedLines.parse(await readmatesFetch<unknown>(path, { signal, cache: "no-store" }, context));
}

export async function hasRecentFeedback(sessionId: string, signal: AbortSignal, context?: ReadmatesApiContext) {
  const path = "/api/feedback-documents/me" + pagingSearchParams({ limit: 12 });
  const page = await readmatesFetch<PagedResponse<{ sessionId: string }>>(path, { signal }, context);
  return page.items.some(item => item.sessionId === sessionId);
}
