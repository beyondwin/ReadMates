import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import { AdminNotificationsPage } from "@/features/platform-admin/ui/admin-notifications-page";
import type {
  AdminNotificationDelivery,
  AdminNotificationOperationsSnapshot,
  AdminNotificationOutboxEvent,
  AdminNotificationReplayPreview,
} from "@/features/platform-admin/model/platform-admin-notifications-model";

const snapshot: AdminNotificationOperationsSnapshot = {
  generatedAt: "2026-05-27T00:00:00Z",
  outboxSummary: { pending: 3, active: 1, failed: 2, dead: 1, sentOrPublishedLast24h: 9 },
  deliverySummary: { pending: 4, active: 0, failed: 1, dead: 1, sentOrPublishedLast24h: 12 },
  relaySummary: { publishing: 0, sending: 0, stalePublishing: 1, staleSending: 1 },
  failureClusters: [{ safeErrorCode: "mailbox_unavailable", status: "DEAD", count: 2, latestAt: "2026-05-27T00:00:00Z" }],
  clubHealth: [],
  recentManualDispatches: [],
};

const event: AdminNotificationOutboxEvent = {
  eventId: "event-1",
  club: { clubId: "club-1", slug: "reading-sai", name: "읽는사이" },
  eventType: "SESSION_REMINDER_DUE",
  source: "AUTOMATIC",
  status: "FAILED",
  attemptCount: 2,
  nextAttemptAt: null,
  createdAt: "2026-05-27T00:00:00Z",
  updatedAt: "2026-05-27T00:01:00Z",
  safeErrorCode: "mailbox_unavailable",
  manualDispatch: null,
};

const delivery: AdminNotificationDelivery = {
  deliveryId: "delivery-1",
  eventId: "event-1",
  club: { clubId: "club-1", slug: "reading-sai", name: "읽는사이" },
  channel: "EMAIL",
  status: "DEAD",
  maskedRecipient: "m***@example.com",
  attemptCount: 2,
  createdAt: "2026-05-27T00:00:00Z",
  updatedAt: "2026-05-27T00:01:00Z",
  safeErrorCode: "mailbox_unavailable",
};

const replayPreview: AdminNotificationReplayPreview = {
  previewId: "preview-1",
  selectionHash: "hash",
  matchedCount: 2,
  excludedCount: 0,
  estimatedByStatus: { DEAD: 2 },
  warnings: [],
  expiresAt: "2026-05-27T00:10:00Z",
};

function renderPage(overrides: Partial<ComponentProps<typeof AdminNotificationsPage>> = {}) {
  return render(
    <AdminNotificationsPage
      snapshot={snapshot}
      events={[event]}
      deliveries={[delivery]}
      focus={null}
      replayPreview={null}
      replayReason=""
      canReplay
      busy={false}
      error={null}
      success={null}
      onPreviewReplay={vi.fn()}
      onConfirmReplay={vi.fn()}
      onReplayReasonChange={vi.fn()}
      {...overrides}
    />,
  );
}

