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
  fireEvent.click(screen.getByRole("button", { name: "모임 질문" }));
  expect(screen.getByRole("heading")).toHaveTextContent("마지막 질문");
});

it.each([[2, "다음 질문"], [0, "첫 질문"], [4, "첫 질문"], [1.5, "첫 질문"]])(
  "opens the requested board position %s or falls back to the first question",
  (questionNumber, expected) => {
    render(<QuestionTable session={session} questionNumber={questionNumber} onRespond={vi.fn()} />);
    expect(screen.getByRole("heading")).toHaveTextContent(expected);
  },
);

it("only shows question authors in the lineup", () => {
  const attendee = {
    renderKey: "reader",
    displayName: "참석 독자",
    avatarKey: "third",
    role: "MEMBER",
    rsvpStatus: "GOING",
    attendanceStatus: "UNKNOWN",
    participationStatus: "ACTIVE",
  } as const;
  render(<QuestionTable session={{
    ...session,
    board: { questions: [question] },
    attendees: [
      attendee,
      { ...attendee, renderKey: "writer", displayName: question.authorName, avatarKey: question.avatarKey },
      { ...attendee, renderKey: "absent", displayName: "불참 독자", rsvpStatus: "DECLINED" },
    ],
  }} onRespond={vi.fn()} />);
  expect(screen.getByText(/독자의 질문/)).toBeVisible();
  expect(screen.queryByRole("button", { name: "이전 질문" })).toBeNull();
  expect(screen.queryByRole("button", { name: "다음 질문" })).toBeNull();
  expect(screen.queryByText("참석 독자")).toBeNull();
  expect(screen.queryByRole("button", { name: /참석 독자/ })).toBeNull();
  expect(screen.queryByText("불참 독자")).toBeNull();
});

it("counts questions per author and keeps the complete text on the table", () => {
  const long = "한 문장을 읽고 난 뒤 ".repeat(10) + "어떤 생각이 들었나요?";
  render(<QuestionTable session={{ ...session, board: {
    questions: [...session.board.questions, { ...question, text: long, priority: 3 }],
  } }} onRespond={vi.fn()} />);
  const byline = screen.getByRole("link", { name: "모두의 질문" });
  expect(byline).toHaveTextContent("독자의 질문 1/3");
  fireEvent.click(screen.getByRole("button", { name: "이전 질문" }));
  expect(byline).toHaveTextContent("독자의 질문 3/3");
  expect(screen.getByRole("heading").textContent).toBe(long);
  fireEvent.click(screen.getByRole("button", { name: "이전 질문" }));
  expect(byline.textContent).toBe("다른 독자의 질문");
});

it("distinguishes questions when two authors have the same name, portrait and priority", () => {
  const questions = [question, { ...question, text: "다른 사람의 첫 질문" }];
  render(<QuestionTable session={{ ...session, board: { questions } }} onRespond={vi.fn()} />);
  const first = screen.getByRole("button", { name: "독자 · 질문 1" });
  const second = screen.getByRole("button", { name: "독자 · 질문 2" });
  expect(first).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(second);
  expect(second).toHaveAttribute("aria-pressed", "true");
  expect(first).toHaveAttribute("aria-pressed", "false");
  expect(screen.getByRole("heading")).toHaveTextContent("다른 사람의 첫 질문");
  expect(screen.getByRole("link", { name: "모두의 질문" })).toHaveTextContent("독자의 질문 2");
});

it("follows a selected question through reordering without falling through to a replacement", () => {
  const show = (questions: typeof session.board.questions) => (
    <QuestionTable session={{ ...session, board: { questions } }} onRespond={vi.fn()} />
  );
  const { rerender } = render(show(session.board.questions));
  fireEvent.click(screen.getByRole("button", { name: "다음 질문" }));
  rerender(show([{ ...session.board.questions[1], priority: 1 }, question]));
  expect(screen.getByRole("heading")).toHaveTextContent("다음 질문");
  rerender(show([question]));
  expect(screen.getByRole("heading")).toHaveTextContent("선택한 질문을 찾을 수 없어요.");
  expect(screen.getByRole("link", { name: "모임 질문에서 다시 고르기" })).toHaveAttribute("href", "/app/session/current?panel=board");
});

