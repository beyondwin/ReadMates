import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { AdminClubOperationsPage } from "@/features/platform-admin/ui/admin-club-operations-page";
import type { AdminClubOperationsSnapshot } from "@/features/platform-admin/model/platform-admin-club-operations-model";

const snapshot: AdminClubOperationsSnapshot = {
  schema: "admin.club_operations_snapshot.v1",
  generatedAt: "2026-05-27T00:00:00Z",
  club: { clubId: "club-1", slug: "reading-sai", name: "읽는사이", status: "ACTIVE", publicVisibility: "PUBLIC" },
  readiness: { state: "READY", blockingReasons: [], nextAction: null },
  memberActivity: { activeCount: 8, dormantCount: 1, pendingViewerCount: 2, hostCount: 1 },
  sessionProgress: { upcomingCount: 2, currentOpenCount: 1, closedCount: 5, publishedRecordCount: 4, incompleteRecordCount: 1 },
  notificationHealth: { pending: 1, failed: 1, dead: 0, lastSuccessAt: null, failureClusters: [], recentFailed7d: 5, priorFailed7d: 2 },
  aiUsage: { activeJobs: 0, failedRecentJobs: 1, staleCandidates: 0, costEstimateUsd: "0.1200", state: "HAS_ACTIVITY", priorFailedJobs7d: 3 },
  safeLinks: [
    { label: "Host app", href: "/clubs/reading-sai/app", kind: "HOST_ROUTE" },
    { label: "알림 운영", href: "/admin/notifications?clubId=club-1", kind: "ADMIN_ROUTE" },
  ],
};

