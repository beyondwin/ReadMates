import { describe, expect, it } from "vitest";
import { previousTimes, selectedBook } from "./previous-times";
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
