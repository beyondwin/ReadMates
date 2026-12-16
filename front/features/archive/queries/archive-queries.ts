import { isReadmatesApiError } from "@/shared/api/errors";
import type { QueryClient } from "@tanstack/react-query";
import { queryOptions } from "@tanstack/react-query";
import {
  fetchArchiveSessions,
  fetchMemberArchiveSession,
  fetchMyArchiveQuestions,
  fetchMyArchiveReviews,
  fetchMyFeedbackDocuments,
  fetchNotesFeed,
} from "@/features/archive/api/archive-api";
import type {
  ArchiveSessionPage,
  FeedbackDocumentListPage,
  MemberArchiveSessionDetailResponse,
  MyArchiveQuestionPage,
  MyArchiveReviewPage,
  NoteFeedItem,
} from "@/features/archive/api/archive-contracts";
import type { ReadmatesApiContext, ReadmatesRequestPolicy } from "@/shared/api/client";
import type { PageRequest } from "@/shared/model/paging";
import {
  combineCursorPages,
  normalizePageRequest,
  pageFromNormalizedPageRequest,
} from "@/shared/query/cursor-pagination";

export const ARCHIVE_FIRST_PAGE_LIMIT = 30;
export const ARCHIVE_NEXT_PAGE_LIMIT = 30;

export type ArchiveListQueryData = {
  sessions: ArchiveSessionPage;
  questions: MyArchiveQuestionPage;
  reviews: MyArchiveReviewPage;
  reports: FeedbackDocumentListPage & { unavailable?: "forbidden" | "temporary" };
};

function scopeKey(context?: ReadmatesApiContext): string | null {
  return context?.clubSlug ?? null;
}

function emptyPage<T>() {
  return { items: [] as T[], nextCursor: null };
}

export function emptyArchiveListQueryData(): ArchiveListQueryData {
  return {
    sessions: emptyPage(),
    questions: emptyPage(),
    reviews: emptyPage(),
    reports: emptyPage(),
  };
}

export const archiveKeys = {
  all: ["archive"] as const,
  scope: (context?: ReadmatesApiContext) => [...archiveKeys.all, "scope", scopeKey(context)] as const,
  listRoot: (context?: ReadmatesApiContext) => [...archiveKeys.scope(context), "list"] as const,
  list: (context?: ReadmatesApiContext, page?: PageRequest) =>
    [...archiveKeys.listRoot(context), normalizePageRequest(page)] as const,
  detail: (sessionId: string, context?: ReadmatesApiContext) =>
    [...archiveKeys.scope(context), "detail", sessionId] as const,
} as const;

export function enrichSessionDetailHighlightAuthors(
  session: MemberArchiveSessionDetailResponse,
  notesFeed: NoteFeedItem[],
): MemberArchiveSessionDetailResponse {
  const highlightAuthorsByText = new Map(
    notesFeed
      .filter((item) => item.kind === "HIGHLIGHT" && item.authorName)
      .map((item) => [item.text, item]),
  );

  return {
    ...session,
    publicHighlights: session.publicHighlights.map((highlight) => {
      if (highlight.authorName) {
        return highlight;
      }

      const note = highlightAuthorsByText.get(highlight.text);

      if (!note) {
        return highlight;
      }

      return {
        ...highlight,
        authorName: note.authorName,
        authorShortName: note.authorShortName,
      };
    }),
  };
}

async function loadReports(
  context: ReadmatesApiContext | undefined,
  page: PageRequest,
  policy?: ReadmatesRequestPolicy,
): Promise<ArchiveListQueryData["reports"]> {
  try {
    return await fetchMyFeedbackDocuments(context, page, policy);
  } catch (error) {
    if (isReadmatesApiError(error) && error.status === 403) {
      return { items: [], nextCursor: null, unavailable: "forbidden" };
    }
    // Pagination already has an inline retry. Keep the earlier titles on a transient failure only.
    if (!page.cursor && (error instanceof TypeError || (isReadmatesApiError(error) && error.status >= 500))) {
      return { items: [], nextCursor: null, unavailable: "temporary" };
    }
    throw error;
  }
}

