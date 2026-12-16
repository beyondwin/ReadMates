import { getPublicClubDisplay } from "@/features/public/model/public-display-model";
import { READING_SAI_CADENCE } from "../model/public-copy";
import { BASELINE_PUBLIC_CLUB_SLUG } from "../model/public-url-policy";
import { directoryQuery } from "../queries/directory-query";
import { useLoaderData } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { buildPublicClubPageMetadata } from "@/features/public/model/public-page-metadata";
import { publicClubQuery } from "@/features/public/queries/public-queries";
import type { PublicClubRouteData } from "@/features/public/route/public-route-data";
import { PublicPageMetadataHead } from "@/features/public/ui/public-page-metadata-head";
import PublicHome from "@/features/public/ui/public-home";

export function PublicHomeRoute() {
  const data = useLoaderData() as PublicClubRouteData;
  const scoped = Boolean(data.publicBasePath);
  const direct = useQuery({ ...publicClubQuery(data.clubSlug), enabled: scoped, refetchOnMount: "always" });
  const directory = useQuery({ ...directoryQuery, enabled: !scoped });
  const query = scoped ? direct : directory;
  const ready = !query.isError && !query.isFetching;
  const club = scoped && ready ? direct.data : undefined;
  const display = club && getPublicClubDisplay(club);
  const clubs = display
    ? [{ name: display.clubName, description: display.tagline, cadence: data.clubSlug === BASELINE_PUBLIC_CLUB_SLUG ? READING_SAI_CADENCE : undefined, basePath: data.publicBasePath }]
    : !scoped && ready
      ? (directory.data ?? []).map((entry) => ({
          name: entry.name,
          description: entry.tagline,
          cadence: entry.slug === BASELINE_PUBLIC_CLUB_SLUG ? READING_SAI_CADENCE : undefined,
          basePath: entry.slug === BASELINE_PUBLIC_CLUB_SLUG ? "" : "/clubs/" + encodeURIComponent(entry.slug),
        }))
      : [];

  return (
    <>
      <PublicPageMetadataHead metadata={club && buildPublicClubPageMetadata(club, "home")} />
      <PublicHome
        scoped={scoped}
        clubs={clubs}
        loading={query.isPending || query.isFetching}
        onRetry={query.isError ? () => void query.refetch() : undefined}
        loginHref={
          data.publicBasePath ? `/login?returnTo=${encodeURIComponent(data.publicBasePath + "/app")}` : "/login"
        }
      />
    </>
  );
}
