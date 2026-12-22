import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import type {
  HostSessionListItem,
  ManualNotificationOptionsResponse,
  ManualNotificationPreviewResponse,
} from "@/features/host/model/host-view-types";
import { HostNotificationsPage } from "./host-notifications-page";

const session: HostSessionListItem = {
  sessionId: "session-7",
  sessionNumber: 7,
  title: "7회차 모임",
  bookTitle: "Example Book",
  bookAuthor: "Example Author",
  bookImageUrl: null,
  date: "2026-06-18",
  startTime: "20:00",
  endTime: "22:00",
  locationLabel: "온라인",
  state: "PUBLISHED",
  visibility: "MEMBER_ONLY",
};

const options: ManualNotificationOptionsResponse = {
  session: {
    sessionId: "session-7",
    sessionNumber: 7,
    bookTitle: "Example Book",
    date: "2026-06-18",
    state: "PUBLISHED",
    visibility: "MEMBER_ONLY",
    feedbackDocumentUploaded: true,
  },
  templates: [{
    eventType: "SESSION_RECORD_UPDATED",
    contentRevision: "a".repeat(64),
    label: "세션 기록 수정",
    enabled: true,
    disabledReason: null,
    defaultAudience: "CONFIRMED_ATTENDEES",
    allowedAudiences: ["CONFIRMED_ATTENDEES", "ALL_ACTIVE_MEMBERS"],
    defaultChannels: "BOTH",
  }, {
    eventType: "SESSION_REMINDER_DUE",
    contentRevision: "b".repeat(64),
    label: "모임 전날 리마인더",
    enabled: true,
    disabledReason: null,
    defaultAudience: "ALL_ACTIVE_MEMBERS",
    allowedAudiences: ["ALL_ACTIVE_MEMBERS"],
    defaultChannels: "BOTH",
  }],
  members: { items: [], nextCursor: null },
  recentDispatches: [],
};

const preview: ManualNotificationPreviewResponse = {
  previewId: "preview-1",
  expiresAt: "2026-06-18T12:10:00+09:00",
  template: {
    eventType: "SESSION_RECORD_UPDATED",
    label: "세션 기록 수정",
    subject: "세션 기록 수정",
    bodyPreview: "수정된 세션 기록을 확인해 주세요.",
  },
  audience: {
    baseGroup: "CONFIRMED_ATTENDEES", baseCount: 3, excludedCount: 0, includedCount: 0, finalTargetCount: 3,
  },
  channels: {
    requested: "BOTH", inAppEligibleCount: 3, emailEligibleCount: 3, emailSkippedByPreferenceCount: 0, emailMissingCount: 0,
  },
  duplicates: { requiresResendConfirmation: false, recentDispatches: [] },
  warnings: [],
};

type PageProps = ComponentProps<typeof HostNotificationsPage>;

function renderPage(overrides: Partial<PageProps> = {}) {
  const props: PageProps = {
    summary: { pending: 0, failed: 0, dead: 0, sentLast24h: 0 },
    events: [],
    deliveries: [],
    audit: [],
    hostSessions: [session],
    manualOptions: options,
    initialManualSelection: { sessionId: "session-7", eventType: "SESSION_RECORD_UPDATED" },
    attendanceHref: (id) => `/app/host/sessions/${id}/edit?section=attendance`,
    onProcess: vi.fn(),
    onRetry: vi.fn(),
    onRestore: vi.fn(),
    onSendTestMail: vi.fn(),
    onPreviewManual: vi.fn().mockResolvedValue(preview),
    onConfirmManual: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  render(<HostNotificationsPage {...props} />);
  return props;
}

const closing = "/app/host/sessions/session-7/closing";

describe("record notice return path", () => {
  it("previews without sending, then returns to the closing of the announced session", async () => {
    const user = userEvent.setup();
    const { onConfirmManual } = renderPage();
    expect(screen.getByRole("link", { name: "← 7회차 마감과 공개" })).toHaveAttribute("href", closing);

    await user.click(screen.getByRole("button", { name: "발송 문안 확인" }));
    const dialog = await screen.findByRole("dialog", { name: "발송 전 확인" });
    expect(onConfirmManual).not.toHaveBeenCalled();
    expect(screen.queryByRole("link", { name: "7회차 마감으로 돌아가기" })).toBeNull();

    await user.click(within(dialog).getByRole("button", { name: "3명에게 알림 발송" }));
    expect(onConfirmManual).toHaveBeenCalledWith(expect.objectContaining({
      sessionId: "session-7", eventType: "SESSION_RECORD_UPDATED",
    }));
    const link = await screen.findByRole("link", { name: "7회차 마감으로 돌아가기" });
    expect(link).toHaveAttribute("href", closing);
    const result = link.closest('[role="status"]');
    expect(result).toHaveTextContent("수동 알림 발송을 요청했습니다.");
    expect(result).toHaveFocus();
  });

  it("keeps closing links out of a reminder", async () => {
    const user = userEvent.setup();
    renderPage({ initialManualSelection: { sessionId: "session-7", eventType: "SESSION_REMINDER_DUE" } });
    await user.click(screen.getByRole("button", { name: "발송 문안 확인" }));
    await user.click(await screen.findByRole("button", { name: "3명에게 알림 발송" }));
    expect(await screen.findByText("수동 알림 발송을 요청했습니다.")).toBeVisible();
    expect(screen.queryByRole("link", { name: /마감/ })).toBeNull();
  });

  it("does not claim a request or offer the finished link when confirming fails", async () => {
    const user = userEvent.setup();
    renderPage({ onConfirmManual: vi.fn().mockRejectedValue(new Error("network")) });
    await user.click(screen.getByRole("button", { name: "발송 문안 확인" }));
    await user.click(await screen.findByRole("button", { name: "3명에게 알림 발송" }));
    const dialog = screen.getByRole("dialog", { name: "발송 전 확인" });
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("발송을 요청하지 못했습니다.");
    expect(screen.queryByText("수동 알림 발송을 요청했습니다.")).toBeNull();
    expect(screen.queryByRole("link", { name: "7회차 마감으로 돌아가기" })).toBeNull();
  });

  it("points to attendance when no confirmed attendee can receive the notice", async () => {
    const user = userEvent.setup();
    renderPage({ onPreviewManual: vi.fn().mockRejectedValue({ code: "MANUAL_NOTIFICATION_AUDIENCE_EMPTY" }) });
    await user.click(screen.getByRole("button", { name: "발송 문안 확인" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("출석으로 저장한 멤버");
    expect(screen.getByRole("link", { name: /출석 명단 확인/ }))
      .toHaveAttribute("href", "/app/host/sessions/session-7/edit?section=attendance");
  });

  it("stops instead of composing for another session when the requested one is missing", () => {
    renderPage({
      initialManualSelection: {
        sessionId: "session-7", eventType: "SESSION_RECORD_UPDATED", recordSessionMissing: true,
      },
    });
    expect(screen.getByRole("alert")).toHaveTextContent("공지할 회차");
    expect(screen.getByRole("link", { name: "회차 목록" })).toHaveAttribute("href", "/app/host/sessions");
    expect(screen.queryByRole("button", { name: "발송 문안 확인" })).toBeNull();
    expect(screen.queryByRole("link", { name: /마감과 공개/ })).toBeNull();
  });
});
