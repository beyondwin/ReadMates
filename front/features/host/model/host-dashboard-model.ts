import {
  READING_LOOP_LABELS,
  deriveReadingLoopState,
  readingLoopDescription,
  type ReadingLoopState,
} from "@/shared/model/reading-loop";
import type {
  HostNotificationSummary,
  HostSessionListItem,
  SessionParticipationStatus,
} from "@/features/host/model/host-view-types";
import type { HostSessionAttendanceStatus } from "@/features/host/model/host-session-editor-model";
import type { HostSessionAttentionData } from "@/features/host/model/host-session-ledger-model";

export type HostDashboardRsvpStatus = "NO_RESPONSE" | "GOING" | "DECLINED" | "MAYBE";
export type HostDashboardAlertTone = "warn" | "default" | "accent" | "ok";
export type HostChecklistState = "complete" | "pending" | "guidance";

export type HostDashboardCurrentSession = {
  sessionId: string;
  sessionNumber: number;
  bookTitle: string;
  bookAuthor: string;
  date: string;
  startTime: string;
  locationLabel: string;
  meetingUrl: string | null;
  myCheckin: null | {
    readingProgress: number;
  };
  attendees: Array<{
    rsvpStatus: HostDashboardRsvpStatus;
    attendanceStatus: HostSessionAttendanceStatus;
    participationStatus?: SessionParticipationStatus;
  }>;
  board: {
    questions: unknown[];
  };
};

export type HostDashboardData = {
  rsvpPending: number;
  checkinMissing: number;
  publishPending: number;
  feedbackPending: number;
  currentSessionMissingMemberCount?: number;
  currentSessionMissingMembers?: HostDashboardMissingMember[];
};

export type HostDashboardMissingMember = {
  membershipId: string;
  displayName: string;
  email: string;
};

export type MissingCurrentSessionMembersSummary = {
  count: number;
  members: HostDashboardMissingMember[];
};

export type HostDashboardSessionPhase = {
  eyebrow: string;
  title: string;
  status: string;
  helper: string;
  tone: HostDashboardAlertTone;
};

export type HostDashboardSessionMetric = readonly [label: string, value: string];

export type HostDashboardPublicationFeedbackRow = {
  label: string;
  value: string;
  helper: string;
  tone: "accent" | "warn" | "ok";
};

export type HostDashboardNextOperationAction = {
  title: string;
  helper: string;
  href: string | null;
  loopState: ReadingLoopState;
  loopLabel: string;
  loopBridge: string;
  label?: string;
  unavailableReason?: string;
};

export type HostChecklistItem = {
  id: string;
  when: string;
  title: string;
  helper: string;
  state: HostChecklistState;
  statusLabel: string;
  action?: {
    label: string;
    unavailableReason: string;
  };
};

export type HostDashboardPriorityItem = {
  id:
    | "missing-members"
    | "notification-failure"
    | "current-session"
    | "record-attention"
    | "publication"
    | "stable";
  title: string;
  helper: string;
  count: number;
  tone: HostDashboardAlertTone;
  href: string | null;
  actionLabel: string | null;
};

export type HostDashboardLedgerMetric = {
  id: "rsvp" | "checkin" | "record" | "publication" | "draft";
  label: string;
  value: number;
  stateLabel: string;
  tone: HostDashboardAlertTone;
};

export type HostDashboardChecklistView = {
  highlighted: HostChecklistItem[];
  all: HostChecklistItem[];
};

export const HOST_DASHBOARD_REMINDER_UNAVAILABLE_REASON =
  "리마인더 발송 기능이 아직 연결되지 않아 사용할 수 없습니다.";

export function hostSessionEditHref(sessionId: string) {
  return `/app/host/sessions/${encodeURIComponent(sessionId)}/edit`;
}

export function nonNegativeDashboardCount(value: number) {
  return Math.max(0, value);
}

function dashboardMetric(
  id: HostDashboardLedgerMetric["id"],
  label: string,
  value: number,
  tone: HostDashboardAlertTone = "warn",
): HostDashboardLedgerMetric {
  const normalizedValue = nonNegativeDashboardCount(value);

  return {
    id,
    label,
    value: normalizedValue,
    stateLabel: normalizedValue > 0 ? "확인 필요" : "안정",
    tone: normalizedValue > 0 ? tone : "ok",
  };
}

