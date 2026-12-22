import { refreshAdminViews } from "./refresh-admin-views";
import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  confirmAdminNotificationReplay,
  reconcileAdminMail,
  updateMailHandoff,
  recoverRecordDelivery,
  fetchAdminNotificationDeliveries,
  fetchAdminNotificationEvents,
  fetchAdminNotificationReplayOutcome,
  fetchAdminNotificationSnapshot,
  previewAdminNotificationReplay,
} from "@/features/platform-admin/api/platform-admin-notifications-api";
import type {
  AdminNotificationFilters,
  AdminNotificationReplayConfirmRequest,
  AdminNotificationReplayFilter,
} from "@/features/platform-admin/model/platform-admin-notifications-model";

function normalizeFilters(filters: AdminNotificationFilters = {}) {
  return {
    clubId: filters.clubId ?? null,
    eventId: filters.eventId ?? null,
    eventStatus: filters.eventStatus ?? null,
    waitingOnly: Boolean(filters.waitingOnly),
    deliveryStatus: filters.deliveryStatus ?? null,
    heldOnly: Boolean(filters.heldOnly),
    unassignedOnly: Boolean(filters.unassignedOnly),
    ownerReviewOnly: Boolean(filters.ownerReviewOnly),
    channel: filters.channel ?? null,
    cursor: filters.cursor ?? null,
  };
}

export const platformAdminNotificationsKeys = {
  all: ["platform-admin", "notifications"] as const,
  snapshot: () => [...platformAdminNotificationsKeys.all, "snapshot"] as const,
  events: (filters?: AdminNotificationFilters) =>
    [...platformAdminNotificationsKeys.all, "events", normalizeFilters(filters)] as const,
  deliveries: (filters?: AdminNotificationFilters) =>
    [...platformAdminNotificationsKeys.all, "deliveries", normalizeFilters(filters)] as const,
} as const;

export function platformAdminNotificationSnapshotQuery() {
  return queryOptions({
    queryKey: platformAdminNotificationsKeys.snapshot(),
    queryFn: fetchAdminNotificationSnapshot,
  });
}

export function platformAdminNotificationEventsQuery(filters?: AdminNotificationFilters) {
  return queryOptions({
    queryKey: platformAdminNotificationsKeys.events(filters),
    queryFn: () => fetchAdminNotificationEvents(filters),
  });
}

export function platformAdminNotificationDeliveriesQuery(filters?: AdminNotificationFilters) {
  return queryOptions({
    queryKey: platformAdminNotificationsKeys.deliveries(filters),
    queryFn: () => fetchAdminNotificationDeliveries(filters),
  });
}

export function usePreviewAdminNotificationReplayMutation() {
  return useMutation({
    mutationFn: (filter: AdminNotificationReplayFilter = {}) => previewAdminNotificationReplay(filter),
  });
}

export function useRecordDeliveryRecovery() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: recoverRecordDelivery,
    retry: false,
    gcTime: 0,
    onSettled: () => {
      refreshAdminViews(client);
      return client.invalidateQueries({ queryKey: platformAdminNotificationsKeys.all });
    },
  });
}

export function useMailHandoff() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateMailHandoff,
    retry: false,
    gcTime: 0,
    onSettled: () => queryClient.invalidateQueries({ queryKey: platformAdminNotificationsKeys.all }),
  });
}

export function useReconcileAdminMail() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: reconcileAdminMail,
    retry: false,
    gcTime: 0,
    onSettled: () => {
      refreshAdminViews(queryClient);
      return queryClient.invalidateQueries({ queryKey: platformAdminNotificationsKeys.all });
    },
  });
}

export function useConfirmAdminNotificationReplayMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: AdminNotificationReplayConfirmRequest) => confirmAdminNotificationReplay(request),
    onSuccess: () => {
      refreshAdminViews(queryClient);
      return queryClient.invalidateQueries({ queryKey: platformAdminNotificationsKeys.all });
    },
  });
}

export function platformAdminReplayOutcomeQuery(previewId: string, clubId?: string) {
  return queryOptions({
    queryKey: [...platformAdminNotificationsKeys.all, "outcome", clubId ?? null, previewId],
    queryFn: () => fetchAdminNotificationReplayOutcome(previewId, clubId),
    enabled: Boolean(previewId),
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchInterval: ({ state }) => {
      const result = state.data;
      if (!result || state.status === "error" || state.dataUpdateCount >= 12) return false;
      return result.pending + result.sending + result.failed > 0 ? 5000 : false;
    },
  });
}
