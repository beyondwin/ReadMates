import { expect, it } from "vitest";
import { readQuestionPage, withQuestionPage } from "./question-page";

it("keeps multiline questions and parentheses when editing a page reference", () => {
  const text = "한 사람의 선택 (첫 장)\n결말을 바꿀 수 있었을까요?";
  const question = withQuestionPage(text, "42");
  expect(question).toBe(text + " (42쪽)");
  expect(readQuestionPage(question)).toEqual({ text, page: "42" });
  expect(withQuestionPage(readQuestionPage(question).text, "")).toBe(text);
});

it("does not create a question from a page number alone", () => {
  expect(withQuestionPage("  ", "9")).toBe("  ");
});

it.each(["(12쪽)", "본문 (0쪽)", "이 대목 (8쪽) 뒤에는?", "인용 (상권)"])(
  "leaves other parentheses untouched in %s",
  (text) => expect(readQuestionPage(text)).toEqual({ text, page: "" }),
);
