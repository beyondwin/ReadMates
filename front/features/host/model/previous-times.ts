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
    const book = { title: value.title.trim(), author: value.author.trim() };
    if (!("pollId" in value)) return book;
    if (typeof value.pollId !== "string" || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value.pollId)) return;
    const date = "readingDate" in value && typeof value.readingDate === "string" ? value.readingDate : "";
    const readingDate = /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date))
      && new Date(date).toISOString().slice(0, 10) === date ? date : undefined;
    return { ...book, pollId: value.pollId, readingDate };
  }
}

const seoulDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
});

export function nextMeetingDates(sourceDate: string, now = new Date()): string[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sourceDate) || !Number.isFinite(now.getTime())) return [];
  const source = new Date(sourceDate);
  if (!Number.isFinite(source.getTime()) || source.toISOString().slice(0, 10) !== sourceDate) return [];
  const parts = seoulDay.formatToParts(now);
  const part = (type: "year" | "month" | "day") => Number(parts.find(value => value.type === type)?.value);
  const today = new Date(Date.UTC(part("year"), part("month") - 1, part("day")));
  const cursor = today > source ? today : new Date(source);
  const offset = (source.getUTCDay() - cursor.getUTCDay() + 7) % 7 || 7;
  cursor.setUTCDate(cursor.getUTCDate() + offset);
  const dates = [];
  for (let week = 0; week < 4 && cursor.getUTCFullYear() <= 9999; week++) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 7);
  }
  return dates;
}

export function scheduleDateLabel(date: string) {
  const day = new Date(date);
  return Number.isFinite(day.getTime())
    ? day.getUTCFullYear() + "년 " + (day.getUTCMonth() + 1) + "월 " + day.getUTCDate() + "일 (" + "일월화수목금토"[day.getUTCDay()] + ")"
    : "날짜 미정";
}
