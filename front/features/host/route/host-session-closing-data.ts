import type { QueryClient } from "@tanstack/react-query";
import type { LoaderFunctionArgs } from "react-router";
import { hostSessionClosingStatusQuery } from "@/features/host/queries/host-session-queries";
import { clubSlugFromLoaderArgs } from "@/shared/auth/member-app-loader";
import { requireHostLoaderAuth } from "./host-loader-auth";

export type HostSessionClosingRouteData = {
  sessionId: string;
};

export function hostSessionClosingLoaderFactory(client: QueryClient) {
  return async (args: LoaderFunctionArgs): Promise<HostSessionClosingRouteData> => {
    await requireHostLoaderAuth(args);
    const sessionId = args.params.sessionId;
    if (!sessionId) {
      throw new Error("Missing host session id");
    }
    const context = { clubSlug: clubSlugFromLoaderArgs(args) };
    // The host returns here right after publishing or announcing; a cached step would invite a second notice.
    await client.fetchQuery({ ...hostSessionClosingStatusQuery(sessionId, context), staleTime: 0 });
    return { sessionId };
  };
}
