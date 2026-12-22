import {
  fetchMemberHomeCurrentSession,
  fetchMemberHomeNoteFeed,
  fetchViewerRecentRecords,
  fetchMemberHomeUpcomingSessions,
} from "@/features/member-home/api/member-home-api";
import type {
  HomeRecord,
  MemberHomeCurrentSessionView,
  MemberHomeNoteFeedItemView,
  MemberHomeUpcomingSessionView,
} from "@/features/member-home/model/member-home-view-model";
import type { LoaderFunctionArgs } from "react-router";
import { isReadmatesApiError } from "@/shared/api/errors";
import type { MemberHomeWidgetErrors, MemberHomeWidgetKey } from "../model/member-home-read-view";
import { clubSlugFromLoaderArgs, loadMemberAppAuth } from "@/shared/auth/member-app-loader";

const MEMBER_HOME_NOTE_FEED_LIMIT = 60;

export type MemberHomeRouteData = {
  recentRecords?: HomeRecord[];
  widgetErrors?: MemberHomeWidgetErrors;
  current: MemberHomeCurrentSessionView;
  noteFeedItems: MemberHomeNoteFeedItemView[];
  upcomingSessions: MemberHomeUpcomingSessionView[];
};

export async function loadHomeWidget(key: MemberHomeWidgetKey, clubSlug?: string): Promise<Partial<MemberHomeRouteData>> {
  const context = { clubSlug };
  switch (key) {
    case "current": return { current: await fetchMemberHomeCurrentSession(context) };
    case "upcoming": return { upcomingSessions: await fetchMemberHomeUpcomingSessions(context) };
    case "recentRecords": return { recentRecords: await fetchViewerRecentRecords(context) };
    case "recentNotes": {
      const feed = await fetchMemberHomeNoteFeed(context, { limit: MEMBER_HOME_NOTE_FEED_LIMIT });
      return { noteFeedItems: feed.items.filter(
        (item): item is MemberHomeNoteFeedItemView => item.kind !== "LONG_REVIEW",
      ) };
    }
  }
}

function recoverableWidgetError(reason: unknown) {
  if (isReadmatesApiError(reason) && (reason.status >= 500 || reason.status === 429)) {
    const retry = reason.status === 429 ? reason.response.headers.get("Retry-After") : null;
    if (retry && /^\d+$/.test(retry)) return { status: reason.status, retryAfterSeconds: Math.min(Number(retry), 3600) };
    return { status: reason.status };
  }
  if (reason instanceof TypeError) return {};
  // Authentication, permission and route failures must reach the route guard.
  throw reason;
}

export async function memberHomeLoader(args?: LoaderFunctionArgs): Promise<MemberHomeRouteData> {
  const access = await loadMemberAppAuth(args);
  const clubSlug = clubSlugFromLoaderArgs(args);
  const data: MemberHomeRouteData = { current: { currentSession: null }, noteFeedItems: [], upcomingSessions: [] };
  if (!access.allowed) return data;
  const active = access.auth.membershipStatus === "ACTIVE";
  async function load(key: MemberHomeWidgetKey) {
    try {
      Object.assign(data, await loadHomeWidget(key, clubSlug));
    } catch (reason) {
      data.widgetErrors = { ...data.widgetErrors, [key]: recoverableWidgetError(reason) };
    }
  }
  await Promise.all([
    load("current"),
    load("upcoming"),
    load("recentRecords"),
    ...(active ? [load("recentNotes")] : []),
  ]);
  return data;
}
