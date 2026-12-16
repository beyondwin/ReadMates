import { describe, expect, it } from "vitest";
import type { ReadingBook } from "../api/personal-reading-contracts";
import { insertPassage, readingFile, readingYears } from "./reading-year";

const passage = { id: "p", text: "내 문장", page: 29, revision: 4 };
const sample: ReadingBook = {
  sessionId: "private-id",
  date: "2026-01-01",
  number: 4,
  title: "눈",
  author: "봄",
  image: null,
  open: false,
  participating: true,
  attended: true,
  progress: 100,
  line: "내 한줄평",
  review: null,
  questions: ["왜?"],
  passages: [passage],
};
describe("독서 기록", () => {
  it("열린 회차와 출석이나 기록이 없는 회차를 빼고 모임 날짜로 결산한다", () => {
    const years = readingYears([
      sample,
      { ...sample, date: "2025-12-31", progress: 99 },
      { ...sample, open: true },
      { ...sample, attended: false, progress: null, line: null, questions: [], passages: [] },
    ]);
    expect(years.map((y) => [y.year, y.finished, y.questions, y.passages])).toEqual([
      ["2026", 1, 1, 1],
      ["2025", 0, 1, 1],
    ]);
    expect(readingYears([])).toEqual([]);
  });
  it("기존 질문을 덮어쓰지 않고 첫 빈 칸만 채운다", () => {
    const draft = ["내 초안", " ", "세 번째 질문"];
    const result = insertPassage(draft, passage, 3);
    expect(result?.next).toEqual(["내 초안", "“내 문장” (29쪽)\n", "세 번째 질문"]);
    expect(draft[1]).toBe(" ");
    expect(insertPassage(["하나", "둘"], passage, 2)).toBeNull();
  });
  it("파일에는 글과 쪽수를 넣고 내부 키와 버전은 제외한다", () => {
    const file = readingFile([{ ...sample, questionEntries: [{ questionId: "stable-id", body: "왜?" }] }]);
    expect(file).not.toMatch(/private-id|revision|questionEntries|stable-id/);
    expect(JSON.parse(file)[0].passages).toEqual([{ text: "내 문장", page: 29 }]);
  });
});