export async function fetchArchiveListQueryData(
  context?: ReadmatesApiContext,
  page: PageRequest = { limit: ARCHIVE_FIRST_PAGE_LIMIT },
  policy?: ReadmatesRequestPolicy,
  includeReports = true,
): Promise<ArchiveListQueryData> {
  const [sessions, questions, reviews, reports] = await Promise.all([
    fetchArchiveSessions(context, page, policy),
    fetchMyArchiveQuestions(context, page, policy),
    fetchMyArchiveReviews(context, page, policy),
    includeReports ? loadReports(context, page, policy) : emptyPage<never>(),
  ]);

  return { sessions, questions, reviews, reports };
}

// Cursors belong to one collection. Never send a question cursor to the session or feedback API.
export async function nextArchivePage(
  context: ReadmatesApiContext,
  surface: keyof ArchiveListQueryData,
  cursor: string,
  policy?: ReadmatesRequestPolicy,
) {
  const fetchPage = {
    sessions: fetchArchiveSessions,
    questions: fetchMyArchiveQuestions,
    reviews: fetchMyArchiveReviews,
    reports: loadReports,
  }[surface];
  const result = await fetchPage(context, { cursor, limit: ARCHIVE_NEXT_PAGE_LIMIT }, policy);
  return { ...emptyArchiveListQueryData(), [surface]: result };
}

export function appendArchiveSurface(
  current: ArchiveListQueryData,
  surface: keyof ArchiveListQueryData,
  cursor: string,
  next: ArchiveListQueryData,
): ArchiveListQueryData {
  if (current[surface].nextCursor !== cursor) return current;
  if (surface === "reports" && next.reports.unavailable) return { ...current, reports: next.reports };
  const combined = combineArchiveListPages([current, next])[surface];
  const rows = new Map(combined.items.map((item) => [
    "priority" in item ? item.sessionId + "/" + item.priority : item.sessionId,
    item,
  ]));
  return {
    ...current,
    [surface]: {
      items: Array.from(rows.values()),
      nextCursor: combined.nextCursor === cursor ? null : combined.nextCursor,
    },
  };
}

export async function fetchMemberArchiveSessionQueryData(
  sessionId: string,
  context?: ReadmatesApiContext,
  policy?: ReadmatesRequestPolicy,
): Promise<MemberArchiveSessionDetailResponse | null> {
  const session = await fetchMemberArchiveSession(sessionId, context, policy);

  if (!session) {
    return null;
  }

  if (session.publicHighlights.every((highlight) => highlight.authorName)) {
    return session;
  }

  try {
    const notesFeed = await fetchNotesFeed(session.sessionId, context, { limit: 60 }, policy);
    return enrichSessionDetailHighlightAuthors(session, notesFeed.items);
  } catch {
    return session;
  }
}

export function archiveListQuery(
  context?: ReadmatesApiContext,
  page?: PageRequest,
  policy?: ReadmatesRequestPolicy,
  includeReports = true,
) {
  const normalized = normalizePageRequest(page);

  return queryOptions<ArchiveListQueryData>({
    queryKey: [...archiveKeys.list(context, page), includeReports],
    queryFn: () => fetchArchiveListQueryData(
      context,
      pageFromNormalizedPageRequest(normalized) ?? { limit: ARCHIVE_FIRST_PAGE_LIMIT },
      policy,
      includeReports,
    ),
  });
}

export function memberArchiveSessionQuery(
  sessionId: string,
  context?: ReadmatesApiContext,
  policy?: ReadmatesRequestPolicy,
) {
  return queryOptions<MemberArchiveSessionDetailResponse | null>({
    queryKey: archiveKeys.detail(sessionId, context),
    queryFn: () => fetchMemberArchiveSessionQueryData(sessionId, context, policy),
  });
}

export function combineArchiveListPages(pages: ArchiveListQueryData[]): ArchiveListQueryData {
  const sessions = combineCursorPages(pages.map(page=>page.sessions));
  const unique = Array.from(new Map(sessions.items.map(session=>[session.sessionId,session])).values());
  const previousCursor = pages.at(-2)?.sessions.nextCursor;
  return {
    sessions: {items:unique, nextCursor: previousCursor === sessions.nextCursor ? null : sessions.nextCursor},
    questions: combineCursorPages(pages.map((page) => page.questions)),
    reviews: combineCursorPages(pages.map((page) => page.reviews)),
    reports: combineCursorPages(pages.map((page) => page.reports)),
  };
}

export function invalidateArchiveQueries(client: QueryClient, context?: ReadmatesApiContext) {
  return client.invalidateQueries({ queryKey: archiveKeys.scope(context) });
}
