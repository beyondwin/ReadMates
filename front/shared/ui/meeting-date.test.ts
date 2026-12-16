import { describe, expect, it } from "vitest";
import { meetingDeadline } from "./meeting-date";

describe("meetingDeadline", () => {
  it("shows the same Korean date and clock in the overview and editor", () => {
    expect(meetingDeadline("2026-12-15T15:00:00Z")).toBe("12월 16일 오전 12시");
    expect(meetingDeadline("2026-12-15T22:05:00+09:00")).toBe("12월 15일 오후 10시 5분");
    expect(meetingDeadline(null)).toBeNull();
    expect(meetingDeadline("invalid")).toBeNull();
  });
});
