import { describe, expect, it } from "vitest";
import { getSessionClosingBoardView, notificationLabel, type SessionClosingStatusInput } from "./session-closing-model";

const baseStatus: SessionClosingStatusInput = {
  schema: "host.session_closing_status.v1",
  session: {
    sessionId: "11111111-1111-1111-1111-111111111111",
    sessionNumber: 7,
    bookTitle: "E2E Book",
    meetingDate: "2026-06-18",
    state: "CLOSED",
    recordVisibility: "PUBLIC",
  },
  overall: {
    state: "READY",
    label: "Ready",
    primaryAction: "SEND_NOTIFICATION",
  },
  checklist: [
    {
      id: "SESSION_CLOSED",
      state: "DONE",
      label: "Session closed",
      detail: "Closed",
      href: "/app/host/sessions/11111111-1111-1111-1111-111111111111/edit",
    },
    {
      id: "MEMBER_NOTIFICATION_SENT",
      state: "ACTION_REQUIRED",
      label: "Member notification",
      detail: "Pending",
      href: "/app/host/notifications",
    },
  ],
  evidence: {
    summaryPublished: true,
    highlightCount: 2,
    oneLinerCount: 1,
    feedbackDocumentState: "AVAILABLE",
    latestNotificationEvent: null,
    publicRecordHref: "/clubs/club-a/sessions/11111111-1111-1111-1111-111111111111",
    memberReflectionHref: "/clubs/club-a/app/sessions/11111111-1111-1111-1111-111111111111",
  },
};

