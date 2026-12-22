import { readFileSync } from "node:fs";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { findUnnamedInteractiveElements } from "@/shared/testing/accessibility-checks";
import HostDashboard from "./host-dashboard";

type HostDashboardProps = Parameters<typeof HostDashboard>[0];

const currentSession = {
  currentSession: {
    sessionId: "session-9",
    sessionNumber: 9,
    title: "9회차 모임 · 돈의 심리학",
    bookTitle: "돈의 심리학 (당신은 왜 부자가 되지 못했는가)",
    bookAuthor: "모건 하우절",
    bookLink: null,
    bookImageUrl: null,
    date: "2026-07-15",
    startTime: "20:00",
    endTime: "22:00",
    locationLabel: "온라인",
    meetingUrl: null,
    meetingPasscode: null,
    questionDeadlineAt: "2026-07-14T14:59:00Z",
    myRsvpStatus: "GOING" as const,
    myCheckin: { readingProgress: 100 },
    myQuestions: [],
    myOneLineReview: null,
    myLongReview: null,
    board: {
      questions: [{
        priority: 1,
        text: "돈을 대하는 태도는 어떻게 만들어지는가?",
        draftThought: null,
        authorName: "호스트",
        authorShortName: "호스트",
        avatarKey: "star-notebook",
      }],
      longReviews: [],
    },
    attendees: [
      {
        membershipId: "membership-host",
        avatarKey: "star-notebook",
        displayName: "호스트",
        accountName: "호스트",
        role: "HOST" as const,
        rsvpStatus: "GOING" as const,
        attendanceStatus: "UNKNOWN" as const,
      },
      {
        membershipId: "membership-member",
        avatarKey: "banana-green-book",
        displayName: "멤버",
        accountName: "멤버",
        role: "MEMBER" as const,
        rsvpStatus: "NO_RESPONSE" as const,
        attendanceStatus: "UNKNOWN" as const,
      },
    ],
  },
} satisfies NonNullable<HostDashboardProps["current"]>;

const dashboard = {
  rsvpPending: 0,
  checkinMissing: 0,
  publishPending: 0,
  feedbackPending: 0,
} satisfies HostDashboardProps["data"];

const hostSessions = {
  items: [],
  nextCursor: null,
} satisfies HostDashboardProps["hostSessions"];

const draftHostSessions = {
  items: [{
    sessionId: "session-next",
    sessionNumber: 8,
    title: "다음 모임",
    bookTitle: "다음 책",
    bookAuthor: "테스트 저자",
    bookImageUrl: null,
    date: "2026-08-20",
    startTime: "20:00",
    endTime: "22:00",
    locationLabel: "온라인",
    state: "DRAFT" as const,
    visibility: "HOST_ONLY" as const,
    accessScope: "HOST_ONLY" as const,
    siteVisibility: "HIDDEN" as const,
  }],
  nextCursor: null,
} satisfies HostDashboardProps["hostSessions"];

const actions = {
  updateCurrentSessionParticipation: async () => undefined,
  updateSessionAccessScope: async () => undefined,
  openSession: async () => undefined,
  loadHostSessions: async () => ({ items: [], nextCursor: null }),
} satisfies HostDashboardProps["actions"];

