import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { ReadingBooks } from "./reading-books";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ReaderClubName } from "@/shared/ui/reader-club";
import type { ReadingBook } from "../model/reading-year";
import { ReadingDesk } from "./reading-desk";

function renderDesk(books: ReadingBook[], view: string | null) {
  const onSelect = vi.fn();
  render(
    <ReaderClubName.Provider value="저녁 독서회">
      <ReadingDesk
        books={books}
        view={view}
        selected={null}
        year={null}
        onSelect={onSelect}
        onChange={vi.fn()}
        onTransfer={vi.fn()}
        busy={false}
        onDownload={vi.fn()}
        message=""
      />
    </ReaderClubName.Provider>,
  );
  return onSelect;
}

describe("ReadingDesk", () => {
  it("keeps the empty shelf actionable without offering an empty export", () => {
    renderDesk([], null);
    expect(screen.queryByRole("button", { name: "내 기록 내려받기" })).toBeNull();
    expect(screen.getByRole("link", { name: "이번 모임으로" })).toHaveAttribute(
      "href",
      "/app/session/current",
    );
  });

  it("identifies the club and keeps year selection separate from book selection", async () => {
    const book: ReadingBook = {
      sessionId: "a",
      number: 1,
      date: "2025-03-01",
      title: "첫 책",
      author: "작가",
      image: null,
      open: false,
      attended: true,
      participating: true,
      progress: 100,
      line: null,
      review: null,
      questions: [],
      passages: [],
    };
    const onSelect = renderDesk([book, { ...book, sessionId: "b", date: "2026-03-01" }], "year");
    expect(screen.getByText(/저녁 독서회/)).toBeVisible();
    const years = screen.getByRole("combobox", { name: "연간 결산 연도" });
    expect(years).toHaveValue("2026");
    await userEvent.setup().selectOptions(years, "2025");
    expect(onSelect).toHaveBeenCalledWith({ view: "year", year: "2025" });
  });
});

const volume: ReadingBook = {
  sessionId: "spring",
  number: 4,
  date: "2026-03-04",
  title: "봄의 편지",
  author: "지은이",
  image: null,
  open: false,
  attended: true,
  participating: true,
  progress: null,
  line: null,
  review: null,
  questions: [],
  passages: [],
};

it("keeps a reread separate and opens all writing for that meeting only", async () => {
  const user = userEvent.setup();
  renderDesk(
    [
      volume,
      {
        ...volume,
        date: "2026-04-01",
        number: 5,
        sessionId: "later",
        open: true,
        questions: ["누가 먼저 썼을까요?", "답장은 언제 올까요?"],
        line: "짧은 소감",
        review: "긴 서평",
        passages: [{ id: "p", revision: 1, page: 32, text: "바람이 불었다." }],
      },
      { ...volume, sessionId: "none", attended: false },
    ],
    "books",
  );
  const rows = screen.getAllByRole("button", { name: /봄의 편지/ });
  expect(rows).toHaveLength(2);
  expect(rows[0]).toHaveTextContent("누가 먼저 썼을까요?");
  expect(rows[0]).not.toHaveTextContent("짧은 소감");
  expect(rows[1]).toHaveTextContent("출석");
  expect(screen.queryByText("긴 서평")).toBeNull();
  await user.click(rows[0]);
  expect(rows[0]).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByText("답장은 언제 올까요?")).toBeVisible();
  expect(screen.getByText("바람이 불었다.")).toBeVisible();
  expect(screen.getByText("짧은 소감")).toBeVisible();
  expect(screen.getByText("긴 서평")).toBeVisible();
  expect(screen.getByRole("link", { name: /내 밑줄/ })).toHaveAttribute(
    "href",
    "/app/me/reading?book=later",
  );
  await user.click(rows[0]);
  expect(rows[0]).toHaveFocus();
  expect(screen.queryByText("긴 서평")).toBeNull();
});

it("offers no invented history on a new shelf", () => {
  renderDesk([], "books");
  expect(screen.getByText("아직 기록을 남긴 책이 없어요.")).toBeVisible();
  expect(screen.getByRole("link", { name: "내 기록" })).toHaveAttribute("href", "/app/me/records");
});

