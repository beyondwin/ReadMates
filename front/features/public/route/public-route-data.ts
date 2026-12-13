import type { QueryClient } from "@tanstack/react-query";
import type { LoaderFunctionArgs } from "react-router";
import { BASELINE_PUBLIC_CLUB_SLUG } from "@/features/public/model/public-url-policy";
import { publicClubQuery, publicSessionQuery } from "@/features/public/queries/public-queries";

export type PublicClubRouteData = {
  clubSlug: string;
  publicBasePath: string;
};
export type PublicSessionRouteData = {
  clubSlug: string;
  publicBasePath: string;
  sessionId: string | null;
};

function publicRouteContext(params: LoaderFunctionArgs["params"]) {
  const clubSlug = params.clubSlug ?? BASELINE_PUBLIC_CLUB_SLUG;
  const publicBasePath = params.clubSlug ? `/clubs/${encodeURIComponent(clubSlug)}` : "";

  return { clubSlug, publicBasePath };
}

export function publicClubLoaderFactory(queryClient: QueryClient, mode: "page" | "directory" = "page") {
  return async function publicClubLoader({ params }: LoaderFunctionArgs): Promise<PublicClubRouteData> {
    const context = publicRouteContext(params);
    if (mode === "page") await queryClient.fetchQuery({ ...publicClubQuery(context.clubSlug), staleTime: 0 });

    return context;
  };
}

export function publicSessionLoaderFactory(queryClient: QueryClient) {
  return async function publicSessionLoader({ params }: LoaderFunctionArgs): Promise<PublicSessionRouteData> {
    const sessionId = params.sessionId ?? null;
    const context = publicRouteContext(params);

    if (!sessionId) {
      return { ...context, sessionId: null };
    }

    await queryClient.fetchQuery({ ...publicSessionQuery(context.clubSlug, sessionId), staleTime: 0 });

    return { ...context, sessionId };
  };
}
