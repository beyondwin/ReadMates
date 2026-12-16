import { useLoaderData, useLocation } from "react-router";
import { useQuery } from "@tanstack/react-query";
import {
  PUBLIC_MISSING_SESSION_METADATA,
  buildPublicSessionPageMetadata,
} from "@/features/public/model/public-page-metadata";
import { publicSessionHref } from "../model/public-paths";
import { publicClubQuery, publicSessionQuery } from "@/features/public/queries/public-queries";
import type { PublicSessionRouteData } from "@/features/public/route/public-route-data";
import {
  publicRecordsReturnTarget,
  readPublicReadmatesReturnTarget,
} from "@/features/public/ui/public-route-continuity";
import { PublicMissingSessionPage } from "@/features/public/ui/public-missing-session-page";
import { PublicPageMetadataHead } from "@/features/public/ui/public-page-metadata-head";
import PublicSession from "@/features/public/ui/public-session";

export function PublicSessionRoute() {
  const data = useLoaderData() as PublicSessionRouteData;
  const sessionQuery = useQuery({
    ...publicSessionQuery(data.clubSlug, data.sessionId ?? ""),
    enabled: Boolean(data.sessionId),
  });
  const session = sessionQuery.data ?? null;
  const directory = useQuery({ ...publicClubQuery(data.clubSlug), enabled: Boolean(session) });
  const records = directory.data?.recentSessions ?? [];
  const index = records.findIndex(record => record.sessionId === session?.sessionId);
  const next = index >= 0 && records.length > 1 ? records[(index + 1) % records.length] : null;
  const location = useLocation();
  const fallbackReturnTarget = {
    ...publicRecordsReturnTarget,
    href: `${data.publicBasePath}${publicRecordsReturnTarget.href}`,
  };
  const returnTarget = readPublicReadmatesReturnTarget(location.state, fallbackReturnTarget);

  return session ? (
    <>
      <PublicPageMetadataHead metadata={buildPublicSessionPageMetadata(session)} />
      <PublicSession key={session.sessionId} nextHref={next ? publicSessionHref(next, data.publicBasePath) : undefined} session={session} returnTarget={returnTarget} publicBasePath={data.publicBasePath} />
    </>
  ) : (
    <>
      <PublicPageMetadataHead metadata={PUBLIC_MISSING_SESSION_METADATA} />
      <PublicMissingSessionPage returnTarget={returnTarget} />
    </>
  );
}