it("searches all recordings, resets page size and restores keyboard focus", async () => {
  const user = userEvent.setup();
  renderDesk(
    Array.from({ length: 26 }, (_, index) => ({
      ...volume,
      number: index + 1,
      sessionId: String(index),
      title: "기록 " + index,
      date: index === 0 ? "2025-12-31" : volume.date,
      questions: index === 0 ? ["처음 남긴 질문"] : [],
    })),
    "books",
  );
  expect(screen.getAllByRole("button", { name: /기록 \d/ })).toHaveLength(24);
  await user.click(screen.getByRole("button", { name: /기록 더 보기/ }));
  expect(screen.getAllByRole("button", { name: /기록 \d/ })).toHaveLength(26);
  await user.selectOptions(screen.getByRole("combobox", { name: "모임 연도" }), "2025");
  await user.selectOptions(screen.getByRole("combobox", { name: "기록 종류" }), "질문");
  const input = screen.getByRole("searchbox");
  await user.type(input, "처음");
  expect(screen.getByText(/질문 · 처음/)).toBeVisible();
  const row = screen.getByRole("button", { name: /기록 0/ });
  row.focus();
  await user.keyboard("{Enter}");
  expect(row).toHaveAttribute("aria-expanded", "true");
  await user.keyboard("{Escape}");
  expect(row).toHaveAttribute("aria-expanded", "false");
  expect(row).toHaveFocus();
  await user.type(input, "없음");
  expect(screen.getByText("검색 결과가 없어요.")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "검색 지우기" }));
  expect(input).toHaveFocus();
  expect(input).toHaveValue("");
  expect(screen.getAllByRole("button", { name: /기록 \d/ })).toHaveLength(24);
});

it("returns to the exact original question link with the search, filters and book open", async () => {
  const user = userEvent.setup();
  const onRemember = vi.fn();
  const item = { ...volume, questions: ["왜?", "왜?"], questionEntries: [
    { questionId: "first", body: "왜?" }, { questionId: "second", body: "왜?" },
  ] };
  const { unmount } = render(<MemoryRouter><ReadingBooks books={[item]} onRemember={onRemember} /></MemoryRouter>);
  await user.type(screen.getByRole("searchbox"), "왜");
  await user.selectOptions(screen.getByLabelText("기록 종류"), "질문");
  await user.selectOptions(screen.getByLabelText("모임 연도"), "2026");
  await user.click(screen.getByRole("button", { name: /봄의 편지/ }));
  const links = screen.getAllByRole("link", { name: /질문 원문/ });
  expect(links[1]).toHaveAttribute("href", "/app/sessions/spring?session=spring&qid=second");
  await user.click(links[1]);
  unmount();
  render(<ReadingBooks books={[item]} position={onRemember.mock.calls[0][0]} />);
  expect(screen.getByRole("searchbox")).toHaveValue("왜");
  expect(screen.getByLabelText("기록 종류")).toHaveValue("질문");
  expect(screen.getByLabelText("모임 연도")).toHaveValue("2026");
  expect(screen.getByRole("button", { name: /봄의 편지/ })).toHaveAttribute("aria-expanded", "true");
  await waitFor(() => expect(screen.getAllByRole("link", { name: /질문 원문/ })[1]).toHaveFocus());
});

it("does not infer missing or duplicate IDs from question text or index", async () => {
  const user = userEvent.setup();
  const repeated = { questionId: "same", body: "공통 질문" };
  render(<ReadingBooks books={[{ ...volume, questions: ["공통 질문", "공통 질문"], questionEntries: [repeated, repeated] }]} />);
  await user.click(screen.getByRole("button", { name: /봄의 편지/ }));
  expect(screen.queryByRole("link", { name: /질문 원문/ })).toBeNull();
});

it("uses the existing board for the open meeting and keeps legacy writing readable without guessing", async () => {
  const user = userEvent.setup();
  const question = { questionId: "original", body: "질문 내용" };
  const item = { ...volume, questions: [question.body], open: true };
  const { rerender } = render(<ReadingBooks books={[item]} />);
  await user.click(screen.getByRole("button", { name: /봄의 편지/ }));
  expect(screen.getByText(question.body)).toBeVisible();
  expect(screen.queryByRole("link", { name: /질문 원문/ })).toBeNull();
  rerender(<ReadingBooks books={[{ ...item, questionEntries: [question] }]} />);
  expect(screen.getByRole("link", { name: /질문 원문/ })).toHaveAttribute(
    "href", "/app/session/current?panel=board&session=spring&qid=original",
  );
});
