import type { QueryClient } from "@tanstack/react-query";
import type { LoaderFunctionArgs } from "react-router";
import {
  AI_OPS_DEFAULT_WINDOW,
  aiOpsFilterFromSearchParams,
  aiOpsFilterToQuery,
  aiOpsWindowFromSearchParams,
  EMPTY_AI_OPS_FILTER,
} from "@/features/platform-admin/model/platform-admin-ai-ops-model";
import {
  platformAdminAiGenerationCapabilitiesQuery,
  platformAdminAiOpsJobsQuery,
  platformAdminAiOpsSummaryQuery,
} from "@/features/platform-admin/queries/platform-admin-ai-ops-queries";

export function adminAiOpsLoaderFactory(queryClient: QueryClient) {
  return async function loadAdminAiOps(args?: LoaderFunctionArgs) {
    // Let the route display the settings error and offer a manual retry.
    const capabilities = await queryClient
      .fetchQuery({
        ...platformAdminAiGenerationCapabilitiesQuery(),
        retry: false,
      })
      .catch(() => null);
    if (capabilities?.enabled !== true) return null;

    const filter = args ? aiOpsFilterFromSearchParams(new URL(args.request.url).searchParams) : EMPTY_AI_OPS_FILTER;
    const window = args ? aiOpsWindowFromSearchParams(new URL(args.request.url).searchParams) : AI_OPS_DEFAULT_WINDOW;
    await Promise.all([
      queryClient.prefetchQuery(platformAdminAiOpsSummaryQuery(window)),
      queryClient.prefetchQuery(platformAdminAiOpsJobsQuery(aiOpsFilterToQuery(filter))),
    ]);
    return null;
  };
}
