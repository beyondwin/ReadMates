import { ReadingShelf, type ShelfPosition } from "@/features/archive/ui/reading-shelf";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { useSearchParams } from "react-router";
import { archiveExcerpt, archiveViewFromSearchParam, type ArchiveView } from "@/features/archive/model/archive-model";
import { guestArchiveReadView } from "@/features/archive/model/archive-read-view";
import ArchivePage from "@/features/archive/ui/archive-page";
import type { GuestArchiveContentProps } from "@/features/guest-browse/route/guest-scoped-app-route";

export function GuestArchiveContent({
  data,
  routePathname,
  routeSearch,
  feedbackLockedAction,
  onLoadMoreSessions,
}: GuestArchiveContentProps) {
  const client = useQueryClient();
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
        books={books.map((item) => ({
          id: item.sessionId,
          book: item.bookTitle,
          author: item.bookAuthor,
          number: item.sessionNumber,
          date: item.date,
          bookImageUrl: item.bookImageUrl,
          summaryExcerpt: archiveExcerpt(item.summaryExcerpt),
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
      onSearch={(search) => remember({ selected: position?.selected ?? "", search, top: 0 })}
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