export function getHostDashboardLedgerMetrics(
  data: HostDashboardData,
  recordAttention: HostSessionAttentionData | null,
): HostDashboardLedgerMetric[] {
  const recordMetric = recordAttention
    ? dashboardMetric("record", "수정 필요 회차", recordAttention.summary.needsAttentionCount)
    : {
        id: "record" as const,
        label: "수정 필요 회차",
        value: 0,
        stateLabel: "불러오기 실패",
        tone: "warn" as const,
      };

  return [
    dashboardMetric("rsvp", "참석 의사 미응답", data.rsvpPending),
    dashboardMetric("checkin", "진행률 미작성", data.checkinMissing),
    recordMetric,
    dashboardMetric(
      "publication",
      "공개·피드백 대기",
      nonNegativeDashboardCount(data.publishPending) + nonNegativeDashboardCount(data.feedbackPending),
      "accent",
    ),
    dashboardMetric("draft", "저장 초안", recordAttention?.summary.draftCount ?? 0, "accent"),
  ];
}

export function getHostDashboardPriorityItems({
  session,
  data,
  missingMembers,
  notifications,
  recordAttention,
}: {
  session: HostDashboardCurrentSession | null;
  data: HostDashboardData;
  missingMembers: MissingCurrentSessionMembersSummary | null;
  notifications: HostNotificationSummary;
  recordAttention: HostSessionAttentionData | null;
}): HostDashboardPriorityItem[] {
  const items: HostDashboardPriorityItem[] = [];

  if (missingMembers) {
    items.push({
      id: "missing-members",
      title: "새 멤버의 이번 모임 참여 여부 결정",
      helper: `${missingMembers.count}명이 이번 모임 참석 명단에 없습니다.`,
      count: missingMembers.count,
      tone: "warn",
      href: null,
      actionLabel: null,
    });
  }

  const notificationFailureCount =
    nonNegativeDashboardCount(notifications.failed) + nonNegativeDashboardCount(notifications.dead);
  if (notificationFailureCount > 0) {
    items.push({
      id: "notification-failure",
      title: "실패한 알림 확인",
      helper: `실패 또는 중단된 알림 ${notificationFailureCount}건의 발송 상태를 확인해 주세요.`,
      count: notificationFailureCount,
      tone: "warn",
      href: "/app/host/notifications",
      actionLabel: "알림 장부 열기",
    });
  }

  const rsvpPending = nonNegativeDashboardCount(data.rsvpPending);
  const checkinMissing = nonNegativeDashboardCount(data.checkinMissing);
  if (!session) {
    items.push({
      id: "current-session",
      title: "새 모임 만들기",
      helper: "책, 일정, 장소를 등록하면 멤버의 참석 의사와 질문 작성 흐름이 열립니다.",
      count: 1,
      tone: "accent",
      href: "/app/host/sessions/new",
      actionLabel: "새 모임 만들기",
    });
  } else if (rsvpPending + checkinMissing > 0) {
    items.push({
      id: "current-session",
      title: rsvpPending > 0 ? "참석 의사 미응답 확인" : "읽기 진행률 확인",
      helper: [
        rsvpPending > 0 ? `미응답 ${rsvpPending}명` : null,
        checkinMissing > 0 ? `진행률 미작성 ${checkinMissing}명` : null,
      ].filter(Boolean).join(" · "),
      count: rsvpPending + checkinMissing,
      tone: "warn",
      href: hostSessionEditHref(session.sessionId),
      actionLabel: "모임 정보 열기",
    });
  }

  const recordAttentionCount = nonNegativeDashboardCount(
    recordAttention?.summary.needsAttentionCount ?? 0,
  );
  if (recordAttentionCount > 0) {
    const onlySession = recordAttentionCount === 1 ? recordAttention?.items[0] : undefined;
    items.push({
      id: "record-attention",
      title: "수정이 필요한 모임 기록",
      helper: `${onlySession ? `${onlySession.sessionNumber}회차` : `${recordAttentionCount}개 회차`}의 공개 기록 또는 저장 내용을 확인해 주세요.`,
      count: recordAttentionCount,
      tone: "warn",
      href: onlySession ? hostSessionEditHref(onlySession.sessionId) : "/app/host/sessions?needsAttention=true",
      actionLabel: "모임 기록 열기",
    });
  }

  const publicationCount =
    nonNegativeDashboardCount(data.publishPending) + nonNegativeDashboardCount(data.feedbackPending);
  if (publicationCount > 0) {
    items.push({
      id: "publication",
      title: "공개 기록과 피드백 마감",
      helper: `공개 또는 피드백 문서 대기 ${publicationCount}건의 정확한 회차를 선택해 주세요.`,
      count: publicationCount,
      tone: "accent",
      href: "/app/host/sessions?needsAttention=true",
      actionLabel: "모임 기록에서 선택",
    });
  }

  if (items.length === 0) {
    return [{
      id: "stable",
      title: "지금 처리할 긴급 항목이 없습니다",
      helper: "이번 모임과 운영 기록이 안정적인 상태입니다.",
      count: 0,
      tone: "ok",
      href: session ? hostSessionEditHref(session.sessionId) : null,
      actionLabel: session ? "모임 정보 확인" : null,
    }];
  }

  return items.slice(0, 3);
}

