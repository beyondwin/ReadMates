import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PreviousTimes } from "./previous-times";
import type { LoadTimes } from "../../model/previous-times";

afterEach(cleanup);
const open = () => fireEvent.click(screen.getByRole("button", { name: "지난 모임 일정 가져오기" }));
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

it("previews a new deadline without overwriting the host's date until confirmed", async () => {
  const apply = vi.fn();
  const reference = { ...times, date: "2099-12-23" };
  render(<PreviousTimes load={async () => ({ items: [reference], nextCursor: null })}
    apply={apply} start="19:00" end="20:00" date="2099-12-31" />);
  open();
  fireEvent.click(await screen.findByRole("button", { name: /이방인/ }));
  const suggestion = screen.getByRole("radio", { name: /2100년 1월 6일/ });
  expect(suggestion).not.toBeChecked();
  fireEvent.click(suggestion);
  expect(screen.getByText(/01-05 23:59/)).toBeVisible();
  expect(apply).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "취소" }));
  expect(apply).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: /이방인/ }));
  expect(screen.getByRole("radio", { name: /2100년 1월 6일/ })).not.toBeChecked();
  fireEvent.click(screen.getByRole("radio", { name: /2100년 1월 6일/ }));
  fireEvent.click(screen.getByRole("button", { name: "날짜와 시간 적용" }));
  expect(apply).toHaveBeenCalledWith(reference, "2100-01-06");
});

it("rechecks a chosen day at Korean midnight before applying", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(new Date("2026-04-21T14:59:00Z"));
    const apply = vi.fn();
    render(<PreviousTimes load={async () => ({ items: [times], nextCursor: null })}
      apply={apply} start="19:00" end="20:00" date="" />);
    open();
    fireEvent.click(await screen.findByRole("button", { name: /이방인/ }));
    fireEvent.click(screen.getByRole("radio", { name: /4월 22일/ }));
    vi.setSystemTime(new Date("2026-04-21T15:00:00Z"));
    fireEvent.click(screen.getByRole("button", { name: "날짜와 시간 적용" }));
    expect(apply).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("날짜가 바뀌었어요");
    expect(screen.queryByRole("radio", { name: /4월 22일/ })).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});
