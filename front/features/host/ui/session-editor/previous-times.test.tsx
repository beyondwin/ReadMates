import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PreviousTimes } from "./previous-times";
import type { LoadTimes } from "../../model/previous-times";

afterEach(cleanup);
const open = () => fireEvent.click(screen.getByRole("button", { name: "지난 모임 시간 가져오기" }));
const times = { sessionId: "past", sessionNumber: 2, bookTitle: "이방인", date: "2026-04-15", startTime: "19:15", endTime: "21:00" };

it("allows retry after a failed lookup and reads the prior page without changing the form", async () => {
  const load = vi.fn<LoadTimes>().mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ items: [], nextCursor: "more" }).mockResolvedValueOnce({ items: [times], nextCursor: null });
  const apply = vi.fn();
  render(<PreviousTimes load={load} apply={apply} start="" end="" />);
  open();
  expect(await screen.findByRole("alert")).toHaveTextContent("직접 입력");
  fireEvent.click(screen.getByRole("button", { name: "다시 확인" }));
  fireEvent.click(await screen.findByRole("button", { name: "이전 모임 더 보기" }));
  fireEvent.click(await screen.findByRole("button", { name: /이방인/ }));
  expect(load).toHaveBeenLastCalledWith("more");
  expect(apply).not.toHaveBeenCalled();
  open();
  expect(screen.queryByText("시간만 적용")).toBeNull();
  open();
  expect(load).toHaveBeenCalledTimes(3);
  fireEvent.click(screen.getByRole("button", { name: /이방인/ }));
  fireEvent.click(screen.getByRole("button", { name: "시간만 적용" }));
  expect(apply).toHaveBeenCalledWith(times);
});

it("keeps manual input available when there are no previous sessions", async () => {
  render(<PreviousTimes load={async () => ({ items: [], nextCursor: null })} apply={vi.fn()} start="19:00" end="20:00" />);
  open();
  expect(await screen.findByText("아직 마친 모임이 없어요.")).toBeVisible();
  expect(screen.queryByText("시간만 적용")).toBeNull();
});
