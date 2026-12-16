import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { RecordEntries } from "./record-entries";

const author = {
  membershipId: "spring",
  accountName: "봄독자",
  displayName: "봄",
  avatarKey: "reader",
  participationStatus: "ACTIVE",
  attendanceStatus: "ATTENDED",
  rsvpStatus: "GOING",
} as const;
const entry = {membershipId:"spring", authorDisplayName:"봄독자", text:"다시 찾은 책방"};

it("uses the participating account for attribution and excludes removed readers", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<RecordEntries kind="highlights" entries={[]} attendees={[
    author, {...author, membershipId:"winter", participationStatus:"REMOVED", accountName:"겨울독자"},
  ]} onChange={onChange} />);
  expect(screen.queryByRole("option", {name:/겨울독자/})).toBeNull();
  await user.selectOptions(screen.getByRole("combobox"), "spring");
  await user.click(screen.getByRole("button", {name:"하이라이트 추가"}));
  expect(onChange).toHaveBeenCalledWith([{...entry, text:""}]);
});

it("wraps a long review on narrow screens while saving one line", () => {
  const onChange = vi.fn();
  render(<RecordEntries kind="oneLineReviews" entries={[entry]} attendees={[author]} onChange={onChange} />);
  const review = screen.getByRole("textbox", { name: /한줄평 1/ });
  expect(review).toHaveAttribute("rows", "2");
  fireEvent.change(review, { target: { value: "오래 머문\n마지막 문장" } });
  expect(onChange).toHaveBeenCalledWith([{ ...entry, text: "오래 머문 마지막 문장" }]);
});

it("prevents a duplicate review and changes the draft only when removal is confirmed", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<RecordEntries kind="oneLineReviews" entries={[entry]} attendees={[author]} onChange={onChange} />);
  expect(screen.queryByRole("combobox")).toBeNull();
  const trigger = screen.getByRole("button", {name:/봄독자 삭제/});
  await user.click(trigger);
  expect(screen.getByRole("dialog")).toHaveTextContent(entry.text);
  await user.click(screen.getByRole("button",{name:"돌아가기"}));
  expect(onChange).not.toHaveBeenCalled();
  await user.click(trigger);
  await user.click(screen.getByRole("button",{name:"초안에서 삭제"}));
  expect(onChange).toHaveBeenCalledWith([]);
});