export function getHostDashboardChecklistView(
  checklist: HostChecklistItem[],
): HostDashboardChecklistView {
  if (checklist.length <= 3) {
    return {
      highlighted: checklist,
      all: checklist,
    };
  }

  const pendingIndex = checklist.findIndex((item) => item.state === "pending");
  if (pendingIndex < 0) {
    return {
      highlighted: checklist.slice(0, 3),
      all: checklist,
    };
  }

  const start = Math.min(Math.max(pendingIndex - 1, 0), checklist.length - 3);
  return {
    highlighted: checklist.slice(start, start + 3),
    all: checklist,
  };
}

const seoulCalendar = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
});

export function formatHostSessionDday(sessionDate: string, now: Date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sessionDate) || !Number.isFinite(now.getTime())) return null;
  const target = Date.parse(sessionDate);
  if (!Number.isFinite(target) || new Date(target).toISOString().slice(0, 10) !== sessionDate) return null;
  const parts = seoulCalendar.formatToParts(now);
  const part = (type: "year" | "month" | "day") => Number(parts.find(item => item.type === type)?.value);
  const today = Date.UTC(part("year"), part("month") - 1, part("day"));
  const diffDays = (target - today) / 86_400_000;

  if (diffDays === 0) {
    return "D-day";
  }

  return diffDays > 0 ? `D-${diffDays}` : `D+${Math.abs(diffDays)}`;
}

export type HostMeetingNextStep = "attendance" | "closing";

export function getHostMeetingNextStep(
  session: {
    date: string;
    attendees: ReadonlyArray<{ attendanceStatus: string; participationStatus?: string }>;
  },
  now = new Date(),
): HostMeetingNextStep | null {
  const dday = formatHostSessionDday(session.date, now);
  if (dday !== "D-day" && !dday?.startsWith("D+")) return null;
  return session.attendees.some((member) =>
    (member.participationStatus ?? "ACTIVE") === "ACTIVE" && member.attendanceStatus === "UNKNOWN")
    ? "attendance"
    : "closing";
}

export type HostUpcomingSessionTiming = {
  state: "upcoming" | "today" | "overdue" | "unknown";
  statusLabel: "예정" | "오늘" | "일정 지남" | "일정 확인";
  editLabel: "모임 편집" | "날짜 수정";
};

export function getHostUpcomingSessionTiming(
  sessionDate: string,
  now = new Date(),
): HostUpcomingSessionTiming {
  const dday = formatHostSessionDday(sessionDate, now);

  if (dday === null) {
    return { state: "unknown", statusLabel: "일정 확인", editLabel: "날짜 수정" };
  }
  if (dday === "D-day") {
    return { state: "today", statusLabel: "오늘", editLabel: "모임 편집" };
  }
  if (dday.startsWith("D-")) {
    return { state: "upcoming", statusLabel: "예정", editLabel: "모임 편집" };
  }
  return { state: "overdue", statusLabel: "일정 지남", editLabel: "날짜 수정" };
}

export function nextDraft(sessions: HostSessionListItem[], now = new Date()) {
  const dated = sessions.map(session => ({ session, timing: getHostUpcomingSessionTiming(session.date, now) }));
  const upcoming = dated.filter(({ timing }) => timing.state === "today" || timing.state === "upcoming");
  const compare = (a: typeof dated[number], b: typeof dated[number]) =>
    a.session.date.localeCompare(b.session.date) || a.session.startTime.localeCompare(b.session.startTime);
  return upcoming.sort(compare)[0] ?? dated.sort(compare).at(-1);
}