describe("HostDashboard", () => {
  it("marks operational values as mono tabular ledger numbers while headings stay sans", () => {
    const stylesheet = document.createElement("style");
    stylesheet.textContent = readFileSync("src/styles/globals.css", "utf8");
    document.head.append(stylesheet);

    try {
      const { container } = render(
        <HostDashboard
          data={{
            ...dashboard,
            rsvpPending: 2,
            checkinMissing: 1,
            publishPending: 3,
            feedbackPending: 4,
          }}
          current={{ currentSession: null }}
          hostSessions={hostSessions}
          actions={actions}
        />,
      );

      const ledgerValues = Array.from(
        container.querySelectorAll<HTMLElement>(".rm-host-ledger__metric strong"),
      );
      expect(ledgerValues.length).toBeGreaterThan(0);
      for (const value of ledgerValues) {
        expect(value).toHaveClass("ledger-number");
        expect(getComputedStyle(value).fontFamily).toBe("var(--f-mono)");
        expect(getComputedStyle(value).fontVariantNumeric).toBe("tabular-nums");
      }
      expect(screen.getByRole("heading", { name: "모임 운영", level: 1 })).not.toHaveClass(
        "ledger-number",
      );
      for (const value of container.querySelectorAll(".ledger-number")) {
        expect(value.textContent).toMatch(/(?:No\.\d+|\d)/);
      }
    } finally {
      stylesheet.remove();
    }
  });

  it("uses the approved priority-ledger hierarchy without the global two-column grid", () => {
    const { container } = render(
      <HostDashboard
        data={{
          ...dashboard,
          rsvpPending: 2,
          publishPending: 1,
        }}
        current={{ currentSession: null }}
        hostSessions={draftHostSessions}
        actions={actions}
      />,
    );

    const desktop = container.querySelector(".rm-host-dashboard-desktop");
    expect(desktop).not.toBeNull();
    const desktopView = desktop as HTMLElement;

    expect(within(desktopView).getByRole("region", { name: "오늘의 운영" })).toBeInTheDocument();
    for (const title of ["확인할 항목", "다음 모임과 운영 흐름", "운영 도구"]) {
      const disclosure = within(desktopView).getByText(title).closest("details");
      expect(disclosure).toHaveClass("rm-host-desktop-disclosure");
      expect(disclosure).not.toHaveAttribute("open");
    }
    expect(desktopView.querySelector(".home-grid")).toBeNull();
  });

  it("keeps primary work direct while preserving secondary actions in closed disclosures", () => {
    const { container } = render(
      <HostDashboard
        data={{
          ...dashboard,
          rsvpPending: 2,
          publishPending: 1,
        }}
        current={{ currentSession: null }}
        hostSessions={draftHostSessions}
        actions={actions}
      />,
    );

    const desktop = container.querySelector(".rm-host-dashboard-desktop");
    expect(desktop).not.toBeNull();
    const desktopView = desktop as HTMLElement;
    const today = within(desktopView).getByRole("region", { name: "오늘의 운영" });

    expect(within(today).getByRole("article", { name: "이번 모임" })).toBeInTheDocument();
    expect(within(today).getByRole("region", { name: "지금 할 일" })).toBeInTheDocument();
    expect(today.closest("details")).toBeNull();

    const ledger = within(desktopView).getByText("확인할 항목").closest("details");
    const lifecycle = within(desktopView).getByText("다음 모임과 운영 흐름").closest("details");
    const tools = within(desktopView).getByText("운영 도구").closest("details");

    expect(ledger).not.toHaveAttribute("open");
    expect(lifecycle).not.toHaveAttribute("open");
    expect(tools).not.toHaveAttribute("open");
    expect(within(ledger as HTMLElement).getByText("마감·공개·피드백 상태")).toBeInTheDocument();
    expect(within(lifecycle as HTMLElement).getByText("예정 모임·운영 일정")).toBeInTheDocument();
    expect(within(tools as HTMLElement).getByText("알림·멤버·초대·AI 설정")).toBeInTheDocument();
    expect(
      within(ledger as HTMLElement).getByRole("link", {
        name: "모임 기록 전체 보기",
        hidden: true,
      }),
    ).toHaveAttribute("href", "/app/host/sessions");
    expect(
      within(lifecycle as HTMLElement).getByRole("button", {
        name: /현재로 시작/,
        hidden: true,
      }),
    ).toBeInTheDocument();
    expect(
      within(tools as HTMLElement).getByRole("link", {
        name: "멤버 보기",
        hidden: true,
      }),
    ).toHaveAttribute("href", "/app/host/members");
  });

  it("keeps one creation action on mobile without duplicate priorities", () => {
    const { container } = render(
      <HostDashboard
        data={{
          ...dashboard,
          rsvpPending: 2,
        }}
        current={{ currentSession: null }}
        hostSessions={hostSessions}
        actions={actions}
      />,
    );

    const mobileText = container.querySelector(".rm-host-dashboard-mobile")?.textContent ?? "";
    const mobile = container.querySelector(".rm-host-dashboard-mobile") as HTMLElement;
    expect(within(mobile).getByRole("link", { name: "새 모임 만들기" })).toBeVisible();
    expect(mobileText.indexOf("이번 모임")).toBeGreaterThanOrEqual(0);
    expect(mobileText).not.toContain("지금 할 일");
    expect(within(mobile).getByText("확인할 운영 항목")).toBeInTheDocument();
    expect(within(mobile).getByText("예정 모임", { exact: true })).toBeInTheDocument();
    expect(within(mobile).getByText(/전체 운영 일정/)).toBeInTheDocument();
    expect(within(mobile).queryByText("다음 모임과 운영 흐름")).not.toBeInTheDocument();
  });

  it("summarizes the highest mobile ledger item in the disclosure", () => {
    const { container } = render(
      <HostDashboard
        data={{ ...dashboard, rsvpPending: 4, checkinMissing: 2 }}
        current={currentSession}
        hostSessions={hostSessions}
        actions={actions}
      />,
    );

    const mobile = container.querySelector(".rm-host-dashboard-mobile") as HTMLElement;
    const disclosure = within(mobile).getByText("확인할 운영 항목").closest("details") as HTMLElement;
    expect(within(disclosure).getByText("6건")).toBeInTheDocument();
    expect(within(disclosure).getByText(/참석 의사.*4건/)).toBeInTheDocument();
  });

  it("groups mobile current-session content and removes duplicate attendance copy", () => {
    const { container } = render(
      <HostDashboard
        data={{ ...dashboard, rsvpPending: 1 }}
        current={currentSession}
        hostSessions={hostSessions}
        actions={actions}
      />,
    );

    const mobile = container.querySelector(".rm-host-dashboard-mobile") as HTMLElement;
    const card = within(mobile).getByRole("article", { name: "이번 모임 요약" });
    const head = card.querySelector(".rm-host-dashboard-mobile__session-head") as HTMLElement;
    const note = head.querySelector(".rm-host-dashboard-mobile__session-note") as HTMLElement;

    expect(head).toBeInTheDocument();
    expect(head).toHaveClass("rm-host-dashboard-mobile__session-head--with-action");
    expect(within(head).getByRole("group", { name: /No\.09/ })).not.toHaveTextContent("이번 모임");
    expect(note).toHaveTextContent("미응답 1명");
    expect(head).not.toHaveTextContent("참석 1명");
    const openLink = within(card).getByRole("link", { name: "모임 정보 열기" });
    expect(openLink).toHaveAttribute(
      "href",
      "/app/host/sessions/session-9/edit",
    );
    expect(openLink).toHaveClass(
      "rm-host-dashboard-mobile__session-cta",
      "rm-host-dashboard-mobile__session-cta--icon",
    );
    expect(openLink).not.toHaveTextContent("모임 정보 열기");

    const navigation = within(mobile).getByRole("navigation", { name: "이번 모임 운영" });
    expect(within(navigation).getByRole("heading", { name: /모임 전/ })).toContainElement(
      within(navigation).getByRole("link", { name: "초대장 관리" }),
    );
    expect(within(navigation).getByRole("heading", { name: "진행과 마감" })).toBeInTheDocument();
    expect(within(navigation).getByRole("link", { name: /기록과 AI 피드백/ }))
      .toHaveAttribute("href", "/app/host/sessions/session-9/edit?section=records&source=ai");

    for (const view of [mobile, container.querySelector(".rm-host-dashboard-desktop") as HTMLElement]) {
      const steps = within(view).getByRole("navigation", { name: "이번 모임 운영" });
      const priorities = within(view).getByRole("region", { name: "지금 할 일" });
      expect(steps.compareDocumentPosition(priorities) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }

    const state = mobile.querySelector(".rm-host-mobile-priority__state") as HTMLElement;
    expect(state.children).toHaveLength(2);
    expect(within(state).getByText("운영 준비")).toBeInTheDocument();
    expect(within(state).getByText(/모임 정보.*공개 범위/)).toBeInTheDocument();
  });

  it("keeps the mobile current-session empty state actionable", () => {
    const { container } = render(
      <HostDashboard
        data={dashboard}
        current={{ currentSession: null }}
        hostSessions={hostSessions}
        actions={actions}
      />,
    );

    const mobile = container.querySelector(".rm-host-dashboard-mobile") as HTMLElement;
    const card = within(mobile).getByRole("article", { name: "이번 모임 요약" });
    const head = card.querySelector(".rm-host-dashboard-mobile__session-head") as HTMLElement;
    expect(head).not.toHaveClass("rm-host-dashboard-mobile__session-head--with-action");
    expect(within(card).getByText("열린 모임 없음")).toBeInTheDocument();
    const createLink = within(card).getByRole("link", { name: "새 모임 만들기" });
    expect(createLink).toHaveClass(
      "rm-host-dashboard-mobile__session-cta",
      "rm-host-dashboard-mobile__session-cta--create",
    );
    expect(createLink).toHaveTextContent("새 모임 만들기");
  });

  it("renders headings without unnamed interactive elements", () => {
    const { container } = render(
      <HostDashboard
        data={dashboard}
        current={{ currentSession: null }}
        hostSessions={hostSessions}
        actions={actions}
      />,
    );

    expect(screen.getAllByRole("heading").length).toBeGreaterThan(0);
    expect(findUnnamedInteractiveElements(container)).toEqual([]);
  });

  it("renders the session-prep pace badge", () => {
    render(
      <HostDashboard
        data={dashboard}
        current={{ currentSession: null }}
        hostSessions={hostSessions}
        actions={actions}
      />,
    );

    expect(screen.getAllByLabelText(/준비 페이스:/).length).toBeGreaterThan(0);
  });

  it("saves guest access directly and reflects the successful result", async () => {
    const user = userEvent.setup();
    const directActions = {
      ...actions,
      updateSessionAccessScope: vi.fn(actions.updateSessionAccessScope),
    };
    render(
      <HostDashboard
        data={dashboard}
        current={{ currentSession: null }}
        hostSessions={draftHostSessions}
        actions={directActions}
      />,
    );

    await user.click(screen.getAllByRole("button", { name: /게스트 공개/ })[0]);
    await waitFor(() => expect(directActions.updateSessionAccessScope).toHaveBeenCalledWith("session-next", {
      accessScope: "GUEST_READABLE",
    }));
    expect(screen.queryByRole("dialog", {
      name: "반영 방법을 선택해 주세요",
    })).not.toBeInTheDocument();
    expect(screen.getAllByText("게스트 공개").length).toBeGreaterThan(0);
  });

  it("does not reflect visibility when the save fails", async () => {
    const user = userEvent.setup();
    const failingActions = {
      ...actions,
      updateSessionAccessScope: vi.fn().mockRejectedValue(new Error("save failed")),
    };
    render(
      <HostDashboard
        data={dashboard}
        current={{ currentSession: null }}
        hostSessions={draftHostSessions}
        actions={failingActions}
      />,
    );

    await user.click(screen.getAllByRole("button", { name: /게스트 공개/ })[0]);
    await waitFor(() => expect(failingActions.updateSessionAccessScope).toHaveBeenCalledWith("session-next", {
      accessScope: "GUEST_READABLE",
    }));
    expect((await screen.findAllByRole("alert"))[0]).toHaveTextContent(
      "게스트 접근을 저장하지 못했습니다. 기존 접근 범위는 유지됩니다. 다시 시도해 주세요.",
    );
    expect(screen.getAllByText("호스트 전용").length).toBeGreaterThan(0);
  });

  it("surfaces the nearest upcoming draft before an overdue draft on both layouts", async () => {
    const user = userEvent.setup();
    const openSession = vi.fn().mockResolvedValue(undefined);
    const draft = draftHostSessions.items[0];
    const { container } = render(
      <HostDashboard data={dashboard} current={{ currentSession: null }} actions={{ ...actions, openSession }}
        hostSessions={{ items: [
          { ...draft, date: "2000-01-01" },
          { ...draft, sessionId: "near", date: "2099-01-01", bookTitle: "가까운 책" },
          { ...draft, sessionId: "far", date: "2099-04-01", bookTitle: "먼 책" },
        ], nextCursor: null }} />
    );
    const leads = container.querySelectorAll(".nr-draft-lead");
    expect(leads).toHaveLength(2);
    for (const lead of leads) expect(lead).toHaveTextContent("가까운 책");
    await user.click(within(leads[1] as HTMLElement).getByRole("button", { name: /시작/ }));
    expect(openSession).toHaveBeenCalledWith("near");
    expect(container.querySelector(".nr-draft-lead")).toBeNull();
  });

  it("links to the started session until its details arrive", async () => {
    const user = userEvent.setup();
    const draft = { ...draftHostSessions.items[0], date: "2099-01-01" };
    const props = {
      data: dashboard,
      hostSessions: { items: [draft], nextCursor: null },
      actions,
    };
    const { container, rerender } = render(<HostDashboard {...props} current={{ currentSession: null }} />);
    const mobile = container.querySelector(".rm-host-dashboard-mobile") as HTMLElement;
    const desktop = container.querySelector(".rm-host-dashboard-desktop") as HTMLElement;

    await user.click(within(mobile).getByRole("button", { name: "이 모임 시작" }));
    await waitFor(() => expect(container.querySelector(".nr-draft-lead")).toBeNull());

    const cards = [
      within(mobile).getByRole("article", { name: "이번 모임 요약" }),
      within(desktop).getByRole("article", { name: "이번 모임" }),
    ];
    for (const card of cards) {
      expect(await within(card).findByRole("link", { name: "모임 편집" }))
        .toHaveAttribute("href", "/app/host/sessions/session-next/edit");
      expect(within(card).queryByRole("link", { name: "새 모임 만들기" })).not.toBeInTheDocument();
      expect(card).not.toHaveTextContent(/열린 모임(이)? 없/);
    }
    for (const view of [mobile, desktop]) {
      expect(view).not.toHaveTextContent("새 모임을 열어 주세요");
      expect(view).not.toHaveTextContent("모임 필요");
    }

    rerender(<HostDashboard {...props} current={{
      currentSession: { ...currentSession.currentSession, sessionId: "session-next" },
    }} />);
    expect(within(mobile).getByRole("link", { name: "모임 정보 열기" }))
      .toHaveAttribute("href", "/app/host/sessions/session-next/edit");
    expect(within(mobile).queryByRole("link", { name: "모임 편집" })).not.toBeInTheDocument();
  });

  describe("after a started session is no longer current", () => {
    const draft = draftHostSessions.items[0];
    const drafts = {
      items: [
        { ...draft, date: "2099-01-01" },
        { ...draft, sessionId: "session-after", sessionNumber: 9, date: "2099-04-01", bookTitle: "그 다음 책" },
      ],
      nextCursor: null,
    } satisfies HostDashboardProps["hostSessions"];
    const none = { currentSession: null };
    const currentWith = (sessionId: string) => ({
      currentSession: { ...currentSession.currentSession, sessionId },
    });
    const views = (container: HTMLElement) => ({
      mobile: container.querySelector(".rm-host-dashboard-mobile") as HTMLElement,
      desktop: container.querySelector(".rm-host-dashboard-desktop") as HTMLElement,
    });

    function expectNextDraftReady(container: HTMLElement) {
      const { mobile, desktop } = views(container);
      for (const card of [
        within(mobile).getByRole("article", { name: "이번 모임 요약" }),
        within(desktop).getByRole("article", { name: "이번 모임" }),
      ]) {
        expect(card.querySelector(".nr-draft-lead")).toHaveTextContent("그 다음 책");
        expect(within(card).getByRole("button", { name: "이 모임 시작" })).toBeEnabled();
        expect(within(card).getByRole("link", { name: "새 모임 만들기" })).toBeInTheDocument();
        expect(within(card).getByRole("link", { name: "모임 편집" }))
          .toHaveAttribute("href", "/app/host/sessions/session-after/edit");
      }
      expect(container).not.toHaveTextContent("모임이 열렸습니다");
      expect(container).not.toHaveTextContent("이번 모임을 시작했습니다.");
      expect(container.querySelector('a[href*="session-next"]')).toBeNull();
    }

    it.each([
      ["the started session", "session-next"],
      ["another session", "session-9"],
    ])("allows the next start once %s was confirmed and closed elsewhere", async (_case, confirmedId) => {
      const user = userEvent.setup();
      const openSession = vi.fn().mockResolvedValue(undefined);
      const props = { data: dashboard, hostSessions: drafts, actions: { ...actions, openSession } };
      const { container, rerender } = render(<HostDashboard {...props} current={none} />);
      const { mobile } = views(container);

      await user.click(within(mobile).getByRole("button", { name: "이 모임 시작" }));
      await waitFor(() => expect(container.querySelector(".nr-draft-lead")).toBeNull());
      expect(within(mobile).getByRole("link", { name: "모임 편집" }))
        .toHaveAttribute("href", "/app/host/sessions/session-next/edit");

      rerender(<HostDashboard {...props} current={currentWith(confirmedId)} />);
      expect(within(mobile).getByRole("link", { name: "모임 정보 열기" }))
        .toHaveAttribute("href", `/app/host/sessions/${confirmedId}/edit`);

      rerender(<HostDashboard {...props} current={none} />);
      expectNextDraftReady(container);

      await user.click(within(mobile).getByRole("button", { name: "이 모임 시작" }));
      expect(openSession).toHaveBeenLastCalledWith("session-after");
      await waitFor(() => expect(container.querySelector(".nr-draft-lead")).toBeNull());
      expect(within(mobile).getByRole("link", { name: "모임 편집" }))
        .toHaveAttribute("href", "/app/host/sessions/session-after/edit");
    });

    it("does not revive a session that was confirmed and closed before the start settled", async () => {
      const user = userEvent.setup();
      let settle!: () => void;
      const openSession = vi.fn(() => new Promise<undefined>((resolve) => {
        settle = () => resolve(undefined);
      }));
      const props = { data: dashboard, hostSessions: drafts, actions: { ...actions, openSession } };
      const { container, rerender } = render(<HostDashboard {...props} current={none} />);

      await user.click(within(views(container).mobile).getByRole("button", { name: "이 모임 시작" }));
      rerender(<HostDashboard {...props} current={currentWith("session-next")} />);
      rerender(<HostDashboard {...props} current={none} />);
      settle();

      await waitFor(() => expectNextDraftReady(container));
    });
  });

  it.each([
    ["before the meeting", "2099-01-01", "UNKNOWN", null],
    ["after the meeting with attendance left", "2000-01-01", "UNKNOWN", "출석 확인"],
    ["after attendance is confirmed", "2000-01-01", "ATTENDED", "마감과 공개"],
  ] as const)("marks one existing step %s", (_case, date, attendanceStatus, expected) => {
    const session = currentSession.currentSession;
    const { container } = render(
      <HostDashboard
        data={dashboard}
        current={{ currentSession: {
          ...session,
          date,
          attendees: session.attendees.map((attendee) => ({ ...attendee, attendanceStatus })),
        } }}
        hostSessions={hostSessions}
        actions={actions}
      />,
    );

    const navigations = screen.getAllByRole("navigation", { name: "이번 모임 운영" });
    expect(navigations).toHaveLength(2);
    for (const navigation of navigations) {
      const steps = within(navigation);
      const marked = navigation.querySelectorAll("[aria-current='step']");
      const headings = steps.getAllByRole("heading").map((heading) => heading.textContent);

      expect(marked).toHaveLength(expected ? 1 : 0);
      if (expected) expect(marked[0]).toHaveTextContent(expected);
      expect(headings[0]).toContain(expected ? "진행과 마감" : "모임 전");
      expect(steps.getAllByRole("link", { name: /출석 확인/ })).toHaveLength(1);
      expect(steps.getByRole("link", { name: /마감과 공개/ }))
        .toHaveAttribute("href", "/app/host/sessions/session-9/closing");
      expect(steps.getByRole("link", { name: /출석 확인/ }))
        .toHaveAttribute("href", "/app/host/sessions/session-9/edit?section=attendance");
    }
    expect(findUnnamedInteractiveElements(container)).toEqual([]);
  });

  it("keeps the previous session state and names the failed start operation", async () => {
    const user = userEvent.setup();
    const failingActions = {
      ...actions,
      openSession: vi.fn().mockRejectedValue(new Error("open failed")),
    };
    render(
      <HostDashboard
        data={dashboard}
        current={{ currentSession: null }}
        hostSessions={draftHostSessions}
        actions={failingActions}
      />,
    );

    await user.click(screen.getAllByRole("button", { name: /현재로 시작/ })[0]);

    expect((await screen.findAllByRole("alert"))[0]).toHaveTextContent(
      "모임을 시작하지 못했습니다. 기존 모임 상태는 유지됩니다. 다시 시도해 주세요.",
    );
    expect(screen.getAllByText("다음 책").length).toBeGreaterThan(0);
  });

  it("keeps the existing upcoming list when loading another page fails", async () => {
    const user = userEvent.setup();
    const failingActions = {
      ...actions,
      loadHostSessions: vi.fn().mockRejectedValue(new Error("load failed")),
    };
    render(
      <HostDashboard
        data={dashboard}
        current={{ currentSession: null }}
        hostSessions={{ ...draftHostSessions, nextCursor: "cursor-1" }}
        actions={failingActions}
      />,
    );

    await user.click(screen.getAllByRole("button", { name: "더 보기" })[0]);

    expect((await screen.findAllByRole("alert"))[0]).toHaveTextContent(
      "예정 모임을 더 불러오지 못했습니다. 기존 목록은 유지됩니다.",
    );
    expect(screen.getAllByText("다음 책").length).toBeGreaterThan(0);
  });
});
