import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ReadingShelf } from "./reading-shelf";

afterEach(cleanup);

it("searches only loaded books and opens the selected spine", () => {
  const book = { id: "a", number: 1, date: "2026-03-01", book: "첫 책", author: "가", bookImageUrl: null };
  render(
    <ReadingShelf
      books={[book, { ...book, id: "b", book: "두 번째", author: "나", summaryExcerpt: "선택한 책의 기록." }]}
      more
      onList={vi.fn()}
      onRemember={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "두 번째" }));
  expect(screen.getByRole("link", { name: "기록 읽기" })).toHaveAttribute("href", "/app/sessions/b");
  expect(screen.getByText("선택한 책의 기록.")).toBeVisible();
  expect(screen.queryByRole("searchbox")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "검색" }));
  expect(screen.getByRole("searchbox")).toHaveFocus();
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "가" } });
  expect(screen.getByRole("link", { name: "기록 읽기" })).toHaveAttribute("href", "/app/sessions/a");
  expect(screen.queryByText("선택한 책의 기록.")).toBeNull();
  expect(screen.getByText(/불러온/)).toBeVisible();
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "없는 책" } });
  expect(screen.queryByRole("link", { name: "기록 읽기" })).toBeNull();
  fireEvent.keyDown(screen.getByRole("searchbox"), {key:"Escape"});
  expect(screen.getByRole("button", {name:"검색"})).toHaveFocus();
  expect(screen.getByRole("button", {name:"두 번째"})).toHaveAttribute("aria-pressed","true");
});

it("reaches all twelve books and keeps the selected record in the active shelf", () => {
  const books = Array.from({ length: 12 }, (_, i) => ({
    id: String(i),
    number: 12 - i,
    date: "2026-10-29",
    book: "책 " + i,
    author: "독자",
    bookImageUrl: null,
  }));
  const onRemember = vi.fn();
  const props = { books: books.map(book => ({ ...book, readableFeedback: book.id === "11" })),
    more: false, onList: vi.fn(), onRemember, canReadFeedback: true };
  const { rerender } = render(<ReadingShelf {...props} />);
  expect(screen.queryByRole("link", { name: "AI 피드백" })).toBeNull();
  for (let i = 0; i < 11; i++) {
    fireEvent.keyDown(screen.getByRole("button", { name: "책 " + i }), { key: "ArrowRight" });
  }
  expect(screen.getByRole("button", { name: "책 11" })).toHaveFocus();
  expect(screen.getByRole("link", { name: "기록 읽기" })).toHaveAttribute("href", "/app/sessions/11");
  const feedback = screen.getByRole("link", { name: "AI 피드백" });
  expect(feedback).toHaveAttribute("href", "/app/feedback/11");
  feedback.addEventListener("click", event => event.preventDefault());
  fireEvent.click(feedback);
  expect(onRemember).toHaveBeenCalledWith(expect.objectContaining({ selected: "11" }));
  rerender(<ReadingShelf {...props} canReadFeedback={false} guest />);
  expect(screen.queryByRole("link", { name: "AI 피드백" })).toBeNull();
  expect(screen.getByRole("link", { name: "피드백 모아보기" })).toHaveAttribute("href", "/app/archive?view=report");
});