export function getHostDashboardSessionPhase(
  session: HostDashboardCurrentSession | null,
  now = new Date(),
): HostDashboardSessionPhase {
  if (!session) {
    return {
      eyebrow: "EMPTY",
      title: "열린 모임 없음",
      status: "모임 필요",
      helper: "모임을 등록한 뒤 시작하면 참석 응답과 질문 작성이 열립니다.",
      tone: "default",
    };
  }

  const dday = formatHostSessionDday(session.date, now);

  if (dday === "D-day") {
    return {
      eyebrow: `No.${String(session.sessionNumber).padStart(2, "0")} · D-day`,
      title: "오늘 진행 모임",
      status: "진행 중",
      helper: "참석 응답, 읽기 진행률, 미팅 링크를 바로 확인해야 합니다.",
      tone: "warn",
    };
  }

  if (dday?.startsWith("D-")) {
    return {
      eyebrow: `No.${String(session.sessionNumber).padStart(2, "0")} · ${dday}`,
      title: "다가오는 모임",
      status: "준비 중",
      helper: "책 정보, 일정, 참석 응답, 질문 작성 현황을 준비합니다.",
      tone: "accent",
    };
  }

  return {
    eyebrow: `No.${String(session.sessionNumber).padStart(2, "0")} · ${dday ?? "일정 확인"}`,
    title: "종료일이 지난 열린 모임",
    status: "마감 필요",
    helper: "출석 확정, 공개 요약, 피드백 문서 등록을 마무리해야 합니다.",
    tone: "warn",
  };
}

export function getHostDashboardParticipation(session: Pick<HostDashboardCurrentSession, "attendees"> | null) {
  const participants = (session?.attendees ?? []).filter(
    (attendee) => (attendee.participationStatus ?? "ACTIVE") === "ACTIVE",
  );

  return {
    participantCount: participants.length,
    goingCount: participants.filter((attendee) => attendee.rsvpStatus === "GOING").length,
    attendedCount: participants.filter((attendee) => attendee.attendanceStatus === "ATTENDED").length,
    noResponseCount: participants.filter((attendee) => attendee.rsvpStatus === "NO_RESPONSE").length,
  };
}

export function getHostDashboardSessionMetrics(session: HostDashboardCurrentSession): HostDashboardSessionMetric[] {
  const { participantCount, goingCount, attendedCount } = getHostDashboardParticipation(session);
  const ofParticipants = (count: number) => participantCount > 0 ? `${count}/${participantCount}` : "0명";

  return [
    ["참석 예정", ofParticipants(goingCount)],
    ["출석", ofParticipants(attendedCount)],
    ["질문", `${session.board.questions.length}개`],
  ];
}

export function getHostDashboardPublicationFeedbackRows(
  data: HostDashboardData,
): HostDashboardPublicationFeedbackRow[] {
  const publishPending = nonNegativeDashboardCount(data.publishPending);
  const feedbackPending = nonNegativeDashboardCount(data.feedbackPending);

  return [
    {
      label: "공개 기록",
      value: publishPending > 0 ? `${publishPending}개 대기` : "대기 없음",
      helper: publishPending > 0 ? "공개 요약과 하이라이트 편집이 필요합니다." : "공개 대기 중인 이전 모임이 없습니다.",
      tone: publishPending > 0 ? "accent" : "ok",
    },
    {
      label: "피드백 문서",
      value: feedbackPending > 0 ? `${feedbackPending}개 대기` : "대기 없음",
      helper: feedbackPending > 0 ? "회차 모임 기록 패키지 저장이 필요합니다." : "문서 등록 대기 중인 이전 모임이 없습니다.",
      tone: feedbackPending > 0 ? "warn" : "ok",
    },
  ];
}

export function getMissingCurrentSessionMembersSummary(
  data: HostDashboardData,
  resolvedMemberIds: Set<string>,
): MissingCurrentSessionMembersSummary | null {
  const members = (data.currentSessionMissingMembers ?? []).filter(
    (member) => !resolvedMemberIds.has(member.membershipId),
  );
  const count = data.currentSessionMissingMembers
    ? members.length
    : Math.max(0, (data.currentSessionMissingMemberCount ?? 0) - resolvedMemberIds.size);

  if (count <= 0) {
    return null;
  }

  return {
    count,
    members,
  };
}

