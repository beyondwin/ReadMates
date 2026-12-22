export type SessionClosingTone = "ok" | "accent" | "warn" | "danger" | "muted";

export type SessionClosingStatusInput = {
  schema: "host.session_closing_status.v1";
  session: {
    sessionId: string;
    sessionNumber: number;
    bookTitle: string;
    meetingDate: string;
    state: "DRAFT" | "OPEN" | "CLOSED" | "PUBLISHED";
    recordVisibility: "HOST_ONLY" | "MEMBER_ONLY" | "MEMBER" | "PUBLIC";
  };
  overall: {
    state: "NOT_STARTED" | "IN_PROGRESS" | "BLOCKED" | "READY" | "PUBLISHED";
    label: string;
    primaryAction: "CLOSE_SESSION" | "IMPORT_RECORDS" | "PUBLISH_RECORDS" | "SEND_NOTIFICATION" | "REVIEW_PUBLIC_PAGE" | "NONE";
  };
  checklist: Array<{
    id: string;
    state: "DONE" | "ACTION_REQUIRED" | "BLOCKED" | "NOT_APPLICABLE";
    label: string;
    detail: string;
    href: string | null;
  }>;
  evidence: {
    summaryPublished: boolean;
    highlightCount: number;
    oneLinerCount: number;
    feedbackDocumentState: "AVAILABLE" | "MISSING" | "LOCKED" | "INVALID";
    latestNotificationEvent: {
      eventType: "FEEDBACK_DOCUMENT_PUBLISHED" | "SESSION_RECORD_UPDATED" | "NEXT_BOOK_PUBLISHED";
      expectedEmail?: number | null;
      expectedInApp?: number | null;
      emailSent?: number;
      replaySkipped?: number;
      sendSkipped?: number;
      unknownEmails?: number;
      previousFailedEmails?: number;
      deliveryIssue?: "SOURCE_UNAVAILABLE" | "NO_DELIVERY" | null;
      inAppSent?: number;
      status: "PENDING" | "PUBLISHED" | "FAILED" | "DEAD";
      createdAt: string;
    } | null;
    publicRecordHref: string | null;
    memberReflectionHref: string | null;
  };
};

type RecordNoticeAction = {
  label: string;
  shortLabel: string;
  reason: string;
  href: string;
};

export type SessionClosingBoardView = {
  sessionState: SessionClosingStatusInput["session"]["state"];
  feedbackReviewHref?: string;
  sessionNumber?: number;
  title: string;
  subtitle: string;
  statusLabel: string;
  statusTone: SessionClosingTone;
  primaryAction: {
    label: string;
    reason: string;
    tone: SessionClosingTone;
    href: string | null;
  };
  /** Next step for a closed session whose record has not been announced yet. */
  noticeAction?: RecordNoticeAction | null;
  checklist: Array<{
    id: string;
    label: string;
    detail: string;
    state: SessionClosingStatusInput["checklist"][number]["state"];
    stateLabel: string;
    tone: SessionClosingTone;
    href: string | null;
    actionLabel: string;
  }>;
  surfaces: Array<{
    id: "HOST" | "MEMBER" | "PUBLIC";
    title: string;
    detail: string;
    tone: SessionClosingTone;
    href: string | null;
    actionLabel: string;
  }>;
  evidence: Array<{
    label: string;
    value: string;
  }>;
};

const closingSteps: Partial<Record<string, [string, string]>> = {
  SESSION_CLOSED: ["회차 마감", "실제 출석과 빠진 기록을 확인한 뒤 모임을 마감하세요."],
  RECORD_PACKAGE_SAVED: ["모임 기록", "요약, 하이라이트, 한줄평 중 하나 이상을 저장하세요."],
  FEEDBACK_DOCUMENT_READY: ["피드백 문서", "참석자가 읽을 문서의 내용과 열람 상태를 확인하세요."],
  MEMBER_NOTIFICATION_SENT: ["멤버 알림", "참여 멤버에게 기록을 다시 읽을 수 있는 경로를 안내하세요."],
  PUBLIC_RECORD_VISIBLE: ["공개 기록", "게스트 열람과 별도로 공개 사이트의 게시 여부를 확인하세요."],
  PUBLIC_SHOWCASE_READY: ["공개 원고", "선택한 발췌와 작성자 표기가 맞는지 확인하세요."],
};

