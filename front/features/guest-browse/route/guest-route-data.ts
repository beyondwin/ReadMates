import type { LoaderFunctionArgs } from "react-router";
import {
  fetchGuestArchive,
  fetchGuestRecentRecords,
  fetchGuestArchiveDetail,
  fetchGuestCurrentSession,
  fetchGuestNoteFeed,
  fetchGuestNoteSessions,
  fetchGuestUpcomingSessions,
} from "@/features/guest-browse/api/guest-browse-api";
import {
  guestArchivePageReadView,
  guestHomeReadView,
  guestNoteSessionsReadPage,
  guestNotesReadView,
} from "@/features/guest-browse/model/guest-read-views";
import { clubSlugFromLoaderArgs, type ClubScopedLoaderArgs } from "@/shared/auth/member-app-loader";
import { isReadmatesApiError } from "@/shared/api/errors";
import { selectNoteSession } from "@/shared/model/notes-feed-model";

function requiredClubSlug(args?: ClubScopedLoaderArgs) {
  const clubSlug = clubSlugFromLoaderArgs(args);
  if (!clubSlug) {
    throw new Response(null, { status: 404 });
  }
  return clubSlug;
}

function requiredSessionId(args?: Pick<LoaderFunctionArgs, "params">) {
  const sessionId = args?.params?.sessionId;
  if (!sessionId) {
    throw new Response(null, { status: 404 });
  }
  return sessionId;
}

export async function guestHomeLoader(args?: Pick<LoaderFunctionArgs, "params">) {
  const clubSlug = requiredClubSlug(args);
  const [current, upcoming, recentRecords] = await Promise.allSettled([
    fetchGuestCurrentSession(clubSlug),
    fetchGuestUpcomingSessions(clubSlug),
    fetchGuestRecentRecords(clubSlug),
  ]);
  const widgetErrors = {
    ...(current.status === "rejected" ? { current: guestWidgetError(current.reason) } : {}),
    ...(upcoming.status === "rejected" ? { upcoming: guestWidgetError(upcoming.reason) } : {}),
    ...(recentRecords.status === "rejected" ? { recentRecords: guestWidgetError(recentRecords.reason) } : {}),
  };
  return guestHomeReadView(
    current.status === "fulfilled" ? current.value : { currentSession: null },
    upcoming.status === "fulfilled" ? upcoming.value : { items: [], nextCursor: null },
    recentRecords.status === "fulfilled" ? recentRecords.value : [],
    widgetErrors,
  );
}

export function guestWidgetError(reason: unknown, now = Date.now()) {
  if (isReadmatesApiError(reason)) {
    const retryAfterSeconds = reason.status === 429 ? boundedRetryAfterSeconds(reason.response.headers.get("Retry-After"), now) : undefined;
    return { status: reason.status, ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}) };
  }
  if (reason && typeof reason === "object" && "status" in reason && typeof reason.status === "number") return { status: reason.status };
  return {};
}

function boundedRetryAfterSeconds(value: string | null, now: number) {
  if (!value) return undefined;
  const delta = Number(value);
  const seconds = Number.isFinite(delta) && delta >= 0 ? Math.ceil(delta) : Math.ceil((Date.parse(value) - now) / 1000);
  return Number.isFinite(seconds) && seconds >= 0 ? Math.min(seconds, 3600) : undefined;
}

export async function guestCurrentSessionLoader(args?: Pick<LoaderFunctionArgs, "params">) {
  return fetchGuestCurrentSession(requiredClubSlug(args));
}

async function loadGuestNoteSessionsThroughSelection(
  clubSlug: string,
  initialPage: Awaited<ReturnType<typeof fetchGuestNoteSessions>>,
  selectedSessionId: string,
) {
  const items = [...initialPage.items];
  let nextCursor = initialPage.nextCursor;
  const seenCursors = new Set<string>();

  while (!items.some((session) => session.sessionId === selectedSessionId) && nextCursor && !seenCursors.has(nextCursor)) {
    seenCursors.add(nextCursor);
    const nextPage = await fetchGuestNoteSessions(clubSlug, { cursor: nextCursor });
    items.push(...nextPage.items);
    nextCursor = nextPage.nextCursor;
  }

  return { items, nextCursor };
}

export async function guestNotesLoader(args?: Pick<LoaderFunctionArgs, "params" | "request">) {
  const clubSlug = requiredClubSlug(args);
  const initialSessions = await fetchGuestNoteSessions(clubSlug);
  const requestedSessionId = args?.request ? new URL(args.request.url).searchParams.get("sessionId") : null;
  const sessions = requestedSessionId
    ? await loadGuestNoteSessionsThroughSelection(clubSlug, initialSessions, requestedSessionId)
    : initialSessions;
  const defaultSessionId = selectNoteSession(guestNoteSessionsReadPage(sessions).items, null)?.sessionId ?? null;
  const feedSessionId = requestedSessionId ?? defaultSessionId;
  const feed = await fetchGuestNoteFeed(clubSlug, { sessionId: feedSessionId });
  return guestNotesReadView(sessions, feed);
}

export async function guestArchiveLoader(args?: Pick<LoaderFunctionArgs, "params">) {
  return guestArchivePageReadView(await fetchGuestArchive(requiredClubSlug(args)));
}

export async function guestArchiveDetailLoader(args?: Pick<LoaderFunctionArgs, "params">) {
  return fetchGuestArchiveDetail(requiredClubSlug(args), requiredSessionId(args));
}
