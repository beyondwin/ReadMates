import { expect, test } from "vitest";
import { canSelect, choiceChange, validatedBooks } from "./ballot";

test("repeating a choice cancels only that vote", () => {
  expect(choiceChange(1, 1)).toBeNull();
  expect(choiceChange(1, 2)).toBe(2);
  expect(choiceChange(null, 1)).toBe(1);
});

test("a tied or empty result needs a host choice, a lower ranked book needs a reason", () => {
  expect(canSelect([0, 0], null, "")).toBe(false);
  expect(canSelect([2, 2], 2, "")).toBe(true);
  expect(canSelect([0, 3], 1, "  ")).toBe(false);
  expect(canSelect([0, 3], 1, "도서관에서 빌릴 수 있어요")).toBe(true);
  expect(canSelect([0, 3], 3, "이유")).toBe(false);
});

test("titles are normalized before duplicate checks", () => {
  expect(
    validatedBooks([
      { title: " 책 ", author: "글" },
      { title: "책", author: "글" },
    ]),
  ).toBeNull();
});

test("candidate identity ignores width, case, spacing, and composition, but keeps authors distinct", () => {
  const title = "Ａ  책";
  const initial = { title, author: "김  하늘" };
  expect(validatedBooks([initial, { title: "a책", author: "김하늘".normalize("NFD") }])).toBeNull();
  expect(validatedBooks([initial, { title: "A 책", author: " 다른 작가 " }])).toEqual([
    { title: "Ａ 책", author: "김 하늘" },
    { title: "A 책", author: "다른 작가" },
  ]);
  for (const value of [" ".repeat(30), "글".repeat(256), "제\u0000목"]) {
    expect(validatedBooks([initial, { title: value, author: "글" }])).toBeNull();
    expect(validatedBooks([initial, { title, author: value }])).toBeNull();
  }
});
