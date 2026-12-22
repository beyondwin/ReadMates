import { QueryClientContext } from "@tanstack/react-query";
import { useContext, useEffect, useRef, useState } from "react";
import { useLoaderData, useNavigate, useNavigation, useParams, useRevalidator } from "react-router";
import { isReadmatesApiError } from "@/shared/api/errors";
import type { ReadmatesReturnState } from "@/shared/routing/readmates-route-state";
import type { MemberNotificationListResponse } from "../api/notifications-contracts";
import {
  appendNotificationPage,
  markLoadedNotificationsRead,
  markNotificationRead,
  mergeFirstNotificationPage,
} from "../model/notification-list-model";
import { MemberNotificationsPage, type NotificationReturnPosition } from "../ui/member-notifications-page";
import { memberNotificationsActions, type MemberNotificationsRouteData } from "./member-notifications-data";

const READ_ACTION_ERROR = "알림을 읽음 처리하지 못했습니다. 다시 시도해 주세요.";
const LOAD_MORE_ERROR = "알림을 더 불러오지 못했습니다.";

type InboxReturn = { page: MemberNotificationListResponse; position: NotificationReturnPosition };
type ActionFailure = { action: "read"; id: string } | { action: "read-all" } | { action: "load-more" };

function clubInboxReturnKey(clubSlug?: string) {
  return ["member-notifications-return", clubSlug ?? null];
}

function inboxReturnKey(clubSlug: string | undefined, membershipId: string | null) {
  return [...clubInboxReturnKey(clubSlug), membershipId];
}

export function MemberNotificationsRoute() {
  const { clubSlug } = useParams();
  const { membershipId } = useLoaderData() as MemberNotificationsRouteData;

  // Loaded pages and pending actions belong to one account in one club.
  return <MemberNotificationsInbox key={JSON.stringify([clubSlug, membershipId])} clubSlug={clubSlug} />;
}

