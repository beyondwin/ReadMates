import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { QuestionTable } from "./question-table";
import { PlainMemberHomeLink } from "./member-home-link";

afterEach(cleanup);
const question = {
  authorName: "독자",
  authorShortName: "독",
  avatarKey: "first",
  text: "첫 질문",
  priority: 1,
  draftThought: null,
};
const session = {
  bookTitle: "테스트",
  date: "2026-01-01",
  startTime: "20:00",
  myRsvpStatus: "NO_RESPONSE" as const,
  myOneLineReview: null,
  myQuestions: [],
  board: {
    questions: [
      question,
      { ...question, priority: 2, text: "다음 질문" },
      { ...question, authorName: "다른 독자", avatarKey: "second", text: "마지막 질문" },
    ],
  },
};

it("cycles a reader's questions and moves between readers with arrow keys", () => {
  render(<QuestionTable session={session} linesPanel={<h1>모두의 한줄평</h1>} Link={PlainMemberHomeLink} onRespond={vi.fn()} />);
  expect(screen.getByRole("heading")).toHaveTextContent("첫 질문");
  fireEvent.click(screen.getByRole("button", { name: "독자" }));
  expect(screen.getByRole("heading")).toHaveTextContent("다음 질문");
  fireEvent.keyDown(screen.getByRole("button", { name: "독자" }), { key: "ArrowRight" });
  expect(screen.getByRole("heading")).toHaveTextContent("마지막 질문");
  fireEvent.click(screen.getByRole("button", { name: "한줄평" }));
  expect(screen.getByText("모두의 한줄평")).toBeVisible();
  expect(screen.queryByText("마지막 질문")).toBeNull();
});