describe("AdminClubOperationsPage", () => {
  it("opens a failed record email in the original club and event even after closing", () => {
    const notificationHealth = {
      ...snapshot.notificationHealth,
      recordFailures: [{ sessionNumber: 4, eventType: "FEEDBACK_DOCUMENT_PUBLISHED" as const, eventId: "event-4a", failedEmails: 2 }],
    };
    render(<MemoryRouter><AdminClubOperationsPage snapshot={{ ...snapshot, notificationHealth }} supportGrantCount={0} /></MemoryRouter>);
    expect(screen.getByRole("link", { name: /4회 · 피드백 공유.*실패 2건/ }))
      .toHaveAttribute("href", "/admin/notifications?clubId=club-1&eventId=event-4a");
  });

  it("renders snapshot heading and support grant count", () => {
    render(
      <MemoryRouter>
        <AdminClubOperationsPage canOpenHost snapshot={snapshot} supportGrantCount={3} />
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { name: "읽는사이 운영 현황" })).toBeInTheDocument();
    expect(screen.getByText("지원 권한")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /지원 권한 3/ })).toHaveAttribute("href", "/admin/support?clubId=club-1");
    expect(screen.getByRole("link", { name: /알림 실패 .*5/ })).toHaveAttribute("href", "/admin/notifications?clubId=club-1");
    expect(screen.getByRole("link", { name: /열린 모임 1/ })).toHaveAttribute("href", "/clubs/reading-sai/app");
  });

  it("keeps the host app out of the operations ledger for an administrator without membership", () => {
    render(<MemoryRouter><AdminClubOperationsPage snapshot={snapshot} supportGrantCount={null} /></MemoryRouter>);
    expect(screen.queryByRole("link", { name: /열린 모임|클럽 열기/ })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /지원 권한 확인 필요/ })).toBeInTheDocument();
  });

  it("links notification health to the selected club and avoids host commands", () => {
    render(
      <MemoryRouter>
        <AdminClubOperationsPage canOpenHost snapshot={snapshot} supportGrantCount={0} />
      </MemoryRouter>,
    );

    screen.getByText("알림 발송과 AI 사용량").click();
    expect(screen.getByRole("link", { name: "발송 이력 보기" })).toHaveAttribute(
      "href",
      "/admin/notifications?clubId=club-1",
    );
    expect(screen.queryByRole("button", { name: /참석 의사|출석|모임 편집|발행/ })).not.toBeInTheDocument();
  });

  it("shows the 7-day notification failure count with a trend delta", () => {
    render(
      <MemoryRouter>
        <AdminClubOperationsPage canOpenHost snapshot={snapshot} supportGrantCount={0} />
      </MemoryRouter>,
    );
    expect(screen.getByText("알림 실패 (7일)")).toBeInTheDocument();
    expect(screen.getAllByText("5").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/지난 7일 대비/).length).toBeGreaterThan(0);
  });

  it("links readiness blockers to a next action", () => {
    const blocked: AdminClubOperationsSnapshot = {
      ...snapshot,
      readiness: { state: "NEEDS_ATTENTION", blockingReasons: ["HOST_REQUIRED"], nextAction: "HOST_REQUIRED" },
    };
    render(
      <MemoryRouter>
        <AdminClubOperationsPage canOpenHost snapshot={blocked} supportGrantCount={0} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "첫 호스트 상태" })).toHaveAttribute("href", "#club-setup");
  });

  it("separates platform-owned and host-owned sections", () => {
    render(
      <MemoryRouter>
        <AdminClubOperationsPage canOpenHost snapshot={snapshot} supportGrantCount={0} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("region", { name: "플랫폼 운영" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "호스트 운영" })).toBeInTheDocument();
  });

  it("renders closing risks with safe state labels and host board links", () => {
    render(
      <MemoryRouter>
        <AdminClubOperationsPage canOpenHost
          snapshot={{
            ...snapshot,
            closingRisks: {
              incompleteCount: 2,
              blockedCount: 1,
              readyCount: 1,
              items: [
                {
                  sessionId: "session-7",
                  sessionNumber: 7,
                  bookTitle: "페인트",
                  meetingDate: "2026-06-18",
                  overallState: "BLOCKED",
                  primaryBlocker: "FEEDBACK_DOCUMENT_INVALID",
                  hostClosingHref: "/clubs/reading-sai/app/host/sessions/session-7/closing",
                },
                {
                  sessionId: "session-8",
                  sessionNumber: 8,
                  bookTitle: "긴긴밤",
                  meetingDate: "2026-06-25",
                  overallState: "IN_PROGRESS",
                  primaryBlocker: "RECORD_PACKAGE_REQUIRED",
                  hostClosingHref: "/clubs/reading-sai/app/host/sessions/session-8/closing",
                },
                {
                  sessionId: "session-9",
                  sessionNumber: 9,
                  bookTitle: "스토너",
                  meetingDate: "2026-07-02",
                  overallState: "READY",
                  primaryBlocker: "MEMBER_NOTIFICATION_REQUIRED",
                  hostClosingHref: "/clubs/reading-sai/app/host/sessions/session-9/closing",
                },
              ],
            },
          }}
          supportGrantCount={0}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { name: "마감 확인 필요" })).toBeInTheDocument();
    expect(screen.getByText("미완료 2 · 차단 1 · 준비 1")).toBeInTheDocument();
    expect(screen.getByText("No.07 · 페인트")).toBeInTheDocument();
    expect(screen.getByText("차단")).toBeInTheDocument();
    expect(screen.getByText("진행 중")).toBeInTheDocument();
    expect(screen.getByText("확인 준비")).toBeInTheDocument();
    expect(screen.getByText("피드백 문서 확인 필요")).toBeInTheDocument();
    expect(screen.getByText("모임 기록 작성 필요")).toBeInTheDocument();
    expect(screen.getByText("멤버 알림 확인")).toBeInTheDocument();
    screen.getByText("회차별 마감 사유 보기").click();
    expect(screen.getAllByRole("link", { name: "호스트 전용 마감 화면" })[0]).toHaveAttribute(
      "href",
      "/clubs/reading-sai/app/host/sessions/session-7/closing",
    );
    expect(screen.queryByRole("button", { name: /발행|모임 종료|알림 발송|참석 의사|출석/ })).not.toBeInTheDocument();
  });

  it("renders closing risk tracking labels and recently resolved rows", () => {
    render(
      <MemoryRouter>
        <AdminClubOperationsPage canOpenHost
          snapshot={{
            ...snapshot,
            closingRisks: {
              incompleteCount: 1,
              blockedCount: 1,
              readyCount: 0,
              trackingUnavailable: true,
              items: [
                {
                  sessionId: "session-7",
                  sessionNumber: 7,
                  bookTitle: "페인트",
                  meetingDate: "2026-06-18",
                  overallState: "BLOCKED",
                  primaryBlocker: "FEEDBACK_DOCUMENT_INVALID",
                  hostClosingHref: "/clubs/reading-sai/app/host/sessions/session-7/closing",
                  firstDetectedAt: "2026-06-18T00:00:00Z",
                  lastSeenAt: "2026-06-21T00:00:00Z",
                  resolvedAt: null,
                  ageDays: 3,
                  occurrenceCount: 2,
                  ledgerState: "ACTIVE",
                },
                {
                  sessionId: "session-8",
                  sessionNumber: 8,
                  bookTitle: "비공개 코드 방어",
                  meetingDate: "2026-06-25",
                  overallState: "RAW_INTERNAL_STATE",
                  primaryBlocker: "UNKNOWN_PRIVATE_BLOCKER_CODE",
                  hostClosingHref: "/clubs/reading-sai/app/host/sessions/session-8/closing",
                  ageDays: 2,
                  occurrenceCount: 1,
                  ledgerState: "UNTRACKED",
                },
              ],
              recentlyResolvedItems: [
                {
                  sessionId: "session-5",
                  sessionNumber: 5,
                  bookTitle: "스토너",
                  meetingDate: "2026-06-04",
                  overallState: "RESOLVED",
                  primaryBlocker: "RECORD_PACKAGE_REQUIRED",
                  hostClosingHref: "/clubs/reading-sai/app/host/sessions/session-5/closing",
                  firstDetectedAt: "2026-06-10T00:00:00Z",
                  lastSeenAt: "2026-06-12T00:00:00Z",
                  resolvedAt: "2026-06-20T09:00:00Z",
                  ageDays: 10,
                  occurrenceCount: 3,
                  ledgerState: "RESOLVED",
                },
              ],
            },
          }}
          supportGrantCount={0}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText("추적 상태 확인 불가")).toBeInTheDocument();
    expect(screen.getByText("최초 감지 후 3일")).toBeInTheDocument();
    expect(screen.getByText("최초 감지 2026. 6. 18. 09:00")).toBeInTheDocument();
    expect(screen.getByText("최근 감지 2026. 6. 21. 09:00")).toBeInTheDocument();
    expect(screen.getByText("반복 2회")).toBeInTheDocument();
    expect(screen.queryByText(/일째|최초 감지 후 2일|최초 감지 후 10일/)).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "최근 해소됨" })).toBeInTheDocument();
    expect(screen.getByText("No.05 · 스토너")).toBeInTheDocument();
    expect(screen.getByText("해소됨")).toBeInTheDocument();
    expect(screen.getByText("해소 2026. 6. 20. 18:00")).toBeInTheDocument();
    expect(screen.getByText("반복 3회")).toBeInTheDocument();
    screen.getByText("회차별 마감 사유 보기").click();
    expect(screen.getAllByRole("link", { name: "호스트 전용 마감 화면" })[2]).toHaveAttribute(
      "href",
      "/clubs/reading-sai/app/host/sessions/session-5/closing",
    );
    expect(screen.queryByText("RAW_INTERNAL_STATE")).not.toBeInTheDocument();
    expect(screen.queryByText("UNKNOWN_PRIVATE_BLOCKER_CODE")).not.toBeInTheDocument();
  });

  describe("the club of the selected session", () => {
    const item = {
      sessionId: "session-7",
      sessionNumber: 7,
      bookTitle: "골목의 작은 서점",
      meetingDate: "2026-06-18",
      overallState: "BLOCKED",
      primaryBlocker: "FEEDBACK_DOCUMENT_INVALID",
      hostClosingHref: "",
    };
    const status = { loading: false, failed: false, onRetry: () => undefined };
    const page = (name: string, selectedClosing?: typeof status & { item?: typeof item }) => (
      <MemoryRouter>
        <AdminClubOperationsPage
          snapshot={{
            ...snapshot,
            club: { ...snapshot.club, name },
            closingRisks: { incompleteCount: 1, blockedCount: 1, readyCount: 0, items: [item] },
          }}
          supportGrantCount={0}
          selectedClosing={selectedClosing}
          returnLink={<a href="/admin/today">돌아가기</a>}
        />
      </MemoryRouter>
    );

    it("tells apart two clubs with the same session number and book", () => {
      const { rerender } = render(page("봄날 독서회", { ...status, item }));
      const selected = () => within(screen.getByRole("region", { name: "선택한 회차" }));
      expect(selected().getByText("봄날 독서회")).toBeVisible();
      expect(selected().getByText("No.07 · 골목의 작은 서점")).toBeVisible();
      expect(screen.getByRole("heading", { name: "선택한 회차" })).toBeVisible();
      expect(screen.getByRole("link", { name: "돌아가기" })).toHaveAttribute("href", "/admin/today");

      rerender(page("겨울 독서회", { ...status, item }));
      expect(selected().getByText("겨울 독서회")).toBeVisible();
      expect(selected().queryByText("봄날 독서회")).toBeNull();
    });

    it.each([
      ["loading", { ...status, loading: true }],
      ["failed", { ...status, failed: true }],
      ["no longer listed", status],
    ])("stays visible while the session is %s", (_state, selectedClosing) => {
      render(page("봄날 독서회", selectedClosing));
      const selected = screen.getByRole("region", { name: "선택한 회차" });
      expect(within(selected).getByText("봄날 독서회")).toBeVisible();
    });

    it("is not repeated when no session is selected", () => {
      render(page("봄날 독서회"));
      expect(screen.queryByRole("region", { name: "선택한 회차" })).toBeNull();
      expect(screen.queryByText("봄날 독서회", { selector: "#club-closing *" })).toBeNull();
    });
  });

  it("does not invent zero unresolved sessions for a missing snapshot", () => {
    render(
      <MemoryRouter>
        <AdminClubOperationsPage canOpenHost snapshot={snapshot} supportGrantCount={0} />
      </MemoryRouter>,
    );

    expect(screen.getByText("회차별 마감 현황을 확인할 수 없습니다.")).toBeVisible();
    expect(screen.queryByText(/미완료 0/)).toBeNull();
  });

  it("hides raw unknown closing risk codes behind safe fallback labels", () => {
    render(
      <MemoryRouter>
        <AdminClubOperationsPage canOpenHost
          snapshot={{
            ...snapshot,
            closingRisks: {
              incompleteCount: 1,
              blockedCount: 0,
              readyCount: 0,
              items: [
                {
                  sessionId: "session-10",
                  sessionNumber: 10,
                  bookTitle: "공개 금지 센티널",
                  meetingDate: "2026-07-09",
                  overallState: "RAW_INTERNAL_STATE",
                  primaryBlocker: "UNKNOWN_PRIVATE_BLOCKER_CODE",
                  hostClosingHref: "/clubs/reading-sai/app/host/sessions/session-10/closing",
                },
              ],
            },
          }}
          supportGrantCount={0}
        />
      </MemoryRouter>,
    );

    expect(screen.getAllByText("확인 필요").length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText("RAW_INTERNAL_STATE")).not.toBeInTheDocument();
    expect(screen.queryByText("UNKNOWN_PRIVATE_BLOCKER_CODE")).not.toBeInTheDocument();
  });

  it("renders every returned closing risk and counts only unreturned items", () => {
    render(
      <MemoryRouter>
        <AdminClubOperationsPage canOpenHost
          snapshot={{
            ...snapshot,
            closingRisks: {
              incompleteCount: 7,
              blockedCount: 1,
              readyCount: 1,
              items: Array.from({ length: 6 }, (_, index) => ({
                sessionId: `session-${index + 1}`,
                sessionNumber: index + 1,
                bookTitle: `책 ${index + 1}`,
                meetingDate: "2026-07-09",
                overallState: "IN_PROGRESS",
                primaryBlocker: "RECORD_PACKAGE_REQUIRED",
                hostClosingHref: `/clubs/reading-sai/app/host/sessions/session-${index + 1}/closing`,
              })),
            },
          }}
          supportGrantCount={0}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText("No.05 · 책 5")).toBeInTheDocument();
    expect(screen.getByText("No.06 · 책 6")).toBeInTheDocument();
    expect(screen.getByText("외 1개 회차")).toBeInTheDocument();
  });
});
