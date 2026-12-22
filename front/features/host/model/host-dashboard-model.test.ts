import { describe, expect, it } from "vitest";
import {
  getHostDashboardChecklist,
  getHostDashboardChecklistView,
  getHostDashboardLedgerMetrics,
  getHostDashboardNextOperationAction,
  getHostDashboardParticipation,
  getHostDashboardPriorityItems,
  getHostDashboardSessionMetrics,
  getHostMeetingNextStep,
  getHostUpcomingSessionTiming,
  type HostDashboardCurrentSession,
  type HostDashboardData,
  type MissingCurrentSessionMembersSummary,
} from "./host-dashboard-model";

describe("getHostUpcomingSessionTiming", () => {
  const now = new Date(2026, 7, 1, 12, 0, 0);

  it.each([
    ["2026-08-20", { state: "upcoming", statusLabel: "예정", editLabel: "모임 편집" }],
    ["2026-08-01", { state: "today", statusLabel: "오늘", editLabel: "모임 편집" }],
    ["2026-05-19", { state: "overdue", statusLabel: "일정 지남", editLabel: "날짜 수정" }],
    ["invalid", { state: "unknown", statusLabel: "일정 확인", editLabel: "날짜 수정" }],
  ] as const)("projects the timing state for %s", (date, expected) => {
    expect(getHostUpcomingSessionTiming(date, now)).toEqual(expected);
  });
});

const cleanDashboard = {
  rsvpPending: 0,
  checkinMissing: 0,
  publishPending: 0,
  feedbackPending: 0,
} satisfies HostDashboardData;

const currentSession = {
  sessionId: "session-7",
  sessionNumber: 7,
  bookTitle: "테스트 책",
  bookAuthor: "테스트 저자",
  date: "2026-06-17",
  startTime: "20:00",
  locationLabel: "온라인",
  meetingUrl: "https://meet.google.com/readmates-host",
  myCheckin: {
    readingProgress: 62,
  },
  attendees: [
    {
      rsvpStatus: "GOING",
      attendanceStatus: "UNKNOWN",
    },
  ],
  board: {
    questions: [],
  },
} satisfies HostDashboardCurrentSession;

describe("getHostDashboardSessionMetrics", () => {
  type Attendee = HostDashboardCurrentSession["attendees"][number];
  const metrics = (attendees: Attendee[], questions: unknown[] = []) =>
    getHostDashboardSessionMetrics({ ...currentSession, attendees, board: { questions } });

  it("counts a confirmed attendee who never answered the RSVP", () => {
    expect(metrics([{ rsvpStatus: "NO_RESPONSE", attendanceStatus: "ATTENDED" }])).toEqual([
      ["참석 예정", "0/1"],
      ["출석", "1/1"],
      ["질문", "0개"],
    ]);
  });

  it("does not count a planned or absent member as attended", () => {
    expect(metrics([
      { rsvpStatus: "GOING", attendanceStatus: "ABSENT" },
      { rsvpStatus: "GOING", attendanceStatus: "UNKNOWN" },
      { rsvpStatus: "MAYBE", attendanceStatus: "ATTENDED" },
      { rsvpStatus: "DECLINED", attendanceStatus: "UNKNOWN" },
    ])).toEqual([
      ["참석 예정", "2/4"],
      ["출석", "1/4"],
      ["질문", "0개"],
    ]);
  });

  it("leaves removed members out of every participant count", () => {
    const attendees: Attendee[] = [
      { rsvpStatus: "GOING", attendanceStatus: "ATTENDED", participationStatus: "ACTIVE" },
      { rsvpStatus: "GOING", attendanceStatus: "ATTENDED", participationStatus: "REMOVED" },
      { rsvpStatus: "NO_RESPONSE", attendanceStatus: "UNKNOWN", participationStatus: "REMOVED" },
    ];

    expect(metrics(attendees).slice(0, 2)).toEqual([
      ["참석 예정", "1/1"],
      ["출석", "1/1"],
    ]);
    expect(getHostDashboardParticipation({ attendees })).toEqual({
      participantCount: 1,
      goingCount: 1,
      attendedCount: 1,
      noResponseCount: 0,
    });
  });

  it("shows submitted questions without a capacity and ignores the host's own reading progress", () => {
    const attendees: Attendee[] = [
      { rsvpStatus: "GOING", attendanceStatus: "UNKNOWN" },
      { rsvpStatus: "GOING", attendanceStatus: "UNKNOWN" },
    ];
    const session = { ...currentSession, attendees, board: { questions: [{}, {}, {}] } };

    expect(getHostDashboardSessionMetrics(session)).toContainEqual(["질문", "3개"]);
    expect(getHostDashboardSessionMetrics(session).map(([label]) => label)).not.toContain("읽기");
    expect(getHostDashboardSessionMetrics({ ...session, myCheckin: null }))
      .toEqual(getHostDashboardSessionMetrics(session));
  });

  it("does not show a ratio when nobody is participating", () => {
    expect(metrics([])).toEqual([
      ["참석 예정", "0명"],
      ["출석", "0명"],
      ["질문", "0개"],
    ]);
  });
});

