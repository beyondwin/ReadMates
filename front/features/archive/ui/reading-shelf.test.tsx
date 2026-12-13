import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ReadingShelf } from "./reading-shelf";

afterEach(cleanup);

it("searches only loaded books and opens the selected spine", () => {
  const book = { id: "a", number: 1, date: "2026-03-01", book: "첫 책", author: "가", bookImageUrl: null };
  render(
    <ReadingShelf
      books={[book, { ...book, id: "b", book: "두 번째", author: "나" }]}
      more
      onList={vi.fn()}
      onRemember={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "두 번째" }));
  expect(screen.getByRole("link", { name: "기록 열기" })).toHaveAttribute("href", "/app/sessions/b");
  expect(screen.queryByRole("searchbox")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "검색" }));
  expect(screen.getByRole("searchbox")).toHaveFocus();
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "가" } });
  expect(screen.getByRole("link", { name: "기록 열기" })).toHaveAttribute("href", "/app/sessions/a");
  expect(screen.getByText(/불러온/)).toBeVisible();
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "없는 책" } });
  expect(screen.queryByRole("link", { name: "기록 열기" })).toBeNull();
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
  render(<ReadingShelf books={books} more={false} onList={vi.fn()} onRemember={vi.fn()} />);
  expect(screen.getByRole("button", { name: "이전 책" })).toBeDisabled();
  for (let i = 1; i < 12; i++) fireEvent.click(screen.getByRole("button", { name: "다음 책" }));
  expect(screen.getByRole("button", { name: "다음 책" })).toBeDisabled();
  expect(screen.getByText("12 / 12")).toBeVisible();
  expect(screen.getByRole("link", { name: "기록 열기" })).toHaveAttribute("href", "/app/sessions/11");
  fireEvent.click(screen.getByRole("button", { name: "이전 책" }));
  expect(screen.getByText("11 / 12")).toBeVisible();
});
