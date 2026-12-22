import { describe, expect, it } from "vitest";
import { closingNotice } from "./closing-notification";

const issue = {
  reason: "EMAIL_OVERDUE",
  eventId: "00000000-0000-0000-0000-000000000012",
  nextAttemptAt: "2026-12-22T01:00:00Z",
  overdueEmails: 2,
  oldestOverdueMinutes: 17,
  stoppedEmails: 0,
};
const risk = { primaryBlocker: "MEMBER_NOTIFICATION_REQUIRED", notificationIssue: issue };

describe("closing notice", () => {
  it("links late rows to inspection without assuming an outage", () => {
    const notice = closingNotice(risk, "club", true);
    expect(notice?.label).toContain("지연 2건");
    expect(notice?.evidence).toContain("17분");
    expect(notice?.href).toBe("/admin/notifications?clubId=club&eventId=" + issue.eventId + "&review=inspect");
    expect(closingNotice(risk, "club", false)?.href).toBeUndefined();
  });

  it("separates waiting from operator intervention and the host's own decision", () => {
    const step = (reason: string) => closingNotice({ ...risk, notificationIssue: { ...issue, reason } }, "club", true)?.step;
    expect(step("RETRY_SCHEDULED")).toBe("처리 대기");
    expect(step("EMAIL_OVERDUE")).toBe("점검 필요");
    expect(step("SOURCE_UNAVAILABLE")).toBe("호스트 확인");
  });

  it("links an uncertain outcome to inspection and never advises recovery", () => {
    const notificationIssue = { ...issue, reason: "EMAIL_UNKNOWN", unknownEmails: 1, overdueEmails: 0 };
    const notice = closingNotice({ ...risk, notificationIssue }, "club", true);
    expect(notice?.href).toContain("review=inspect");
    expect(notice?.label).toBe("메일 수락 여부 불명 1건");
  });

  it("keeps the late count alongside stopped emails", () => {
    const mixed = { ...issue, reason: "EMAIL_STOPPED", stoppedEmails: 1 };
    const notice = closingNotice({ ...risk, notificationIssue: mixed }, "club", true);
    expect(notice?.href).toContain("review=stopped");
    expect(notice?.evidence).toContain("지연 2건");
  });

  it("rejects stale, foreign or incomplete recovery targets", () => {
    expect(closingNotice({ ...risk, ledgerState: "RESOLVED" }, "club", true)).toBeUndefined();
    expect(closingNotice({ ...risk, primaryBlocker: "RECORD_PACKAGE_REQUIRED" }, "club", true)).toBeUndefined();
    expect(closingNotice({ ...risk, notificationIssue: undefined }, "club", true)).toBeUndefined();
    expect(closingNotice({ ...risk, notificationIssue: { ...issue, eventId: "bad" } }, "club", true)?.href).toBeUndefined();
    expect(closingNotice({ ...risk, notificationIssue: { ...issue, reason: "UNKNOWN" } }, "club", true)).toBeUndefined();
  });
});
