import type { LoaderFunctionArgs } from "react-router";
import type { QueryClient } from "@tanstack/react-query";
import {
  platformAdminNotificationDeliveriesQuery,
  platformAdminNotificationEventsQuery,
  platformAdminNotificationSnapshotQuery,
} from "@/features/platform-admin/queries/platform-admin-notifications-queries";

export function adminNotificationsLoaderFactory(queryClient: QueryClient) {
  return async function loadAdminNotifications(args?: LoaderFunctionArgs) {
    const params = args && new URL(args.request.url).searchParams;
    // Filtered views build their own query keys, including the selected request.
    if (params?.has("mail") || params?.has("eventId") || params?.has("review")) {
      await queryClient.prefetchQuery(platformAdminNotificationSnapshotQuery());
      return null;
    }
    const clubId = params?.get("clubId");
    const filter = clubId ? { clubId } : undefined;
    await Promise.all([
      queryClient.prefetchQuery(platformAdminNotificationSnapshotQuery()),
      queryClient.prefetchQuery(platformAdminNotificationEventsQuery(filter)),
      queryClient.prefetchQuery(platformAdminNotificationDeliveriesQuery(filter)),
    ]);
    return null;
  };
}