function withReadingLoop(
  action: Omit<HostDashboardNextOperationAction, "loopState" | "loopLabel" | "loopBridge">,
  session: HostDashboardCurrentSession | null,
  data: HostDashboardData,
  missingMembers: MissingCurrentSessionMembersSummary | null,
): HostDashboardNextOperationAction {
  const loopState = deriveReadingLoopState({
    hasCurrentSession: session !== null,
    hostBlockerCount:
      (missingMembers?.count ?? 0) +
      nonNegativeDashboardCount(data.rsvpPending) +
      nonNegativeDashboardCount(data.checkinMissing) +
      nonNegativeDashboardCount(data.publishPending) +
      nonNegativeDashboardCount(data.feedbackPending),
    memberCanWrite: false,
    sessionDate: session?.date,
  });

  return {
    ...action,
    loopState,
    loopLabel: READING_LOOP_LABELS[loopState],
    loopBridge: loopState === "HOST_SETUP_REQUIRED"
      ? "모임 정보와 멤버, 공개 범위를 확인해 주세요."
      : readingLoopDescription(loopState),
  };
}

export function getHostDashboardNextOperationAction(
  session: HostDashboardCurrentSession | null,
  data: HostDashboardData,
  missingMembers: MissingCurrentSessionMembersSummary | null,
): HostDashboardNextOperationAction {
  if (missingMembers) {
    return withReadingLoop(
      {
        title: "새 멤버의 이번 모임 참여 여부 결정",
        helper: "멤버 승인 직후 이번 모임 참석 명단과 비교해 확인된 항목입니다. 아래 알림에서 바로 처리할 수 있습니다.",
        href: null,
        label: "알림에서 처리",
        unavailableReason: "아래 멤버별 버튼으로 처리하면 이 알림에서 사라집니다.",
      },
      session,
      data,
      missingMembers,
    );
  }

  if (!session) {
    return withReadingLoop(
      {
        title: "새 모임 만들기",
        helper: "운영을 시작하려면 책, 일정, 장소 또는 링크를 먼저 확정해야 합니다.",
        href: null,
        unavailableReason: "아래 모임 준비 문서에서 새 모임 만들기를 사용하세요.",
      },
      session,
      data,
      missingMembers,
    );
  }

  const rsvpPending = nonNegativeDashboardCount(data.rsvpPending);
  if (rsvpPending > 0) {
    return withReadingLoop(
      {
        title: "참석 의사 미응답 확인",
        helper: `아직 ${rsvpPending}명이 응답하지 않았습니다. 리마인더 자동 발송은 연결되지 않았으므로 멤버 상태를 수동 확인하세요.`,
        href: hostSessionEditHref(session.sessionId),
        label: "모임 정보 열기",
      },
      session,
      data,
      missingMembers,
    );
  }

  const checkinMissing = nonNegativeDashboardCount(data.checkinMissing);
  if (checkinMissing > 0) {
    return withReadingLoop(
      {
        title: "읽기 진행률과 질문 작성 현황 확인",
        helper: `읽기 진행률 미작성 ${checkinMissing}명이 있습니다. 참석 명단과 질문 수를 같이 확인하세요.`,
        href: hostSessionEditHref(session.sessionId),
        label: "모임 정보 열기",
      },
      session,
      data,
      missingMembers,
    );
  }

  if (nonNegativeDashboardCount(data.publishPending) > 0) {
    return withReadingLoop(
      {
        title: "공개 요약 정리",
        helper: "공개 대기 건수는 여러 모임을 합산한 값입니다. 현재 열린 모임으로 바로 이동하지 말고 모임 기록에서 정확한 회차를 선택하세요.",
        href: null,
        label: "모임 기록에서 선택",
        unavailableReason: "대시보드는 집계 건수만 제공하므로 특정 모임 정보를 바로 열 수 없습니다.",
      },
      session,
      data,
      missingMembers,
    );
  }

  if (nonNegativeDashboardCount(data.feedbackPending) > 0) {
    return withReadingLoop(
      {
        title: "피드백 문서 등록",
        helper: "피드백 문서 대기 건수는 여러 모임을 합산한 값입니다. 현재 열린 모임으로 바로 이동하지 말고 모임 기록에서 정확한 회차를 선택하세요.",
        href: null,
        label: "모임 기록에서 선택",
        unavailableReason: "대시보드는 집계 건수만 제공하므로 특정 모임 정보를 바로 열 수 없습니다.",
      },
      session,
      data,
      missingMembers,
    );
  }

  return withReadingLoop(
    {
      title: "대기 중인 운영 항목 없음",
      helper: "이번 모임의 운영 흐름이 안정적입니다. 다음 변경은 모임 정보에서 기록하세요.",
      href: hostSessionEditHref(session.sessionId),
      label: "모임 정보 확인",
    },
    session,
    data,
    missingMembers,
  );
}

