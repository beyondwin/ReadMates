import { guestArchiveDetailQuery } from "@/features/guest-browse/queries/guest-browse-queries";
import { ShelfExcerpt, ReadingShelf, type ShelfPosition } from "@/features/archive/ui/reading-shelf";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { useParams, useSearchParams } from "react-router";
import { archiveViewFromSearchParam, type ArchiveView } from "@/features/archive/model/archive-model";
import { guestArchiveReadView } from "@/features/archive/model/archive-read-view";
import ArchivePage from "@/features/archive/ui/archive-page";
import type { GuestArchiveContentProps } from "@/features/guest-browse/route/guest-scoped-app-route";

function GuestExcerpt({ id, clubSlug }: { id: string; clubSlug: string }) {
  const { data } = useQuery({ ...guestArchiveDetailQuery(clubSlug, id), retry: false });
  return <ShelfExcerpt summary={data?.summary} />;
}

export function GuestArchiveContent({
  data,
  routePathname,
  routeSearch,
  feedbackLockedAction,
  onLoadMoreSessions,
}: GuestArchiveContentProps) {
  const client = useQueryClient();
  const { clubSlug } = useParams();
  const shelfKey = ["guest-reading-shelf", routePathname];
  const [params, setSearchParams] = useSearchParams();
  const view = archiveViewFromSearchParam(new URLSearchParams(routeSearch).get("view"));
  const handleViewChange = useCallback(
    (nextView: ArchiveView) => {
      setSearchParams({ view: nextView }, { replace: true });
    },
    [setSearchParams],
  );

  const page = guestArchiveReadView(data);
  const books = page.sessions.items;
  const position = client.getQueryData<ShelfPosition>(shelfKey);
  const remember = (value: ShelfPosition) => client.setQueryData(shelfKey, value);
  if (!params.has("view") && books.length) {
    return (
      <ReadingShelf
        guest
        excerpt={clubSlug ? (id) => <GuestExcerpt clubSlug={clubSlug} id={id} /> : undefined}
        books={books.map((item) => ({
          id: item.sessionId,
          book: item.bookTitle,
          author: item.bookAuthor,
          number: item.sessionNumber,
          date: item.date,
          bookImageUrl: item.bookImageUrl,
        }))}
        more={Boolean(page.sessions.nextCursor)}
        position={position}
        onRemember={remember}
        onList={() => setSearchParams({ view: "sessions" })}
        onLoadMore={onLoadMoreSessions}
      />
    );
  }
  return (
    <ArchivePage
      {...page}
      initialSearch={position?.search}
      onShelf={
        books.length
          ? (search) => {
              remember({ selected: position?.selected ?? "", search, top: 0 });
              setSearchParams({});
            }
          : undefined
      }
      initialView={view}
      onViewChange={handleViewChange}
      routePathname={routePathname}
      routeSearch={routeSearch}
      onLoadMoreSessions={onLoadMoreSessions}
      feedbackLockedAction={feedbackLockedAction}
    />
  );
}