describe("getHostDashboardNextOperationAction", () => {
  it("marks missing current-session members as host setup required in the reading loop", () => {
    const missingMembers = {
      count: 1,
      members: [
        {
          membershipId: "membership-new",
          displayName: "새 멤버",
          email: "new-member@example.com",
        },
      ],
    } satisfies MissingCurrentSessionMembersSummary;

    expect(getHostDashboardNextOperationAction(currentSession, cleanDashboard, missingMembers)).toMatchObject({
      title: "새 멤버의 이번 모임 참여 여부 결정",
      loopState: "HOST_SETUP_REQUIRED",
      loopLabel: "운영 준비",
      loopBridge: "모임 정보와 멤버, 공개 범위를 확인해 주세요.",
    });
  });

  it("keeps pending host operation counts in host setup state", () => {
    expect(
      getHostDashboardNextOperationAction(
        currentSession,
        {
          ...cleanDashboard,
          rsvpPending: 2,
        },
        null,
      ),
    ).toMatchObject({
      title: "참석 의사 미응답 확인",
      loopState: "HOST_SETUP_REQUIRED",
      loopLabel: "운영 준비",
    });
  });

  it("marks a clean current session as ready in the reading loop", () => {
    expect(getHostDashboardNextOperationAction(currentSession, cleanDashboard, null)).toMatchObject({
      title: "대기 중인 운영 항목 없음",
      loopState: "SESSION_READY",
      loopLabel: "모임 준비됨",
      loopBridge: "호스트 운영과 멤버 준비가 큰 문제 없이 모임을 기다릴 수 있는 상태입니다.",
    });
  });
});

describe("getHostDashboardPriorityItems", () => {
  it("orders actionable sources and caps the board at three items", () => {
    const items = getHostDashboardPriorityItems({
      session: currentSession,
      data: {
        ...cleanDashboard,
        rsvpPending: 4,
        publishPending: 2,
      },
      missingMembers: {
        count: 1,
        members: [],
      },
      notifications: {
        pending: 0,
        failed: 1,
        dead: 0,
        sentLast24h: 0,
        latestFailures: [],
      },
      recordAttention: {
        items: [],
        summary: {
          needsAttentionCount: 2,
          incompletePublishedCount: 1,
          draftCount: 1,
        },
      },
    });

    expect(items.map((item) => item.id)).toEqual([
      "missing-members",
      "notification-failure",
      "current-session",
    ]);
  });

  it("returns one stable action when every normalized count is zero", () => {
    expect(
      getHostDashboardPriorityItems({
        session: currentSession,
        data: {
          rsvpPending: -1,
          checkinMissing: -2,
          publishPending: -3,
          feedbackPending: -4,
        },
        missingMembers: null,
        notifications: {
          pending: 0,
          failed: 0,
          dead: 0,
          sentLast24h: 0,
          latestFailures: [],
        },
        recordAttention: {
          items: [],
          summary: {
            needsAttentionCount: 0,
            incompletePublishedCount: 0,
            draftCount: 0,
          },
        },
      }),
    ).toMatchObject([
      {
        id: "stable",
        count: 0,
        tone: "ok",
        href: "/app/host/sessions/session-7/edit",
      },
    ]);
  });
});

