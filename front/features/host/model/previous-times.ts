import type { HostSessionListItem, HostSessionListPage } from "./host-view-types";

export type TimeSource = Pick<HostSessionListItem, "sessionId" | "sessionNumber" | "bookTitle" | "date" | "startTime" | "endTime">;
export type LoadTimes = (cursor?: string) => Promise<{ items: TimeSource[]; nextCursor: string | null }>;

export function previousTimes(page: HostSessionListPage) {
  return {
    items: page.items.filter((item) => item.state === "CLOSED" || item.state === "PUBLISHED")
      .map(({ sessionId, sessionNumber, bookTitle, date, startTime, endTime }) => ({
        sessionId, sessionNumber, bookTitle, date, startTime: startTime.slice(0, 5), endTime: endTime.slice(0, 5),
      })),
    nextCursor: page.nextCursor,
  };
}

export function selectedBook(state: unknown, clubSlug?: string) {
  if (!state || typeof state !== "object" || !("pollBook" in state)) return;
  const value = state.pollBook;
  if (!value || typeof value !== "object" || !("title" in value) || !("author" in value)) return;
  if ((("clubSlug" in value && value.clubSlug) || undefined) !== clubSlug) return;
  if (typeof value.title === "string" && typeof value.author === "string") {
    return { title: value.title.trim(), author: value.author.trim() };
  }
}
