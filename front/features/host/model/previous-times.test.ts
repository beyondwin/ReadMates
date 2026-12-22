import { describe, expect, it } from "vitest";
import { nextMeetingDates, previousTimes, scheduleDateLabel, selectedBook } from "./previous-times";
import type { HostSessionListItem } from "./host-view-types";

describe("previous meeting times", () => {
  it("only offers closed or published meetings and never forwards other meeting settings", () => {
    const item: HostSessionListItem = { sessionId: "first", sessionNumber: 7, title: "일곱 번째 모임", bookTitle: "이방인",
      bookAuthor: "알베르 카뮈", bookImageUrl: null, date: "2026-04-15", startTime: "19:15:00", endTime: "21:00:00",
      locationLabel: "지난 회의실", state: "CLOSED", visibility: "MEMBER" };
    const page = previousTimes({ items: [item, { ...item, state: "OPEN" }, { ...item, state: "DRAFT" },
      { ...item, sessionId: "second", state: "PUBLISHED" }], nextCursor: "previous" });
    const projection = { sessionId: "first", sessionNumber: 7, bookTitle: "이방인", date: "2026-04-15", startTime: "19:15", endTime: "21:00" };
    expect(page).toEqual({ items: [projection, { ...projection, sessionId: "second" }], nextCursor: "previous" });
  });

  it("keeps a valid scoped poll id and rejects invalid dates and identifiers", () => {
    const pollId = "11111111-1111-1111-1111-111111111111";
    const book = { title: "이방인", author: "카뮈", clubSlug: "sai", pollId, readingDate: "2028-02-29" };
    expect(selectedBook({ pollBook: book }, "sai")).toMatchObject({ pollId, readingDate: "2028-02-29" });
    expect(selectedBook({ pollBook: book }, "other")).toBeUndefined();
    expect(selectedBook({ pollBook: { ...book, pollId: "../new" } }, "sai")).toBeUndefined();
    expect(selectedBook({ pollBook: { ...book, readingDate: "2027-02-29" } }, "sai"))
      .toEqual({ title: "이방인", author: "카뮈", pollId, readingDate: undefined });
  });

  it("only carries the winning book to the club that held the poll", () => {
    const book = { title: " 이방인 ", author: " 알베르 카뮈 ", locationLabel: "지난 회의실" };
    expect(selectedBook({ pollBook: book })).toEqual({ title: "이방인", author: "알베르 카뮈" });
    expect(selectedBook({ pollBook: { ...book, clubSlug: "sai" } }, "sai")).toEqual({ title: "이방인", author: "알베르 카뮈" });
    for (const state of [null, "x", {}, { pollBook: null }, { pollBook: 1 }, { pollBook: {} },
      { pollBook: { title: "책" } }, { pollBook: { ...book, clubSlug: "other" } },
      { pollBook: { ...book, clubSlug: "sai", author: 12 } }, { pollBook: { ...book, clubSlug: "sai", title: {} } },
      { pollBook: book }]) {
      expect(selectedBook(state, "sai")).toBeUndefined();
    }
  });
});

describe("calendar suggestions for a meeting on the same weekday", () => {
  it("uses midnight in Korea even when the browser is on the previous calendar day", () => {
    const source = "2024-02-22";
    expect(nextMeetingDates(source, new Date("2024-02-28T14:59:59Z"))).toEqual([
      "2024-02-29", "2024-03-07", "2024-03-14", "2024-03-21",
    ]);
    expect(nextMeetingDates(source, new Date("2024-02-28T15:00:00Z"))[0]).toBe("2024-03-07");
    expect(scheduleDateLabel("2024-02-29")).toBe("2024년 2월 29일 (목)");
  });

  it("starts after the original session, skips impossible dates and stays in range", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    expect(nextMeetingDates("2026-12-28", now)[0]).toBe("2027-01-04");
    for (const date of ["", "2026-02-29", "2026-14-01", "9999-12-31"]) {
      expect(nextMeetingDates(date, now)).toEqual([]);
    }
  });
});
