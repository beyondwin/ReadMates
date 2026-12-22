import {
  fetchMemberNotifications,
  markAllMemberNotificationsRead,
  markMemberNotificationRead,
} from "../api/notifications-api";
import type { MemberNotificationListResponse } from "../api/notifications-contracts";
import type { LoaderFunctionArgs } from "react-router";
import { readmatesFetch, type ReadmatesApiContext } from "@/shared/api/client";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import { canUseMemberApp } from "@/shared/auth/member-app-access";
import { authMePath, clubSlugFromLoaderArgs, loadMemberAppAuth } from "@/shared/auth/member-app-loader";

export type MemberNotificationsRouteData = MemberNotificationListResponse & {
  /** The membership whose inbox is listed, or null without access. */
  membershipId: string | null;
};

export async function memberNotificationsLoader(args?: LoaderFunctionArgs): Promise<MemberNotificationsRouteData> {
  const access = await loadMemberAppAuth(args);

  if (!access.allowed) {
    return { items: [], unreadCount: 0, nextCursor: null, membershipId: null };
  }

  const page = await fetchMemberNotifications({ clubSlug: clubSlugFromLoaderArgs(args) });
  return { ...page, membershipId: access.auth.membershipId };
}

// Unlike the loader check, a signed-out account is an answer here and not a redirect.
async function fetchCurrentMembershipId(context?: ReadmatesApiContext): Promise<string | null> {
  const auth = await readmatesFetch<AuthMeResponse>(authMePath(context?.clubSlug), undefined, context);
  return canUseMemberApp(auth) ? auth.membershipId : null;
}

export const memberNotificationsActions = {
  markRead: markMemberNotificationRead,
  markAllRead: markAllMemberNotificationsRead,
  loadMore: fetchMemberNotifications,
  currentMembershipId: fetchCurrentMembershipId,
};