const closingNoticeLabels: Partial<Record<string, string>> = {
  SESSION_RECORD_UPDATED: "모임 기록 수정",
  FEEDBACK_DOCUMENT_PUBLISHED: "피드백 문서 공개",
};

/** Only these notices count toward closing a session. */
export function isClosingNotice(eventType: string | null | undefined): boolean {
  return Boolean(eventType && closingNoticeLabels[eventType]);
}

export function sessionClosingHref(sessionId: string) {
  return "/app/host/sessions/" + encodeURIComponent(sessionId) + "/closing";
}

function recordNoticeAction(status: SessionClosingStatusInput): RecordNoticeAction | null {
  if (status.overall.primaryAction !== "SEND_NOTIFICATION" || status.evidence.latestNotificationEvent) return null;
  const { sessionId, recordVisibility } = status.session;
  if (recordVisibility === "HOST_ONLY") {
    return {
      label: "기록 열람 범위 확인",
      shortLabel: "열람 범위",
      reason: "아직 호스트만 볼 수 있어요. 멤버에게 기록을 연 뒤 공지해 주세요.",
      href: "/app/host/sessions/" + encodeURIComponent(sessionId) + "/edit",
    };
  }
  return {
    label: "기록 공지 작성",
    shortLabel: "공지 작성",
    reason: "기록은 준비됐지만 아직 공지를 보내지 않았어요.",
    href: "/app/host/notifications?" + new URLSearchParams({ sessionId, eventType: "SESSION_RECORD_UPDATED" }),
  };
}

/** Skip the empty history once the record is published, or when nobody could open an announced record. */
function directNoticeAction(status: SessionClosingStatusInput) {
  return status.session.state === "PUBLISHED" || status.session.recordVisibility === "HOST_ONLY"
    ? recordNoticeAction(status) : null;
}

/** PENDING also covers missing or partly registered deliveries, so it never proves that sending is under way. */
export function isUnconfirmedNotice(event: SessionClosingStatusInput["evidence"]["latestNotificationEvent"]) {
  return event?.status === "PENDING" && !event.deliveryIssue && !event.unknownEmails;
}

export function getSessionClosingBoardView(status: SessionClosingStatusInput): SessionClosingBoardView {
  const base = "/app/host/sessions/" + encodeURIComponent(status.session.sessionId);
  const event = status.evidence.latestNotificationEvent;
  const needsNotification = status.overall.primaryAction === "SEND_NOTIFICATION";
  const unconfirmed = isUnconfirmedNotice(event);
  const directNotice = directNoticeAction(status);
  const hasDocument = status.evidence.feedbackDocumentState === "AVAILABLE";
  return {
    sessionState: status.session.state,
    sessionNumber: status.session.sessionNumber,
    feedbackReviewHref: hasDocument ? base + "/feedback-document" : base + "/edit?section=records&source=ai",
    title: `No.${String(status.session.sessionNumber).padStart(2, "0")} · ${status.session.bookTitle}`,
    subtitle: `${status.session.meetingDate} · ${visibilityLabel(status.session.recordVisibility)}`,
    statusLabel: needsNotification ? (!event ? "기록 공지 전" : unconfirmed ? "공지 결과 확인 필요" : "알림 확인 필요") : ({ NOT_STARTED: "시작 전", IN_PROGRESS: "진행 중", READY: "준비 완료", BLOCKED: "확인 필요", PUBLISHED: "발행 완료" })[status.overall.state],
    statusTone: needsNotification && event ? "warn" : overallTone(status.overall.state),
    primaryAction: primaryAction(status),
    noticeAction: recordNoticeAction(status),
    checklist: status.checklist.map((item) => {
      const notice = item.id === "MEMBER_NOTIFICATION_SENT";
      const noticeState = notice && needsNotification && item.state === "ACTION_REQUIRED"
        ? (!event ? "공지 전" : unconfirmed ? "결과 확인" : null) : null;
      return {
        id: item.id,
        label: closingSteps[item.id]?.[0] ?? item.label,
        detail: notice && event
          ? notificationLabel(event)
          : closingSteps[item.id]?.[1] ?? item.detail,
        state: item.state,
        stateLabel: noticeState ?? checklistStateLabel(item.state),
        tone: checklistTone(item.state),
        href: notice ? directNotice?.href ?? notificationHistoryHref(status) : item.href,
        actionLabel: notice ? directNotice?.shortLabel ?? "발송 내역" : checklistActionLabel(item.href),
      };
    }),
    surfaces: surfaceCards(status),
    evidence: [
      { label: "공개 요약", value: status.evidence.summaryPublished ? "저장됨" : "없음" },
      { label: "하이라이트", value: `${nonNegative(status.evidence.highlightCount)}` },
      { label: "한줄평", value: `${nonNegative(status.evidence.oneLinerCount)}` },
      { label: "피드백 문서", value: feedbackLabel(status.evidence.feedbackDocumentState) },
      {
        label: "최근 멤버 알림",
        value: [event && closingNoticeLabels[event.eventType], notificationLabel(event)].filter(Boolean).join(" · "),
      },
    ],
  };
}

