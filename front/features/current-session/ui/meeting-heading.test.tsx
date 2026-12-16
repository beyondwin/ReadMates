import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { MeetingHeading } from "./meeting-heading";

const session = {
  bookTitle: "바다", bookAuthor: "작가", sessionNumber: 3,
  date: "2026-12-23", startTime: "20:00", endTime: "22:00",
};

it("shows the local start time and keeps guest hours explicit", () => {
  const heading = (guest: boolean) => (
    <MeetingHeading session={session} guest={guest}>
      {!guest && <p>온라인</p>}
    </MeetingHeading>
  );
  const { rerender } = render(heading(false));
  expect(screen.getByText(/저녁 8시/)).toBeVisible();
  rerender(heading(true));
  expect(screen.getByText(/20:00–22:00/)).toBeVisible();
  expect(screen.queryByText(/저녁 8시/)).toBeNull();
});
