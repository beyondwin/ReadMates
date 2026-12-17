import type { QueryClient } from "@tanstack/react-query";
import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import type { CreateHostInvitationRequest } from "@/features/host/api/host-contracts";
import {
  createHostInvitation,
  fetchHostInvitations,
  parseHostInvitationResponse,
  revokeHostInvitation,
} from "@/features/host/api/host-api";
import type { ReadmatesApiContext } from "@/shared/api/client";
import type { PageRequest } from "@/shared/model/paging";

export const hostInvitationKeys = {
  all: ["host", "invitations"] as const,
  list: (context: ReadmatesApiContext, page?: PageRequest) =>
    [...hostInvitationKeys.all, "list", context.clubSlug ?? null, page ?? {}] as const,
} as const;

export function hostInvitationListQuery(context: ReadmatesApiContext, page?: PageRequest) {
  return queryOptions({
    queryKey: hostInvitationKeys.list(context, page),
    queryFn: () => fetchHostInvitations(context, page),
  });
}

/**
 * Reads the list after a write. The loader primes this key, so a cached page is
 * still fresh, and a request that began before the write would be reused.
 */
export async function refetchHostInvitationList(
  client: QueryClient,
  context: ReadmatesApiContext,
  page?: PageRequest,
) {
  const query = hostInvitationListQuery(context, page);
  await client.cancelQueries({ queryKey: query.queryKey, exact: true });
  await invalidateHostInvitations(client);
  return client.fetchQuery({ ...query, staleTime: 0 });
}

export function invalidateHostInvitations(client: QueryClient) {
  return client.invalidateQueries({ queryKey: hostInvitationKeys.all });
}

export function useCreateInvitationMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (request: CreateHostInvitationRequest) => {
      const response = await createHostInvitation(request);
      return parseHostInvitationResponse(response);
    },
    onSuccess: () => invalidateHostInvitations(client),
  });
}

export function useRevokeInvitationMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (invitationId: string) => {
      const response = await revokeHostInvitation(invitationId);
      return parseHostInvitationResponse(response);
    },
    onSuccess: () => invalidateHostInvitations(client),
  });
}