function primaryAction(status: SessionClosingStatusInput): SessionClosingBoardView["primaryAction"] {
  const fallback = {
    label: "확인 필요",
    reason: "마감 상태를 다시 확인해야 합니다.",
    tone: overallTone(status.overall.state),
    href: null,
  };

  switch (status.overall.primaryAction) {
    case "CLOSE_SESSION":
      return {
        label: "모임 종료 확인",
        reason: "출석을 확인하고 모임을 마감하면 기록을 정리하고 알림을 보낼 수 있어요.",
        tone: "warn",
        href: `/app/host/sessions/${status.session.sessionId}/edit`,
      };
    case "IMPORT_RECORDS":
      if (status.evidence.feedbackDocumentState === "INVALID") {
        return {
          label: "피드백 문서 수정",
          reason: "저장된 문서를 멤버가 열 수 없어요. 형식을 확인한 뒤 기록에 다시 반영해 주세요.",
          tone: "danger",
          href: `/app/host/sessions/${status.session.sessionId}/edit?records=json`,
        };
      }
      return {
        label: "모임 기록 검토",
        reason: "모임 요약과 하이라이트, 한줄평, 피드백 문서 중 빠진 내용이 있는지 확인해 주세요.",
        tone: "danger",
        href: `/app/host/sessions/${status.session.sessionId}/edit?records=json`,
      };
    case "PUBLISH_RECORDS":
      return {
        label: "기록 공개 범위 확인",
        reason: status.session.recordVisibility === "MEMBER_ONLY"
          ? "정식 멤버와 호스트에게만 보일 원고를 확인해 주세요."
          : "게스트에게 보여 줄 내용과 공개 사이트에 올릴 글을 확인해 주세요.",
        tone: "warn",
        href: `/app/host/sessions/${status.session.sessionId}/edit`,
      };
    case "SEND_NOTIFICATION": {
      const notice = directNoticeAction(status);
      if (notice) return { label: notice.label, reason: notice.reason, tone: "warn", href: notice.href };
      return {
        label: isUnconfirmedNotice(status.evidence.latestNotificationEvent) ? "전달 결과 확인" : "멤버 알림 확인",
        reason: status.evidence.latestNotificationEvent
          ? notificationLabel(status.evidence.latestNotificationEvent)
          : "멤버에게 모임 기록을 안내했는지 발송 내역을 확인해 주세요.",
        tone: "warn",
        href: notificationHistoryHref(status),
      };
    }
    case "REVIEW_PUBLIC_PAGE":
      return {
        label: "공개 기록 확인",
        reason: "공개 사이트에서 제목과 발췌문, 작성자 표기를 확인해 주세요.",
        tone: "accent",
        href: status.evidence.publicRecordHref,
      };
    case "NONE":
      if (status.evidence.latestNotificationEvent?.previousFailedEmails) {
        return {
          label: "이전 공지 확인",
          reason: `마감은 끝났어요. 이전 공지에서 메일 ${status.evidence.latestNotificationEvent.previousFailedEmails}건을 보내지 못했어요.`,
          tone: "warn",
          href: notificationHistoryHref(status),
        };
      }
      return {
        label: "추가 조치 없음",
        reason: "모임 기록과 알림 확인을 마쳤어요.",
        tone: "ok",
        href: null,
      };
    default:
      return fallback;
  }
}

function overallTone(state: SessionClosingStatusInput["overall"]["state"]): SessionClosingTone {
  if (state === "PUBLISHED") return "ok";
  if (state === "READY") return "accent";
  if (state === "BLOCKED") return "danger";
  if (state === "IN_PROGRESS") return "warn";
  return "muted";
}

function checklistTone(state: SessionClosingStatusInput["checklist"][number]["state"]): SessionClosingTone {
  if (state === "DONE") return "ok";
  if (state === "BLOCKED") return "danger";
  if (state === "ACTION_REQUIRED") return "warn";
  return "muted";
}