describe("AdminNotificationsPage", () => {
  const idle = { pending: 0, active: 0, failed: 0, dead: 0, sentOrPublishedLast24h: 0 };
  const quietSnapshot = {
    ...snapshot,
    outboxSummary: idle,
    deliverySummary: idle,
    relaySummary: { publishing: 0, sending: 0, stalePublishing: 0, staleSending: 0 },
    failureClusters: [],
  };

  it("collapses both empty ledgers only when there is no activity", () => {
    renderPage({ snapshot: quietSnapshot, events: [], deliveries: [] });
    expect(screen.getByText("조회한 범위에 발송 내역이 없어요.")).toBeVisible();
    expect(screen.queryByRole("region", { name: "전달 이력" })).not.toBeInTheDocument();
  });

  it.each([
    { outboxSummary: { ...idle, pending: 1 } },
    { deliverySummary: { ...idle, dead: 1 } },
    { relaySummary: { ...quietSnapshot.relaySummary, staleSending: 1 } },
  ])("keeps the operations summary visible with empty rows and activity %o", (activity) => {
    renderPage({ snapshot: { ...quietSnapshot, ...activity }, events: [], deliveries: [] });
    expect(screen.getByText("발송 대기")).toBeVisible();
    expect(screen.getByRole("region", { name: "전달 이력" })).toBeVisible();
  });

  it("renders summary and failure clusters", () => {
    renderPage();

    expect(screen.getByRole("heading", { name: "알림 발송" })).toBeInTheDocument();
    expect(screen.getByText("발송 대기")).toBeInTheDocument();
    expect(screen.getAllByText("수신함 사용 불가").length).toBeGreaterThan(0);
  });

  it("uses supporting copy for replay expiry and runtime summaries", () => {
    renderPage({ replayPreview });
    expect(screen.getByRole("group", { name: "재처리 대상 확인" })).toHaveFocus();

    expect(screen.getByText(/^만료 /)).toHaveClass("small");
    expect(screen.getByText(/^자동 발송 · 시도 2 ·/)).toHaveClass("small");
    expect(screen.getByText(/^시도 2 ·/)).toHaveClass("small");
  });

  it("renders masked recipients without raw email fixture", () => {
    const { container } = renderPage();
    const deliveryLedger = screen.getByRole("region", { name: "전달 이력" });

    expect(within(deliveryLedger).getByText(/m\*\*\*@example.com/)).toBeInTheDocument();
    expect(container.textContent).not.toContain("member1@example.com");
  });

  it("shows focus banner from health drill-down", () => {
    renderPage({ focus: "outbox_backlog" });

    expect(screen.getByText(/발송 지연이 감지/)).toBeInTheDocument();
  });

  it("keeps confirm disabled until preview and reason exist", async () => {
    const onReasonChange = vi.fn();
    const user = userEvent.setup();
    renderPage({ replayPreview, onReplayReasonChange: onReasonChange });

    expect(screen.getByRole("button", { name: "재처리 확정" })).toBeDisabled();
    await user.type(screen.getByLabelText("처리 사유"), "provider recovered");

    expect(onReasonChange).toHaveBeenCalled();
  });

  it("shows support role permission message", () => {
    renderPage({ canReplay: false });

    expect(screen.getByText("권한과 조회 상태를 확인한 뒤 재처리할 수 있습니다.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "대상 확인" })).toBeDisabled();
  });
});

it("checks both byte and character limits for the reviewed reason", () => {
  renderPage({ replayPreview, replayReason: "가".repeat(334) });
  expect(screen.getByRole("button", { name: "재처리 확정" })).toBeDisabled();
  expect(screen.getByText(/1,000바이트/)).toBeInTheDocument();
});

it("keeps a closing inspection read only and identifies stopped-only recovery", () => {
  const { unmount } = renderPage({ selectedEvent: true, review: "inspect" });
  expect(screen.queryByRole("button", { name: "대상 확인" })).toBeNull();
  expect(screen.getByText(/전달 내역만 확인/)).toBeInTheDocument();
  unmount();
  renderPage({ selectedEvent: true, review: "stopped" });
  expect(screen.getByRole("heading", { name: /중단된 메일만 다시 보내기/ })).toBeInTheDocument();
  expect(screen.getByText(/자동 재시도 대기 중인 메일은 제외/)).toBeInTheDocument();
});

it("distinguishes an idle worker from a stale worker without counting mail acceptance", () => {
  const worker = {
    state: "COMPLETED", startedAt: "2026-12-22T00:00:00Z", completedAt: "2026-12-22T00:00:02Z",
    failedAt: null, processedCount: 0,
  };
  const { unmount } = renderPage({ snapshot: { ...snapshot, mailWorker: worker } });
  expect(screen.getByText("최근 실행 완료")).toBeVisible();
  expect(screen.getByText(/가져온 메일 0건/)).toBeVisible();
  unmount();
  renderPage({ snapshot: { ...snapshot, mailWorker: { ...worker, state: "STALE" } } });
  expect(screen.getByText("실행 기록 지연")).toBeVisible();
});

it("identifies unconfirmed mail separately from a rejection", () => {
  renderPage({ deliveries: [{ ...delivery, status: "DEAD", safeErrorCode: "mail_ambiguous" }] });
  expect(screen.getByText("수락 여부 불명")).toBeInTheDocument();
  expect(screen.getByText(/재발송에서 제외/)).toBeInTheDocument();
});

it("requires the full provider reference, a decision and explicit confirmation for one held attempt", async () => {
  const user = userEvent.setup();
  const onReconcile = vi.fn().mockResolvedValue(undefined);
  const attemptId = "00000000-0000-4000-8000-0000abcdef12";
  renderPage({
    selectedEvent: true, review: "inspect", onReconcile,
    deliveries: [{ ...delivery, safeErrorCode: "mail_ambiguous", attemptSuffix: "abcdef12" }],
  });
  await user.click(screen.getByRole("button", { name: "발송 기록 대조" }));
  const confirm = screen.getByRole("button", { name: "확인 결과 저장" });
  expect(confirm).toBeDisabled();
  const input = screen.getByLabelText("발송 번호 전체");
  await user.type(input, "abcdef12");
  await user.click(screen.getByLabelText("수락 확인"));
  await user.click(screen.getByRole("checkbox", { name: /메일 서비스/ }));
  expect(confirm).toBeDisabled();
  await user.clear(input);
  await user.type(input, attemptId);
  const checked = screen.getByRole("checkbox", { name: /메일 서비스/ });
  if (!(checked as HTMLInputElement).checked) await user.click(checked);
  await user.click(confirm);
  expect(onReconcile).toHaveBeenCalledWith({
    clubId: "club-1", eventId: "event-1", deliveryId: "delivery-1", attemptId, decision: "ACCEPTED",
  });
});

it("keeps unmarked holds and read-only roles out of reconciliation", () => {
  const held = { ...delivery, safeErrorCode: "mail_ambiguous" };
  const { unmount } = renderPage({ selectedEvent: true, deliveries: [held], onReconcile: vi.fn() });
  expect(screen.queryByRole("button", { name: "발송 기록 대조" })).toBeNull();
  unmount();
  renderPage({ selectedEvent: true, deliveries: [{ ...held, attemptSuffix: "abcdef12" }] });
  expect(screen.queryByRole("button", { name: "발송 기록 대조" })).toBeNull();
});

it("reopens only a reviewed mail with its previous decision, version and correction reason", async () => {
  const onReconcile = vi.fn().mockResolvedValue(undefined);
  const user = userEvent.setup();
  const attemptId = "00000000-0000-4000-8000-0000abcdef12";
  renderPage({ selectedEvent: true, review: "inspect", onReconcile, deliveries: [{
    ...delivery, status: "SENT", safeErrorCode: null, attemptSuffix: "abcdef12", providerDecision: "ACCEPTED", reviewId: "v1",
  }] });
  await user.click(screen.getByRole("button", { name: "대조 결과 정정" }));
  const submit = screen.getByRole("button", { name: "다시 보류" });
  await user.type(screen.getByLabelText("발송 번호 전체"), attemptId);
  expect(submit).toBeDisabled();
  await user.click(screen.getByLabelText("응답을 잘못 선택함"));
  await user.click(screen.getByRole("checkbox"));
  await user.click(submit);
  expect(onReconcile).toHaveBeenCalledWith({
    clubId: "club-1", eventId: "event-1", deliveryId: "delivery-1", attemptId,
    reviewId: "v1", decision: "REOPEN", previousDecision: "ACCEPTED", reason: "MISREAD",
  });
});

it("keeps old holds without an attempt number visible and separates inspection from replay", () => {
  renderPage({ mailStatus: "HELD", onMailChange: vi.fn(), deliveries: [
    { ...delivery, status: "DEAD", safeErrorCode: "mail_ambiguous", heldMinutes: 1500, attemptSuffix: null },
  ] });
  expect(screen.getByRole("button", { name: "대조 대기 메일", pressed: true })).toBeVisible();
  expect(screen.getByText("장기 보류 · 1일 1시간 경과")).toBeVisible();
  expect(screen.getByText(/대조할 발송 번호가 없어/)).toBeVisible();
  expect(screen.queryByRole("button", { name: "발송 기록 대조" })).toBeNull();
  expect(screen.queryByRole("button", { name: /재처리/ })).toBeNull();
});

it("labels the global hold count and keeps it out of scoped club lists", () => {
  const global = { ...snapshot, deliverySummary: { ...snapshot.deliverySummary, dead: 5, held: 3, heldOverDay: 2 } };
  const view = renderPage({ snapshot: global, onMailChange: vi.fn() });
  expect(screen.getByText("전체 클럽 대조 대기 3건 · 24시간 이상 2건")).toBeVisible();
  expect(screen.getByText("전달 실패").nextElementSibling).toHaveTextContent(String(snapshot.deliverySummary.failed + 2));
  view.unmount();
  renderPage({ snapshot: global, scoped: true, onMailChange: vi.fn() });
  expect(screen.queryByText(/전체 클럽 대조 대기/)).toBeNull();
});

const waiting: AdminNotificationDelivery = {
  ...delivery, safeErrorCode: "mail_ambiguous",
  handoff: {
    key: "held", version: 3, assignment: "FREE", lastCheck: "WAITING_LOG",
    checkedAt: delivery.createdAt, changedAt: delivery.updatedAt, closingCaseId: "case-1",
  },
};

it("shows the previous investigation and takes only the current hold without initiating delivery", async () => {
  const onHandoff = vi.fn().mockResolvedValue(undefined);
  renderPage({ deliveries: [waiting], mailStatus: "HELD", onHandoff });
  expect(screen.getByText(/메일 서비스 기록 대기/)).toBeVisible();
  expect(screen.getByRole("link", { name: "회차 마감 업무" })).toHaveAttribute("href", "/admin/today?case=case-1");
  await userEvent.setup().click(screen.getByRole("button", { name: "조사 맡기" }));
  expect(onHandoff).toHaveBeenCalledWith({
    action: "TAKE", version: 3, key: "held", clubId: "club-1", eventId: "event-1", deliveryId: "delivery-1",
  });
  expect(screen.queryByRole("button", { name: "대상 확인" })).toBeNull();
});

it("keeps assignment controls out of read-only views", () => {
  renderPage({ deliveries: [waiting], mailStatus: "HELD" });
  expect(screen.getByText(/담당자 없음/)).toBeVisible();
  expect(screen.queryByRole("button", { name: "조사 맡기" })).toBeNull();
});

it("keeps the held mailbox selected and can return from the unassigned queue", async () => {
  const onMailChange = vi.fn();
  renderPage({ mailStatus: "UNASSIGNED", onMailChange, deliveries: [] });
  expect(screen.getByRole("button", { name: "대조 대기 메일", pressed: true })).toBeVisible();
  expect(screen.getByText("담당자 없는 보류 메일이 없습니다.")).toBeVisible();
  await userEvent.setup().click(screen.getByRole("checkbox", { name: "담당자 없는 메일만", checked: true }));
  expect(onMailChange).toHaveBeenCalledWith("HELD");
});

it("separates a relayed request without delivery rows from failures and replay", () => {
  renderPage({
    mailStatus: "WAITING", onMailChange: vi.fn(),
    events: [{ ...event, source: "MANUAL", status: "PUBLISHED", waitingSeconds: 124, safeErrorCode: null }],
  });
  expect(screen.getByRole("button", { name: "전달 시작 대기", pressed: true })).toBeVisible();
  expect(screen.getByText("전달 지연 · 2분 경과")).toBeVisible();
  expect(screen.queryByText("전달 이력")).toBeNull();
  expect(screen.queryByRole("button", { name: "대상 확인" })).toBeNull();
});

it("lets an owner isolate unassigned review requests and shows why intervention is needed", async () => {
  const onMailChange = vi.fn();
  const item = { ...waiting, handoff: { ...waiting.handoff!, assignment: "OTHER" as const, ownerReason: "ACCESS_LOST" as const } };
  renderPage({ mailStatus: "OWNER_REVIEW", owner: true, deliveries: [item], onMailChange });
  expect(screen.getByRole("checkbox", { name: "소유자 확인 필요" })).toBeChecked();
  expect(screen.getByText("메일 조사 · 담당 재지정 필요")).toBeVisible();
  expect(screen.queryByText(/조사 중/)).toBeNull();
  expect(screen.getByText("현재 담당자에게 조사 권한이 없습니다.")).toBeVisible();
  await userEvent.setup().click(screen.getByRole("checkbox", { name: "담당자 없는 메일만" }));
  expect(onMailChange).toHaveBeenCalledWith("OWNER_FREE");
});

const delayedRecord: AdminNotificationOutboxEvent = {
  ...event, source: "MANUAL", status: "PUBLISHED", eventType: "SESSION_RECORD_UPDATED",
  safeErrorCode: null, waitingSeconds: 120, sessionNumber: 7,
  manualDispatch: {
    manualDispatchId: "dispatch-1", requestedBy: "호스트", targetCount: 2,
    expectedInAppCount: 2, expectedEmailCount: 1,
  },
};

it("shows original channel counts and requires explicit confirmation after cancelling recovery", async () => {
  const user = userEvent.setup();
  const recover = vi.fn().mockResolvedValue(undefined);
  renderPage({ owner: true, selectedEvent: true, review: "inspect", events: [delayedRecord], deliveries: [], onRecoverRecord: recover });
  const button = screen.getByRole("button", { name: "전달 복구 검토" });
  await user.click(button);
  const panel = screen.getByRole("group", { name: "기록 공지 전달 복구" });
  expect(panel).toHaveFocus();
  expect(panel).toHaveTextContent("요청 당시 2명 · 앱 알림 2건 · 메일 1건");
  expect(panel).toHaveTextContent("수신 설정을 다시 확인");
  await user.click(within(panel).getByRole("button", { name: "취소" }));
  expect(recover).not.toHaveBeenCalled();
  expect(button).toHaveFocus();
  await user.click(button);
  await user.click(screen.getByRole("button", { name: "기존 요청으로 복구" }));
  expect(recover).toHaveBeenCalledExactlyOnceWith({
    clubId: event.club.clubId, eventId: event.eventId, manualDispatchId: "dispatch-1", appCount: 2, emailCount: 1,
  });
});

it("withholds recovery when role, event, delay or evidence does not match", () => {
  const defaults = { owner: true, selectedEvent: true, review: "inspect" as const, events: [delayedRecord], deliveries: [], onRecoverRecord: vi.fn() };
  for (const override of [
    { owner: false }, { deliveries: [delivery] }, { selectedEvent: false }, { replayPreview },
    { events: [{ ...delayedRecord, waitingSeconds: 119 }] },
    { events: [{ ...delayedRecord, manualDispatch: null }] },
    { events: [{ ...delayedRecord, eventType: "SESSION_REMINDER_DUE" }] },
    { events: [{ ...delayedRecord, manualDispatch: { ...delayedRecord.manualDispatch!, expectedEmailCount: null } }] },
    { events: [{ ...delayedRecord, manualDispatch: { ...delayedRecord.manualDispatch!, targetCount: 501 } }] },
  ]) {
    const view = renderPage({ ...defaults, ...override });
    expect(screen.queryByRole("button", { name: "전달 복구 검토" })).toBeNull();
    view.unmount();
  }
});

it("keeps the recovery receipt with the selected request and returns to the waiting queue", () => {
  renderPage({
    owner: true, selectedEvent: true, fromWaiting: true, review: "inspect",
    events: [{ ...delayedRecord, waitingSeconds: null }], deliveries: [delivery], success: "앱 알림 등록 1건",
  });
  expect(screen.getByText("앱 알림 등록 1건")).toHaveFocus();
  expect(screen.queryByText(/전달 내역만 확인/)).toBeNull();
  expect(screen.getByRole("button", { name: "목록으로 돌아가기" })).toBeVisible();
});
