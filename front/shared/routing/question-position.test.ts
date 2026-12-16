import { describe, expect, it } from "vitest";
import { findQuestion, positionOf, requestedQuestion } from "./question-position";

const first = { text: "어떤 이야기일까요?", authorName: "독자", avatarKey: "reader", priority: 1 };
const other = { ...first, text: "다른 질문", priority: 2 };

describe("question positions", () => {
  it("uses the original author and text even after the priority changes", () => {
    const saved = positionOf([first, other], 1);
    expect(findQuestion([{ ...other, priority: 1 }, first], saved)).toBe(0);
    expect(findQuestion([first, { ...other, authorName: "다른 독자" }], saved)).toBe(-1);
    expect(findQuestion([], saved)).toBe(-1);
  });

  it("never guesses when duplicate matching questions exist before or after a refresh", () => {
    expect(findQuestion([first], positionOf([first, first], 0))).toBe(-1);
    expect(findQuestion([first, first], positionOf([first], 0))).toBe(-1);
  });
});

describe("stable question links", () => {
  const left = { ...first, questionId: "left" };
  const right = { ...first, questionId: "right" };

  it("preserves only the selected id through edits, reordering and a duplicate author", () => {
    const saved = positionOf([left, right], 1);
    expect(saved).toEqual({ questionId: "right" });
    expect(findQuestion([{ ...right, text: "고친 질문" }, left], saved)).toBe(0);
    expect(findQuestion([left], saved)).toBe(-1);
    expect(findQuestion([right, right], saved)).toBe(-1);
    expect(findQuestion([first], saved)).toBe(-1);
  });
});

it("treats wrong-session, empty, repeated or unscoped ids as missing even with a legacy number", () => {
  const questions = [{ ...first, questionId: "same" }];
  expect(requestedQuestion("?question=1", "meeting")).toBeUndefined();
  expect(findQuestion(questions, requestedQuestion("?session=meeting&qid=same", "meeting")!)).toBe(0);
  for (const search of [
    "?qid=same", "?session=other&qid=same&question=1", "?session=meeting&qid=",
    "?session=meeting&qid=same&qid=other", "?session=meeting&session=other&qid=same",
  ]) {
    expect(findQuestion(questions, requestedQuestion(search, "meeting")!)).toBe(-1);
  }
});