describe("getSessionClosingBoardView", () => {
  it("builds primary action and surface cards without leaking internal details", () => {
    const view = getSessionClosingBoardView(baseStatus);

    expect(view.title).toBe("No.07 · E2E Book");
    expect(view.statusTone).toBe("accent");
    expect(view.primaryAction.label).toBe("멤버 알림 확인");
    expect(view.surfaces.map((surface) => surface.id)).toEqual(["HOST", "MEMBER", "PUBLIC"]);
    expect(JSON.stringify(view)).not.toContain("member1@example.com");
    expect(JSON.stringify(view)).not.toContain("ADMIN_ROUTE");
  });

  it("keeps a partial failure and its history on the closing session", () => {
    const view = getSessionClosingBoardView({
      ...baseStatus,
      evidence: {
        ...baseStatus.evidence,
        latestNotificationEvent: {
          eventType: "SESSION_RECORD_UPDATED", createdAt: "2026-06-18", status: "DEAD",
          emailSent: 4, expectedEmail: 5, inAppSent: 5, expectedInApp: 5,
        },
      },
    });
    expect(view.primaryAction.reason).toBe("중단됨 · 앱 등록 5/5건 · 메일 서비스 수락 4/5건");
    expect(view.statusLabel).toBe("알림 확인 필요");
    expect(view.primaryAction.href).toBe(`/app/host/sessions/${baseStatus.session.sessionId}/closing?view=notifications`);
    expect(view.checklist[1]?.href).toBe(view.primaryAction.href);
  });

  it("keeps older failures separate from accepted and skipped mail", () => {
    const event = {
      eventType: "SESSION_RECORD_UPDATED", createdAt: "2026-12-22", status: "PUBLISHED",
      emailSent: 0, expectedEmail: 1, inAppSent: 1, expectedInApp: 1, replaySkipped: 1, previousFailedEmails: 2,
    } as const;
    expect(notificationLabel(event)).toBe("앱 등록 1/1건 · 메일 수락 0건 · 수신 조건 변경으로 생략 1건 · 이전 공지 메일 실패 2건");
  });

  it("offers a route to earlier failed mail even when the latest dispatch closed the meeting", () => {
    const view = getSessionClosingBoardView({
      ...baseStatus,
      overall: { state: "PUBLISHED", label: "Published", primaryAction: "NONE" },
      evidence: {
        ...baseStatus.evidence,
        latestNotificationEvent: {
          eventType: "SESSION_RECORD_UPDATED", createdAt: "2026-12-22", status: "PUBLISHED",
          inAppSent: 1, emailSent: 1, previousFailedEmails: 1,
        },
      },
    });
    expect(view.primaryAction.label).toBe("이전 공지 확인");
    expect(view.primaryAction.reason).toContain("메일 1건");
    expect(view.primaryAction.href).toBe(`/app/host/sessions/${baseStatus.session.sessionId}/closing?view=notifications`);
  });

  it("does not show a pending status or an unrequested channel for a skipped email-only request", () => {
    const event = {
      eventType: "SESSION_RECORD_UPDATED", createdAt: "2026-12-22", status: "PENDING",
      inAppSent: 0, expectedInApp: 0, emailSent: 0, expectedEmail: 1,
      deliveryIssue: "NO_DELIVERY", replaySkipped: 1,
    } as const;
    expect(notificationLabel(event)).toBe("전달된 알림 없음 · 수신 조건 변경으로 생략 1건");
    expect(notificationLabel({ ...event, replaySkipped: 0, sendSkipped: 1 })).toBe(notificationLabel(event));
  });

  it("marks blocked feedback as danger tone", () => {
    const view = getSessionClosingBoardView({
      ...baseStatus,
      overall: { state: "BLOCKED", label: "Blocked", primaryAction: "IMPORT_RECORDS" },
      evidence: { ...baseStatus.evidence, feedbackDocumentState: "INVALID" },
    });

    expect(view.statusTone).toBe("danger");
    expect(view.evidence.find((item) => item.label === "피드백 문서")?.value).toBe("확인 필요");
  });

  it.each([
    [
      "CLOSE_SESSION",
      "모임 종료 확인",
      "출석을 확인하고 모임을 마감하면 기록을 정리하고 알림을 보낼 수 있어요.",
    ],
    [
      "IMPORT_RECORDS",
      "모임 기록 검토",
      "모임 요약과 하이라이트, 한줄평, 피드백 문서 중 빠진 내용이 있는지 확인해 주세요.",
    ],
    [
      "PUBLISH_RECORDS",
      "기록 공개 범위 확인",
      "게스트에게 보여 줄 내용과 공개 사이트에 올릴 글을 확인해 주세요.",
    ],
    [
      "SEND_NOTIFICATION",
      "멤버 알림 확인",
      "멤버에게 모임 기록을 안내했는지 발송 내역을 확인해 주세요.",
    ],
    [
      "REVIEW_PUBLIC_PAGE",
      "공개 기록 확인",
      "공개 사이트에서 제목과 발췌문, 작성자 표기를 확인해 주세요.",
    ],
    [
      "NONE",
      "추가 조치 없음",
      "모임 기록과 알림 확인을 마쳤어요.",
    ],
  ] satisfies Array<[SessionClosingStatusInput["overall"]["primaryAction"], string, string]>)(
    "maps %s to Korean operating copy",
    (primaryAction, label, reason) => {
      const view = getSessionClosingBoardView({
        ...baseStatus,
        overall: { ...baseStatus.overall, primaryAction },
      });

      expect(view.primaryAction.label).toBe(label);
      expect(view.primaryAction.reason).toBe(reason);
    },
  );

  it("uses Korean checklist state labels and action labels", () => {
    const view = getSessionClosingBoardView({
      ...baseStatus,
      checklist: [
        { id: "done", state: "DONE", label: "모임 종료", detail: "닫힘", href: "/app/host/sessions/s1/edit" },
        { id: "needed", state: "ACTION_REQUIRED", label: "멤버 알림", detail: "대기", href: "/app/host/notifications" },
        { id: "blocked", state: "BLOCKED", label: "피드백 문서", detail: "확인 필요", href: null },
        { id: "na", state: "NOT_APPLICABLE", label: "공개 기록", detail: "비공개", href: null },
      ],
    });

    expect(view.checklist.map((item) => item.stateLabel)).toEqual(["완료", "조치 필요", "차단", "해당 없음"]);
    expect(view.checklist.map((item) => item.actionLabel)).toEqual(["확인하기", "확인하기", "상태 확인", "상태 확인"]);
  });

  it("describes host member and public surfaces with role-centered Korean copy", () => {
    const view = getSessionClosingBoardView(baseStatus);

    expect(view.surfaces).toEqual([
      expect.objectContaining({
        id: "HOST",
        title: "호스트 문서",
        detail: "호스트가 모임 기록과 마감 상태를 관리할 수 있어요.",
        actionLabel: "호스트 문서 확인",
      }),
      expect.objectContaining({
        id: "MEMBER",
        title: "멤버 회고",
        detail: "멤버가 지난 모임 기록과 피드백으로 돌아갈 수 있습니다.",
        actionLabel: "멤버 회고 확인",
      }),
      expect.objectContaining({
        id: "PUBLIC",
        title: "공개 기록",
        detail: "공개 사이트에서 게시한 기록을 확인할 수 있어요.",
        actionLabel: "공개 기록 확인",
      }),
    ]);
  });

  it("shows honest copy when member and public links are absent", () => {
    const view = getSessionClosingBoardView({
      ...baseStatus,
      evidence: {
        ...baseStatus.evidence,
        memberReflectionHref: null,
        publicRecordHref: null,
      },
    });

    expect(view.surfaces.find((surface) => surface.id === "MEMBER")).toEqual(
      expect.objectContaining({
        detail: "멤버 회고 진입은 아직 확인되지 않았습니다.",
        href: null,
      }),
    );
    expect(view.surfaces.find((surface) => surface.id === "PUBLIC")).toEqual(
      expect.objectContaining({
        detail: "아직 공개 사이트에 게시되지 않았어요.",
        href: null,
      }),
    );
  });

  it("uses Korean evidence labels and public-safe aggregate values", () => {
    const view = getSessionClosingBoardView(baseStatus);

    expect(view.evidence).toEqual([
      { label: "공개 요약", value: "저장됨" },
      { label: "하이라이트", value: "2" },
      { label: "한줄평", value: "1" },
      { label: "피드백 문서", value: "열람 가능" },
      { label: "최근 멤버 알림", value: "없음" },
    ]);
    expect(displayStrings(view)).not.toContain("member1@example.com");
    expect(displayStrings(view)).not.toContain("ADMIN_ROUTE");
    expect(displayStrings(view)).not.toContain("{\"");
  });
});

function displayStrings(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(displayStrings).join("\n");
  if (value && typeof value === "object") return Object.values(value).map(displayStrings).join("\n");
  return "";
}

it.each([
  ["AVAILABLE", "feedback-document"],
  ["MISSING", "edit?section=records&source=ai"],
  ["INVALID", "edit?section=records&source=ai"],
] as const)("routes the %s review shortcut without replacing the checklist link", (state, target) => {
  const href = "/app/host/sessions/" + baseStatus.session.sessionId + "/edit?records=json";
  const result = getSessionClosingBoardView({
    ...baseStatus,
    evidence: { ...baseStatus.evidence, feedbackDocumentState: state },
    checklist: [{ ...baseStatus.checklist[0], id: "FEEDBACK_DOCUMENT_READY", href }],
  });
  expect(result.feedbackReviewHref).toBe("/app/host/sessions/" + baseStatus.session.sessionId + "/" + target);
  expect(result.checklist[0].href).toBe(href);
});
