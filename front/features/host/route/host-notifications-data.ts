import type { QueryClient } from "@tanstack/react-query";
import type { LoaderFunctionArgs } from "react-router";
import {
  fetchHostNotificationDeliveries,
  fetchHostNotificationEvents,
  fetchHostNotificationSummary,
  fetchHostNotificationTestMailAudit,
  fetchManualNotificationDispatches,
  fetchManualNotificationOptions,
} from "@/features/host/api/host-api";
import type {
  HostNotificationEventType,
  HostSessionListPage,
} from "@/features/host/api/host-contracts";
import {
  hostNotificationAuditQuery,
  hostNotificationDeliveriesQuery,
  hostNotificationEventsQuery,
  hostNotificationManualDispatchesQuery,
  hostNotificationManualOptionsQuery,
  hostNotificationSessionsQuery,
  hostNotificationSummaryQuery,
} from "@/features/host/queries/host-notification-queries";
import { hostSessionDetailQuery } from "@/features/host/queries/host-session-queries";
import type { HostSessionListItem } from "@/features/host/model/host-view-types";
import { isClosingNotice } from "@/features/host/model/session-closing-model";
import type { ReadmatesApiContext } from "@/shared/api/client";
import { isReadmatesApiError } from "@/shared/api/errors";
import { clubSlugFromLoaderArgs } from "@/shared/auth/member-app-loader";
import { requireHostLoaderAuth } from "./host-loader-auth";

const HOST_NOTIFICATION_LEDGER_PAGE_LIMIT = 50;
const MANUAL_DISPATCH_PAGE_LIMIT = 20;
const MANUAL_MEMBER_PAGE_LIMIT = 50;

export type HostNotificationsRouteData = {
  /** The session a record notice link named, when it is older than the listed sessions. */
  recordSession?: HostSessionListItem;
  initialManualSelection: {
    pendingSessionId?: string;
    /** A record notice link named a session this host cannot confirm in this club. */
    recordSessionMissing?: boolean;
    sessionId: string | null;
    eventType: HostNotificationEventType | null;
  };
};

function selectInitialManualSessionId(requestedSessionId: string | null, hostSessions: HostSessionListPage) {
  if (requestedSessionId && hostSessions.items.some((session) => session.sessionId === requestedSessionId)) {
    return requestedSessionId;
  }

  return hostSessions.items.find((session) => session.state === "OPEN")?.sessionId
    ?? hostSessions.items[0]?.sessionId
    ?? null;
}

async function findRecordSession(
  client: QueryClient,
  sessionId: string,
  context: ReadmatesApiContext,
): Promise<HostSessionListItem | undefined> {
  try {
    const detail = await client.fetchQuery({ ...hostSessionDetailQuery(sessionId, context), staleTime: 0 });
    if (detail.sessionId !== sessionId) return undefined;
    return {
      sessionId: detail.sessionId,
      sessionNumber: detail.sessionNumber,
      title: detail.title,
      bookTitle: detail.bookTitle,
      bookAuthor: detail.bookAuthor,
      bookImageUrl: detail.bookImageUrl,
      date: detail.date,
      startTime: detail.startTime,
      endTime: detail.endTime,
      locationLabel: detail.locationLabel,
      state: detail.state,
      visibility: detail.visibility,
      accessScope: detail.accessScope,
      siteVisibility: detail.siteVisibility,
    };
  } catch (error) {
    // Invalid, forbidden, or not in this club. Anything else is a failed read, not a missing session.
    if (isReadmatesApiError(error) && [400, 403, 404].includes(error.status)) return undefined;
    throw error;
  }
}

export function hostNotificationsLoaderFactory(client: QueryClient) {
  return async (args?: LoaderFunctionArgs): Promise<HostNotificationsRouteData> => {
    await requireHostLoaderAuth(args);

    const context = { clubSlug: clubSlugFromLoaderArgs(args) };
    const url = args?.request ? new URL(args.request.url) : null;
    const sessionId = url?.searchParams.get("sessionId") ?? null;
    const eventType = (url?.searchParams.get("eventType") as HostNotificationEventType | null) ?? null;
    const ledgerPage = { limit: HOST_NOTIFICATION_LEDGER_PAGE_LIMIT };
    const dispatchPage = { limit: MANUAL_DISPATCH_PAGE_LIMIT };

    const [summary, events, deliveries, audit, hostSessions, manualDispatches] = await Promise.all([
      fetchHostNotificationSummary(context),
      fetchHostNotificationEvents(context, ledgerPage),
      fetchHostNotificationDeliveries(context, ledgerPage),
      fetchHostNotificationTestMailAudit(context, ledgerPage),
      client.fetchQuery(hostNotificationSessionsQuery(context)),
      fetchManualNotificationDispatches(context, { page: dispatchPage }),
    ]);

    const recordSession = sessionId && isClosingNotice(eventType)
      && !hostSessions.items.some((session) => session.sessionId === sessionId)
      ? await findRecordSession(client, sessionId, context)
      : undefined;
    const selectedSessionId = recordSession?.sessionId ?? selectInitialManualSessionId(sessionId, hostSessions);
    const manualOptionsRequest = {
      sessionId: selectedSessionId ?? undefined,
      page: { limit: MANUAL_MEMBER_PAGE_LIMIT },
    };
    const manualOptions = await fetchManualNotificationOptions(context, manualOptionsRequest);

    client.setQueryData(hostNotificationSummaryQuery(context).queryKey, summary);
    client.setQueryData(hostNotificationEventsQuery(ledgerPage, context).queryKey, events);
    client.setQueryData(hostNotificationDeliveriesQuery(ledgerPage, context).queryKey, deliveries);
    client.setQueryData(hostNotificationAuditQuery(ledgerPage, context).queryKey, audit);
    client.setQueryData(hostNotificationManualDispatchesQuery({ page: dispatchPage }, context).queryKey, manualDispatches);
    client.setQueryData(hostNotificationManualOptionsQuery(manualOptionsRequest, context).queryKey, manualOptions);

    return {
      ...(recordSession ? { recordSession } : {}),
      initialManualSelection: {
        sessionId: selectedSessionId, eventType,
        ...(sessionId && sessionId !== selectedSessionId && isClosingNotice(eventType) ? { recordSessionMissing: true } : {}),
        ...(url?.searchParams.get("audience") === "RSVP_PENDING" ? { pendingSessionId: sessionId ?? "" } : {}),
      },
    };
  };
}