function checklistStateLabel(state: SessionClosingStatusInput["checklist"][number]["state"]): string {
  switch (state) {
    case "DONE":
      return "완료";
    case "ACTION_REQUIRED":
      return "조치 필요";
    case "BLOCKED":
      return "차단";
    case "NOT_APPLICABLE":
      return "해당 없음";
    default:
      return "확인 필요";
  }
}

function checklistActionLabel(href: string | null): string {
  return href ? "확인하기" : "상태 확인";
}

function surfaceCards(status: SessionClosingStatusInput): SessionClosingBoardView["surfaces"] {
  return [
    {
      id: "HOST",
      title: "호스트 문서",
      detail: "호스트가 모임 기록과 마감 상태를 관리할 수 있어요.",
      tone: overallTone(status.overall.state),
      href: `/app/host/sessions/${status.session.sessionId}/edit`,
      actionLabel: "호스트 문서 확인",
    },
    {
      id: "MEMBER",
      title: "멤버 회고",
      detail: status.evidence.memberReflectionHref
        ? "멤버가 지난 모임 기록과 피드백으로 돌아갈 수 있습니다."
        : "멤버 회고 진입은 아직 확인되지 않았습니다.",
      tone: status.evidence.memberReflectionHref ? "ok" : "muted",
      href: status.evidence.memberReflectionHref,
      actionLabel: "멤버 회고 확인",
    },
    {
      id: "PUBLIC",
      title: "공개 기록",
      detail: status.evidence.publicRecordHref
        ? "공개 사이트에서 게시한 기록을 확인할 수 있어요."
        : "아직 공개 사이트에 게시되지 않았어요.",
      tone: status.evidence.publicRecordHref ? "ok" : "muted",
      href: status.evidence.publicRecordHref,
      actionLabel: "공개 기록 확인",
    },
  ];
}

function feedbackLabel(state: SessionClosingStatusInput["evidence"]["feedbackDocumentState"]) {
  if (state === "AVAILABLE") return "열람 가능";
  if (state === "INVALID") return "확인 필요";
  if (state === "LOCKED") return "잠김";
  return "없음";
}

function notificationHistoryHref(status: SessionClosingStatusInput) {
  return `/app/host/sessions/${status.session.sessionId}/closing?view=notifications`;
}

export function notificationLabel(event: SessionClosingStatusInput["evidence"]["latestNotificationEvent"]): string {
  if (!event) return "없음";
  const label = { PUBLISHED: "발송됨", PENDING: "결과 확인 필요", FAILED: "재시도 대기", DEAD: "중단됨" }[event.status];
  const skipped = (event.sendSkipped ?? 0) + (event.replaySkipped ?? 0);
  if (event.deliveryIssue === "NO_DELIVERY") {
    return [
      "전달된 알림 없음",
      skipped && `수신 조건 변경으로 생략 ${skipped}건`,
      event.previousFailedEmails && `이전 공지 메일 실패 ${event.previousFailedEmails}건`,
    ].filter(Boolean).join(" · ");
  }
  const progress = (sent: number, expected?: number | null) => expected == null ? sent : `${sent}/${expected}`;
  return [
    event.unknownEmails ? `메일 수락 여부 불명 ${event.unknownEmails}건`
      : event.deliveryIssue === "SOURCE_UNAVAILABLE" ? "원문 확인 필요"
      : skipped && event.status === "PUBLISHED" ? null : label ?? "확인 필요",
    event.inAppSent != null && `앱 등록 ${progress(event.inAppSent, event.expectedInApp)}건`,
    event.emailSent != null && (skipped || event.deliveryIssue
      ? `메일 수락 ${event.emailSent}건`
      : `메일 서비스 수락 ${progress(event.emailSent, event.expectedEmail)}건`),
    skipped && `수신 조건 변경으로 생략 ${skipped}건`,
    event.previousFailedEmails && `이전 공지 메일 실패 ${event.previousFailedEmails}건`,
  ].filter(Boolean).join(" · ");
}

function visibilityLabel(value: SessionClosingStatusInput["session"]["recordVisibility"]) {
  if (value === "PUBLIC") return "게스트 열람";
  if (value === "MEMBER_ONLY") return "정식 멤버만";
  if (value === "MEMBER") return "게스트 열람";
  return "호스트 전용";
}

function nonNegative(value: number) {
  return Number.isFinite(value) && value > 0 ? value : 0;
}
