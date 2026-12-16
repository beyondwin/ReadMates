import { describe, expect, it } from "vitest";
import { findRecords, initialFilters } from "./reading-search";
import type { ReadingBook } from "./reading-year";

const entry: ReadingBook = {
  sessionId: "a",
  date: "2025-12-31",
  number: 2,
  title: "The Snow",
  author: "봄날",
  image: null,
  open: false,
  participating: true,
  attended: true,
  progress: 100,
  questions: ["눈 소식이 있나요?", "추위는 언제 끝날까요?"],
  line: "새하얀 날",
  review: "눈이 쏟아집니다.".repeat(60) + "마지막 구절",
  passages: [{ id: "p", text: "지붕 위 고양이", page: 2, revision: 1 }],
};
const records = [entry, { ...entry, sessionId: "b", date: "2026-01-01" }];

describe("책으로 보기", () => {
  it.each([
    ["  theSNOW ", "제목", "The Snow"],
    ["봄 날", "저자", "봄날"],
    ["추위는", "질문", "추위는 언제 끝날까요?"],
    ["지붕위", "밑줄", "지붕 위 고양이"],
    ["새하얀", "한줄평", "새하얀 날"],
    ["마지막구절", "서평", "마지막 구절"],
  ])("matches %s and previews the actual source", (keyword, kind, fragment) => {
    const result = findRecords(records, { ...initialFilters, keyword });
    expect(result).toHaveLength(2);
    expect(result[0].preview).toContain(kind);
    expect(result[0].preview).toContain(fragment);
    expect(result[0].preview.length).toBeLessThan(130);
  });
  it("combines year, category and search without matching a different kind of text", () => {
    const filter = { ...initialFilters, year: "2026", kind: "밑줄" };
    expect(findRecords(records, filter).map((match) => match.book.sessionId)).toEqual(["b"]);
    expect(findRecords(records, { ...filter, keyword: "추위" })).toEqual([]);
    expect(findRecords(records, { ...filter, keyword: "봄날" })).toHaveLength(1);
    expect(findRecords([{ ...entry, passages: [] }], { ...filter, year: "" })).toEqual([]);
  });
  it("uses personal writing, then attendance or progress for the initial preview", () => {
    const blank = { ...entry, questions: [], passages: [], line: null, review: null };
    const result = findRecords(
      [entry, blank, { ...blank, attended: false }, { ...blank, line: "한 줄" }],
      initialFilters,
    );
    expect(result.map((row) => row.preview)).toEqual(["눈 소식이 있나요?", "출석", "읽기 100%", "한 줄"]);
  });
});
