import type { QueryClient } from "@tanstack/react-query";
import type { LoaderFunctionArgs } from "react-router";
import {
  platformAdminClubsQuery,
  platformAdminSummaryQuery,
} from "@/features/platform-admin/queries/platform-admin-queries";
import { parseAdminOperationsSearch } from "../model/platform-admin-operations-model";
import { platformAdminOperationCasePagesQuery } from "@/features/platform-admin/queries/platform-admin-operations-queries";
import { requirePlatformAdminLoaderAuth } from "@/shared/auth/platform-admin-loader";

export function adminShellLoaderFactory(queryClient: QueryClient) {
  return async function loadAdminShell(args?: LoaderFunctionArgs) {
    const auth = await requirePlatformAdminLoaderAuth(args);
    await Promise.all([
      queryClient.fetchQuery(platformAdminSummaryQuery()),
      queryClient.prefetchQuery(platformAdminClubsQuery()),
    ]);
    const url = args && new URL(args.request.url);
    const filter = url?.pathname === "/admin/today" ? parseAdminOperationsSearch(url.searchParams).filter : {};
    await queryClient.prefetchInfiniteQuery(platformAdminOperationCasePagesQuery(filter));
    return auth;
  };
}