it("links the exact question without putting the text or the author in the address", () => {
  const linked = {
    ...session, sessionId: "meeting",
    board: { questions: [{ ...question, questionId: "left" }, { ...question, questionId: "right" }] },
  };
  render(<QuestionTable session={linked} onRespond={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "다음 질문" }));
  expect(screen.getByRole("link", { name: "모두의 질문" })).toHaveAttribute(
    "href", "/app/session/current?panel=board&session=meeting&qid=right",
  );
});

it("prioritizes the private draft over attendance and counts only registered questions", () => {
  render(<QuestionTable session={session} draftHint={{ kind: "questions" }} onRespond={vi.fn()} />);
  expect(screen.getByRole("link", { name: "질문 이어 쓰기" })).toHaveAttribute("href", "/app/session/current?panel=write");
  expect(screen.getByText("등록 0 / 2개")).toBeVisible();
  expect(screen.getByText("나만 보는 초안")).toBeVisible();
});

it("puts the attendance response first until the member answers", () => {
  const { container, rerender } = render(<QuestionTable session={session} onRespond={vi.fn()} />);
  const end = () => container.querySelector(".nr-table-end");
  expect(end()).toHaveAttribute("data-respond", "true");
  expect(screen.getByRole("button", { name: "참석 응답" })).toHaveTextContent("참석 응답");
  expect(screen.getByRole("link", { name: "질문 쓰기" })).toHaveAttribute("href", "/app/session/current?panel=write");
  rerender(<QuestionTable session={{ ...session, myRsvpStatus: "GOING", myCheckin: { readingProgress: 40 } }} onRespond={vi.fn()} />);
  expect(end()).not.toHaveAttribute("data-respond", "true");
  expect(screen.getByRole("link", { name: "첫 질문 쓰기" })).toBeVisible();
});

it("shows participants when questions are due and whether that time has passed", () => {
  const show = (questionDeadlineAt: string, participating = true) => (
    <QuestionTable session={{ ...session, questionDeadlineAt }} participating={participating} onRespond={vi.fn()} />
  );
  const { rerender } = render(show("2999-12-14T14:59:00Z"));
  expect(screen.getByText("질문 마감 · 12월 14일 오후 11시 59분")).toBeVisible();
  rerender(show("2020-12-14T14:59:00Z"));
  expect(screen.getByText("질문 마감 지남 · 12월 14일 오후 11시 59분")).toBeVisible();
  expect(screen.getByRole("link", { name: "질문 쓰기" })).toBeVisible();
  rerender(show("invalid"));
  expect(screen.queryByText(/질문 마감/)).toBeNull();
  rerender(show("2999-12-14T14:59:00Z", false));
  expect(screen.queryByText(/질문 마감/)).toBeNull();
});

it("does not ask a member who declined for the first question", () => {
  const empty = { ...session, board: { questions: [] } };
  const { rerender } = render(<QuestionTable session={{ ...empty, myRsvpStatus: "MAYBE" }} onRespond={vi.fn()} />);
  expect(screen.getByText("이 책의 첫 질문을 남겨 주세요.")).toBeVisible();
  rerender(<QuestionTable session={{ ...empty, myRsvpStatus: "DECLINED" }} onRespond={vi.fn()} />);
  expect(screen.queryByText("이 책의 첫 질문을 남겨 주세요.")).toBeNull();
  expect(screen.getByText("아직 함께 남긴 질문이 없어요.")).toBeVisible();
  expect(screen.getByRole("link", { name: "모임 질문 읽기" })).toHaveAttribute("href", "/app/session/current?panel=board");
});

it("does not expose drafts, response controls or personal writing links outside the participant list", () => {
  render(<QuestionTable session={session} participating={false} draftHint={{ kind: "questions" }} onRespond={vi.fn()} />);
  expect(screen.queryByText(/이어 쓰기|질문 쓰기|내 질문/)).toBeNull();
  expect(screen.queryByRole("button", { name: "참석 응답" })).toBeNull();
  expect(screen.getByText(/이번 모임에 참여한 독자만/)).toBeVisible();
});