function MemberNotificationsInbox({ clubSlug }: { clubSlug?: string }) {
  const data = useLoaderData() as MemberNotificationsRouteData;
  const navigate = useNavigate();
  const navigation = useNavigation();
  const revalidator = useRevalidator();
  const queryClient = useContext(QueryClientContext);
  const scope = clubSlug ? { clubSlug } : undefined;
  const pendingReadIdsRef = useRef(new Set<string>());
  const markAllReadPendingRef = useRef(false);
  const loadMorePendingRef = useRef(false);
  const mountedRef = useRef(false);
  // The notice to open once its read request finishes; any newer navigation cancels it.
  const openIntentRef = useRef<string | null>(null);
  const [pendingReadIds, setPendingReadIds] = useState<ReadonlySet<string>>(() => new Set());
  const [markAllReadPending, setMarkAllReadPending] = useState(false);
  const [failure, setFailure] = useState<ActionFailure | null>(null);
  const [inboxReturn] = useState(() => queryClient?.getQueryData<InboxReturn>(inboxReturnKey(clubSlug, data.membershipId)));
  const [pageState, setPageState] = useState(() => ({
    source: data,
    page: inboxReturn ? mergeFirstNotificationPage(inboxReturn.page, data) : data,
  }));
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const page = pageState.source === data ? pageState.page : mergeFirstNotificationPage(pageState.page, data);
  if (pageState.source !== data) {
    setPageState({ source: data, page });
  }

  const pageRef = useRef(page);
  useEffect(() => {
    pageRef.current = page;
  }, [page]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      openIntentRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (navigation.location) openIntentRef.current = null;
  }, [navigation.location]);

  useEffect(() => {
    // Also drops what another account left behind in this club.
    queryClient?.removeQueries({ queryKey: clubInboxReturnKey(clubSlug) });
  }, [queryClient, clubSlug]);

  const reloadIfAccountChanged = async () => {
    const membershipId = await memberNotificationsActions.currentMembershipId(scope);
    if (membershipId === data.membershipId) return false;
    if (mountedRef.current) await revalidator.revalidate();
    return true;
  };

  const reportFailure = async (error: unknown, next: ActionFailure) => {
    // The server refuses these when the session no longer owns the listed inbox.
    if (mountedRef.current && isReadmatesApiError(error) && (error.status === 403 || error.status === 404)) {
      const reloaded = await reloadIfAccountChanged().catch(() => false);
      if (reloaded) return;
    }
    setFailure(next);
  };

  const setReadPending = (id: string, pending: boolean) => {
    const next = new Set(pendingReadIdsRef.current);

    if (pending) {
      next.add(id);
    } else {
      next.delete(id);
    }

    pendingReadIdsRef.current = next;
    setPendingReadIds(next);
  };

  const markRead = async (id: string) => {
    if (pendingReadIdsRef.current.has(id) || markAllReadPendingRef.current) {
      return false;
    }

    setFailure(null);
    setReadPending(id, true);

    try {
      await (scope ? memberNotificationsActions.markRead(id, scope) : memberNotificationsActions.markRead(id));
      const readAt = new Date().toISOString();
      setPageState((current) => ({ ...current, page: markNotificationRead(current.page, id, readAt) }));
      return true;
    } catch (error) {
      await reportFailure(error, { action: "read", id });
      return false;
    } finally {
      setReadPending(id, false);
    }
  };

  const markAllRead = async () => {
    const listedMembershipId = data.membershipId;
    if (
      listedMembershipId === null ||
      markAllReadPendingRef.current ||
      loadMorePendingRef.current ||
      pendingReadIdsRef.current.size > 0 ||
      page.unreadCount === 0
    ) {
      return;
    }

    setFailure(null);
    markAllReadPendingRef.current = true;
    setMarkAllReadPending(true);

    try {
      // The account can still change after this check, so the request names the listed membership.
      if ((await reloadIfAccountChanged()) || !mountedRef.current) return;
      await memberNotificationsActions.markAllRead(listedMembershipId, scope);
      if (!mountedRef.current) return;
      const readAt = new Date().toISOString();
      setPageState((current) => ({ ...current, page: markLoadedNotificationsRead(current.page, readAt) }));
      await revalidator.revalidate();
    } catch (error) {
      await reportFailure(error, { action: "read-all" });
    } finally {
      markAllReadPendingRef.current = false;
      setMarkAllReadPending(false);
    }
  };

  const leaveInbox = (id: string, href: string, state?: ReadmatesReturnState) => {
    openIntentRef.current = null;
    queryClient?.setQueryData<InboxReturn>(inboxReturnKey(clubSlug, data.membershipId), {
      page: markNotificationRead(pageRef.current, id, new Date().toISOString()),
      position: { id, top: window.scrollY },
    });
    void navigate(href, { state });
  };

  const openNotification = (id: string, href: string, state?: ReadmatesReturnState) => {
    openIntentRef.current = id;
    // The request already under way opens this notice when it finishes.
    if (pendingReadIdsRef.current.has(id)) return;

    void (async () => {
      if ((await markRead(id)) && openIntentRef.current === id) {
        leaveInbox(id, href, state);
      }
    })();
  };

  const loadMore = async () => {
    const cursor = page.nextCursor;
    if (!cursor || loadMorePendingRef.current || markAllReadPendingRef.current) {
      return;
    }

    setFailure(null);
    loadMorePendingRef.current = true;
    setIsLoadingMore(true);
    try {
      const nextPage = await memberNotificationsActions.loadMore(scope, { limit: 50, cursor });
      // The cursor names no account, so confirm it after the page and before joining the lists.
      if (!mountedRef.current || (await reloadIfAccountChanged())) return;
      setPageState((current) => ({ ...current, page: appendNotificationPage(current.page, cursor, nextPage) }));
    } catch (error) {
      await reportFailure(error, { action: "load-more" });
    } finally {
      loadMorePendingRef.current = false;
      setIsLoadingMore(false);
    }
  };

  return (
    <MemberNotificationsPage
      unreadCount={page.unreadCount}
      items={page.items}
      hasMore={Boolean(page.nextCursor)}
      isLoadingMore={isLoadingMore}
      pendingReadIds={pendingReadIds}
      markAllReadPending={markAllReadPending}
      actionError={failure?.action === "read" || failure?.action === "read-all" ? READ_ACTION_ERROR : null}
      failedReadId={failure?.action === "read" ? failure.id : null}
      loadMoreError={failure?.action === "load-more" ? LOAD_MORE_ERROR : null}
      returnPosition={inboxReturn?.position}
      onMarkAllRead={() => {
        void markAllRead();
      }}
      onOpenNotification={openNotification}
      onNavigateNotification={leaveInbox}
      onLoadMore={() => {
        void loadMore();
      }}
    />
  );
}
