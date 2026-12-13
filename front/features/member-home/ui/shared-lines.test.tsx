import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PlainMemberHomeLink } from "./member-home-link";
import { SharedLines } from "./shared-lines";

afterEach(cleanup);

it("distinguishes identical names and portraits and removes previous rows during a permission refresh", () => {
  const line = { authorName: "여울", avatarKey: "star-notebook", text: "같은 문장", mine: true };
  const props = {
    Link: PlainMemberHomeLink,
    reviews: [line, { ...line, mine: false }],
    sessionNumber: 10,
    editor: <button type="button">한줄평 수정</button>,
    retry: vi.fn(),
  };
  const { rerender } = render(<SharedLines {...props} state="ready" />);
  const items = screen.getAllByRole("listitem");
  expect(items).toHaveLength(2);
  expect(within(items[0]).getByText("여울 · 나")).toBeVisible();
  expect(within(items[1]).getByText("여울")).toBeVisible();
  expect(screen.getByRole("button", { name: "한줄평 수정" })).toBeVisible();
  const trigger = screen.getByRole("button", { name: "한줄평 수정" });
  trigger.focus();
  rerender(<SharedLines {...props} state="refreshing" />);
  expect(screen.queryByRole("listitem")).toBeNull();
  expect(trigger).toHaveFocus();
  for (const state of ["pending", "denied", "error"] as const) {
    rerender(<SharedLines {...props} state={state} />);
    expect(screen.queryByRole("listitem")).toBeNull();
    expect(screen.queryByRole("button", { name: "한줄평 수정" })).toBeNull();
  }
  fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
  expect(props.retry).toHaveBeenCalledOnce();
  rerender(<SharedLines {...props} state="ready" reviews={[]} />);
  expect(screen.getByRole("status")).toHaveTextContent("아직 함께 읽을 한줄평이 없어요");
  expect(screen.getByRole("button", { name: "한줄평 수정" })).toBeVisible();
});
