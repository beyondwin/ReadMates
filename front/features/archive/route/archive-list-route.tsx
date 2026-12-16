import { useCallback, useMemo } from "react";
import { useLocation, useParams, useSearchParams } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toArchiveSessionRecords, archiveViewFromSearchParam, type ArchiveView } from "@/features/archive/model/archive-model";
import {
  archiveListQuery,
  nextArchivePage,
  appendArchiveSurface,
  type ArchiveListQueryData,
} from "@/features/archive/queries/archive-queries";
import { ReadingShelf, type ShelfPosition } from "@/features/archive/ui/reading-shelf";
import ArchivePage from "@/features/archive/ui/archive-page";
import { RECOVER_READ_SESSION_EXPIRY } from "@/shared/api/client";
import type { ReadSurfaceCapabilities } from "@/shared/model/read-surface-capabilities";

export function ArchiveListRoute({
  capabilities,
  reviewAuthorName = null,
  viewerId,
}: {
  capabilities: ReadSurfaceCapabilities;
  viewerId?: string | null;
  reviewAuthorName?: string | null;
}) {
  const queryClient = useQueryClient();
  const location = useLocation();
  const { clubSlug } = useParams();
  const context = useMemo(() => ({ clubSlug }), [clubSlug]);
  const includeReports = capabilities.canReadFeedback;
  const archiveQuery = useQuery(archiveListQuery(context, undefined, RECOVER_READ_SESSION_EXPIRY, includeReports));
  const pages = archiveQuery.data;
  const [searchParams, setSearchParams] = useSearchParams();
  const shelfKey = ["reading-shelf", clubSlug, viewerId];
  const initialView = archiveViewFromSearchParam(searchParams.get("view"));

  // Keep private search terms out of browser history and URLs.
  const filterKey = ["archive-filter", clubSlug, viewerId, initialView];
  const handleViewChange = useCallback(
    (view: ArchiveView) => {
      setSearchParams({ view }, { replace: true });
    },
    [setSearchParams],
  );
  const loadNext = useCallback(
    async (surface: "sessions" | "questions" | "reviews" | "reports") => {
      if (!pages || (surface === "reports" && !includeReports)) {
        return;
      }

      const cursor = pages[surface].nextCursor;

      if (!cursor) {
        return;
      }

      const nextPage = await nextArchivePage(context, surface, cursor, RECOVER_READ_SESSION_EXPIRY);
      queryClient.setQueryData<ArchiveListQueryData>(archiveListQuery(context, undefined, undefined, includeReports).queryKey, (current) =>
        current && appendArchiveSurface(current, surface, cursor, nextPage),
      );
    },
    [context, pages, queryClient, includeReports],
  );

  if (!pages) {
    return null;
  }

  if (!searchParams.has("view") && pages.sessions.items.length > 0) {
    const books = Array.from(new Map(pages.sessions.items.map((item) => [item.sessionId, item])).values());
    return (
      <ReadingShelf
        canReadFeedback={includeReports && pages.reports.unavailable !== "forbidden"}
        books={toArchiveSessionRecords(books, pages.reports.items).map((item) => ({
          ...item,
          readableFeedback: item.feedbackDocument.readable,
        }))}
        more={Boolean(pages.sessions.nextCursor)}
        position={queryClient.getQueryData<ShelfPosition>(shelfKey)}
        onRemember={(position) => queryClient.setQueryData(shelfKey, position)}
        onList={(search) => {
          queryClient.setQueryData(filterKey, search);
          setSearchParams({ view: "sessions" });
        }}
        onLoadMore={() => loadNext("sessions")}
      />
    );
  }
  return (
    <ArchivePage
      {...pages}
      onRetryReports={() => void archiveQuery.refetch()}
      retryingReports={archiveQuery.isFetching}
      onShelf={
        pages.sessions.items.length
          ? (search) => {
              if (initialView === "sessions") {
                const position = queryClient.getQueryData<ShelfPosition>(shelfKey);
                queryClient.setQueryData(shelfKey, { ...position, search, top: 0 });
              }
              setSearchParams({});
            }
          : undefined
      }
      key={JSON.stringify(filterKey)}
      initialSearch={queryClient.getQueryData<string>(filterKey)}
      onSearch={(q) => queryClient.setQueryData(filterKey, q)}
      capabilities={capabilities}
      initialView={initialView}
      onViewChange={handleViewChange}
      routePathname={location.pathname}
      routeSearch={location.search}
      reviewAuthorName={reviewAuthorName}
      onLoadMoreSessions={() => loadNext("sessions")}
      onLoadMoreQuestions={() => loadNext("questions")}
      onLoadMoreReviews={() => loadNext("reviews")}
      onLoadMoreReports={() => loadNext("reports")}
    />
  );
}