describe("record attention target", () => {
  const item = {
    sessionId: "session/6",
    sessionNumber: 6,
    title: "6회차",
    bookTitle: "지난 책",
    bookAuthor: "테스트 저자",
    bookImageUrl: null,
    date: "2026-05-20",
    startTime: "20:00",
    endTime: "22:00",
    locationLabel: "온라인",
    state: "CLOSED" as const,
    visibility: "MEMBER" as const,
    recordStatus: "INCOMPLETE" as const,
    needsAttention: true,
    hasDraft: false,
    liveRevision: 0,
    draftRevision: null,
    lastModifiedAt: null,
  };
  const attentionItem = (needsAttentionCount: number, items = [item]) => getHostDashboardPriorityItems({
    session: null,
    data: cleanDashboard,
    missingMembers: null,
    notifications: { pending: 0, failed: 0, dead: 0, sentLast24h: 0, latestFailures: [] },
    recordAttention: {
      items,
      summary: { needsAttentionCount, incompletePublishedCount: 0, draftCount: 0 },
    },
  }).find(({ id }) => id === "record-attention");

  it("opens the only session that needs attention", () => {
    expect(attentionItem(1)).toMatchObject({
      href: "/app/host/sessions/session%2F6/edit",
      actionLabel: "모임 기록 열기",
      helper: "6회차의 공개 기록 또는 저장 내용을 확인해 주세요.",
    });
  });

  it("keeps the filtered list when there are several sessions or the row is unavailable", () => {
    expect(attentionItem(2)?.href).toBe("/app/host/sessions?needsAttention=true");
    expect(attentionItem(1, [])?.href).toBe("/app/host/sessions?needsAttention=true");
  });
});

describe("getHostMeetingNextStep", () => {
  const now = new Date("2026-06-17T12:00:00+09:00");
  const unknown = { attendanceStatus: "UNKNOWN", participationStatus: "ACTIVE" };
  const attended = { attendanceStatus: "ATTENDED", participationStatus: "ACTIVE" };
  const removed = { attendanceStatus: "UNKNOWN", participationStatus: "REMOVED" };

  it.each([
    ["before the meeting", "2026-06-18", [unknown], null],
    ["on the day with attendance left", "2026-06-17", [attended, unknown], "attendance"],
    ["after the meeting with attendance left", "2026-06-16", [unknown], "attendance"],
    ["after attendance is confirmed", "2026-06-16", [attended], "closing"],
    ["when only a removed member is unconfirmed", "2026-06-16", [attended, removed], "closing"],
    ["with an unreadable date", "invalid", [unknown], null],
  ] as const)("selects the step %s", (_case, date, attendees, expected) => {
    expect(getHostMeetingNextStep({ date, attendees }, now)).toBe(expected);
  });
});

describe("getHostDashboardLedgerMetrics", () => {
  it("normalizes negative counts without hiding a record-query error", () => {
    expect(
      getHostDashboardLedgerMetrics(
        {
          rsvpPending: -1,
          checkinMissing: -2,
          publishPending: -3,
          feedbackPending: -4,
        },
        {
          items: [],
          summary: {
            needsAttentionCount: -5,
            incompletePublishedCount: 0,
            draftCount: -6,
          },
        },
      ).map((metric) => metric.value),
    ).toEqual([0, 0, 0, 0, 0]);

    expect(
      getHostDashboardLedgerMetrics(cleanDashboard, null)
        .find((metric) => metric.id === "record"),
    ).toMatchObject({
      value: 0,
      stateLabel: "불러오기 실패",
      tone: "warn",
    });
  });
});

describe("getHostDashboardChecklistView", () => {
  it("shows the pending step with adjacent context and retains the full timeline", () => {
    const all = getHostDashboardChecklist(currentSession, {
      ...cleanDashboard,
      rsvpPending: 2,
    });
    const view = getHostDashboardChecklistView(all);

    expect(view.all).toEqual(all);
    expect(view.highlighted).toHaveLength(3);
    expect(view.highlighted.map((item) => item.id)).toEqual([
      "question-reminder",
      "rsvp-meeting",
      "publication",
    ]);
  });
});
