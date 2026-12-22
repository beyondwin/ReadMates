import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ManualNotificationDispatchListItem } from "@/features/host/model/host-view-types";
import { ManualNotificationDispatchLedger } from "./manual-notification-dispatch-ledger";

const dispatches: ManualNotificationDispatchListItem[] = Array.from(
  { length: 4 },
  (_, index) => ({
    manualDispatchId: `dispatch-${index + 1}`,
    eventId: `event-${index + 1}`,
    source: "MANUAL",
    eventType: "SESSION_REMINDER_DUE",
    sessionId: `session-${index + 1}`,
    sessionNumber: 10 - index,
    bookTitle: `Example Book ${index + 1}`,
    requestedChannels: "BOTH",
    audience: "ALL_ACTIVE_MEMBERS",
    resend: false,
    requestedBy: "h***@example.com",
    targetCount: 4,
    expectedInAppCount: 4,
    expectedEmailCount: 3,
    eventStatus: "PUBLISHED",
    createdAt: `2026-07-${String(25 - index).padStart(2, "0")}T10:00:00Z`,
  }),
);

describe("ManualNotificationDispatchLedger", () => {
  it("gives recent and full ledgers unique accessible names and heading ids", () => {
    render(
      <>
        <ManualNotificationDispatchLedger variant="recent" dispatches={[]} />
        <ManualNotificationDispatchLedger variant="full" dispatches={[]} />
      </>,
    );

    const recent = screen.getByRole("region", { name: "최근 수동 발송" });
    const full = screen.getByRole("region", { name: "전체 수동 발송" });
    const recentTitleId = recent.getAttribute("aria-labelledby");
    const fullTitleId = full.getAttribute("aria-labelledby");

    expect(recentTitleId).toBe("manual-dispatch-ledger-recent-title");
    expect(fullTitleId).toBe("manual-dispatch-ledger-full-title");
    expect(recentTitleId).not.toBe(fullTitleId);
  });

  it("shows only the newest three rows in recent mode", () => {
    render(
      <ManualNotificationDispatchLedger
        variant="recent"
        limit={3}
        dispatches={dispatches}
      />,
    );

    expect(screen.getAllByRole("article")).toHaveLength(3);
    expect(screen.queryByRole("button", { name: "수동 발송 더 보기" })).not.toBeInTheDocument();
  });

  it("shows actual channel outcomes even after relay success", () => {
    const delivery = {
      appSent: 4, emailSent: 1, emailPending: 0, emailRetry: 1, emailStopped: 1,
      emailSkipped: 0, sourceUnavailable: 0, nextRetryAt: "2026-12-22T09:00:00Z",
    };
    render(<ManualNotificationDispatchLedger sessionHistory dispatches={[{ ...dispatches[0], delivery }]} />);
    expect(screen.getByText("앱 등록 4건")).toBeVisible();
    expect(screen.getByText("메일 수락 1건")).toBeVisible();
    expect(screen.getByText(/재시도 대기 1건/)).toBeVisible();
    expect(screen.getByText("중단 1건")).toBeVisible();
    expect(screen.queryByText(/h\*\*\*@/)).toBeNull();
  });

  it("never turns a missing outcome into a successful delivery", () => {
    render(<ManualNotificationDispatchLedger sessionHistory dispatches={[dispatches[0]]} />);
    expect(screen.getByText("전달 결과 미확인")).toBeVisible();
  });

  it("marks missing delivery rows separately from a stopped relay", () => {
    const delivery = {
      appSent: 0, emailSent: 0, emailPending: 0, emailRetry: 0, emailStopped: 0,
      emailSkipped: 0, sourceUnavailable: 0, nextRetryAt: null,
    };
    render(<ManualNotificationDispatchLedger sessionHistory dispatches={[
      { ...dispatches[0], delivery }, { ...dispatches[1], delivery, eventStatus: "DEAD" },
    ]} />);
    expect(screen.getByText("전달 내역 확인 필요")).toBeVisible();
    expect(screen.getByText("중계 중단")).toBeVisible();
    expect(screen.queryByText(/메일 수락/)).toBeNull();
  });

  it("keeps pagination in full mode", () => {
    render(
      <ManualNotificationDispatchLedger
        variant="full"
        dispatches={dispatches.slice(0, 1)}
        hasMore
        onLoadMore={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "수동 발송 더 보기" })).toBeInTheDocument();
  });
});

it("separates the announced record from later edits and a restored copy", () => {
  const record = { ...dispatches[0], eventType: "SESSION_RECORD_UPDATED" as const, announcedRecordVersion: 2 };
  render(<ManualNotificationDispatchLedger variant="full" dispatches={[
    { ...record, currentRecordVersion: 3, sameRecordContent: false },
    { ...record, manualDispatchId: "restored", currentRecordVersion: 4, sameRecordContent: true },
    { ...record, manualDispatchId: "old", announcedRecordVersion: null, currentRecordVersion: 4 },
  ]} />);
  expect(screen.getByText(/공지 당시 버전 2 · 현재 버전 3 · 내용 변경/)).toBeVisible();
  expect(screen.getByText(/공지 당시 버전 2 · 현재 버전 4 · 같은 내용/)).toBeVisible();
  expect(screen.getByText(/공지 당시 버전 미확인/)).toBeVisible();
});

it("shows changed sections and suggests reviewing a new notice without sending it", () => {
  render(<ManualNotificationDispatchLedger variant="full" sessionHistory dispatches={[{
    ...dispatches[0], eventType: "FEEDBACK_DOCUMENT_PUBLISHED", announcedRecordVersion: 2, currentRecordVersion: 3,
    sameRecordContent: false, changedSections: ["SUMMARY", "FEEDBACK"],
  }]} />);
  expect(screen.getByText(/바뀐 항목 · 요약, 피드백 문서/)).toBeVisible();
});
