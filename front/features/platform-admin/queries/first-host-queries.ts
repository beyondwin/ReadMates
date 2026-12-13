import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { confirmHost, fetchHostStatus, previewHost } from "../api/first-host-api";
import type { HostCommand } from "../model/first-host";
import { refreshAdminViews } from "./refresh-admin-views";
import { platformAdminKeys } from "./platform-admin-queries";

export const firstHostQuery = (clubId: string) => queryOptions({
  queryKey: ["platform-admin", "first-host", clubId] as const,
  queryFn: () => fetchHostStatus(clubId),
  staleTime: 0,
  retry: false,
});

export function useFirstHostActions(clubId: string) {
  const client = useQueryClient();
  async function refresh() {
    refreshAdminViews(client);
    await Promise.all([
      client.invalidateQueries({queryKey: firstHostQuery(clubId).queryKey}),
      client.invalidateQueries({queryKey: platformAdminKeys.summary()}),
    ]);
  }
  const review = useMutation({
    mutationFn: (command: HostCommand) => previewHost(clubId, command),
    retry: false, gcTime: 0,
  });
  const commit = useMutation({
    mutationFn: (command: HostCommand & {confirmation: string}) => confirmHost(clubId, command),
    retry: false, gcTime: 0,
    onSettled: refresh,
  });
  return {review, commit, refresh};
}
