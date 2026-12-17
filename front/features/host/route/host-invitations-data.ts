import type { QueryClient } from "@tanstack/react-query";
import type { LoaderFunctionArgs } from "react-router";
import {
  createHostInvitation,
  fetchHostInvitations,
  listHostInvitationsResponse,
  parseHostInvitationListResponse,
  parseHostInvitationResponse,
  revokeHostInvitation,
} from "@/features/host/api/host-api";
import type { HostInvitationsActions } from "@/features/host/model/host-invitation-actions";
import { hostInvitationListQuery, refetchHostInvitationList } from "@/features/host/queries/host-invitation-queries";
import type { ReadmatesApiContext } from "@/shared/api/client";
import { clubSlugFromLoaderArgs } from "@/shared/auth/member-app-loader";
import { requireHostLoaderAuth } from "./host-loader-auth";

const HOST_INVITATIONS_PAGE_LIMIT = 50;

export function hostInvitationsLoaderFactory(client: QueryClient) {
  return async (args?: LoaderFunctionArgs) => {
    await requireHostLoaderAuth(args);

    const context = { clubSlug: clubSlugFromLoaderArgs(args) };
    const request = { limit: HOST_INVITATIONS_PAGE_LIMIT };
    const page = await fetchHostInvitations(context, request);

    client.setQueryData(hostInvitationListQuery(context, request).queryKey, page);

    return page;
  };
}

export function createHostInvitationsActions(
  client: QueryClient,
  context: ReadmatesApiContext,
): HostInvitationsActions {
  return {
    listInvitations: (page) => listHostInvitationsResponse(context, page),
    refreshInvitations: (page) => refetchHostInvitationList(client, context, page),
    createInvitation: (request) => createHostInvitation(request, context),
    revokeInvitation: (invitationId) => revokeHostInvitation(invitationId, context),
    parseInvitation: parseHostInvitationResponse,
    parseInvitationList: parseHostInvitationListResponse,
  };
}