export function getHostDashboardChecklist(
  session: HostDashboardCurrentSession | null,
  data: HostDashboardData,
): HostChecklistItem[] {
  const rsvpPending = nonNegativeDashboardCount(data.rsvpPending);
  const publishPending = nonNegativeDashboardCount(data.publishPending);
  const feedbackPending = nonNegativeDashboardCount(data.feedbackPending);
  const hasSession = session !== null;
  const hasCoreSessionInfo = Boolean(
    session?.bookTitle.trim() && session.bookAuthor.trim() && session.date && session.startTime && session.locationLabel.trim(),
  );
  const hasMeetingUrl = Boolean(session?.meetingUrl?.trim());
  const rsvpAndMeetingReady = hasSession && rsvpPending === 0 && hasMeetingUrl;
  const rsvpMeetingHelper = !hasSession
    ? "모임을 만들면 참석 의사와 미팅 URL을 확인할 수 있습니다."
    : rsvpAndMeetingReady
      ? "참석 의사와 미팅 URL이 준비됐습니다."
      : [rsvpPending > 0 ? `참석 의사 미응답 ${rsvpPending}명` : null, hasMeetingUrl ? null : "미팅 URL 없음"]
          .filter(Boolean)
          .join(" · ");

  return [
    {
      id: "session-basics",
      when: "7일 전",
      title: "책 정보와 일정 점검",
      helper: hasSession ? "이번 모임 정보 기준으로 계산합니다." : "모임을 만들면 상태를 확인할 수 있습니다.",
      state: !hasSession ? "guidance" : hasCoreSessionInfo ? "complete" : "pending",
      statusLabel: !hasSession ? "안내" : hasCoreSessionInfo ? "완료" : "확인 필요",
    },
    {
      id: "question-guide",
      when: "3일 전",
      title: "질문 작성 안내",
      helper: "안내 발송 여부를 확인하는 기능이 아직 연결되지 않아 운영 가이드로 표시합니다.",
      state: "guidance",
      statusLabel: "안내",
    },
    {
      id: "question-reminder",
      when: "1일 전",
      title: "질문 제출 마감 리마인더",
      helper: HOST_DASHBOARD_REMINDER_UNAVAILABLE_REASON,
      state: "guidance",
      statusLabel: "안내",
      action: {
        label: "지금 발송",
        unavailableReason: HOST_DASHBOARD_REMINDER_UNAVAILABLE_REASON,
      },
    },
    {
      id: "rsvp-meeting",
      when: "당일",
      title: "참석 응답과 미팅 URL 점검",
      helper: rsvpMeetingHelper,
      state: !hasSession ? "guidance" : rsvpAndMeetingReady ? "complete" : "pending",
      statusLabel: !hasSession ? "안내" : rsvpAndMeetingReady ? "완료" : "확인 필요",
    },
    {
      id: "publication",
      when: "1일 후",
      title: "공개 요약과 하이라이트 편집",
      helper: publishPending > 0 ? `공개 대기 모임 ${publishPending}개` : "공개 대기 중인 이전 모임이 없습니다.",
      state: publishPending > 0 ? "pending" : "guidance",
      statusLabel: publishPending > 0 ? "확인 필요" : "안내",
    },
    {
      id: "feedback",
      when: "3~5일 후",
      title: "피드백 문서 등록",
      helper: feedbackPending > 0 ? `피드백 문서 등록 대기 ${feedbackPending}개` : "피드백 문서 등록 대기 중인 이전 모임이 없습니다.",
      state: feedbackPending > 0 ? "pending" : "guidance",
      statusLabel: feedbackPending > 0 ? "확인 필요" : "안내",
    },
  ];
}
