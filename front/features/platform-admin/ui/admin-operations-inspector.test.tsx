import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import type { AdminOperationCaseView } from "@/features/platform-admin/model/platform-admin-operations-model";
import { AdminClubNames } from "./admin-club-names";
import { AdminOperationsInspector } from "./admin-operations-inspector";

const selectedCase: AdminOperationCaseView = {
  id: "case-notification",
  sourceType: "NOTIFICATION",
  clubId: null,
  state: "OPEN",
  severity: "WARNING",
  summaryCode: "NOTIFICATION_DELIVERY_FAILURE",
  firstObservedAt: "2026-08-04T08:00:00Z",
  lastObservedAt: "2026-08-04T09:55:00Z",
  snoozedUntil: null,
  resolvedAt: null,
  assignedToMe: false,
  reopenCount: 0,
  version: 3,
  impactCount: 2,
  detailHref: "/admin/notifications?focus=delivery",
  allowedActions: ["ACKNOWLEDGE", "SNOOZE", "RESOLVE"],
  source: {
    sourceType: "NOTIFICATION",
    status: "PARTIAL",
    generatedAt: "2026-08-04T10:00:00Z",
    lastSuccessfulAt: "2026-08-04T09:40:00Z",
    authoritative: true,
  },
  summary: {
    title: "알림 전달 실패·재처리 확인",
    description: "실패한 건과 재처리 결과를 확인하세요.",
  },
  severityLabel: "경고",
  stateLabel: "미확인",
  sourceLabel: "알림",
  impactLabel: "영향 2건",
  ageLabel: "2시간 전",
};

describe("AdminOperationsInspector", () => {
  it("shows safe impact, freshness, canonical detail route, and mapped history", () => {
    render(
      <MemoryRouter>
        <AdminOperationsInspector
          selectedCase={selectedCase}
          history={[
            {
              fromState: null,
              toState: "OPEN",
              action: null,
              reasonCode: "SIGNAL_OPENED",
              occurredAt: "2026-08-04T08:00:00Z",
              caseVersion: 1,
            },
            {
              fromState: "OPEN",
              toState: "ACKNOWLEDGED",
              action: "ACKNOWLEDGE",
              reasonCode: "PRIVATE_HISTORY_CODE" as never,
              occurredAt: "2026-08-04T08:30:00Z",
              caseVersion: 2,
            },
          ]}
          lifecycleControls={<button type="button">확인 처리</button>}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText("영향 2건")).toBeInTheDocument();
    expect(screen.getByText(/일부 확인 불가/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "알림 운영에서 확인" })).toHaveAttribute(
      "href",
      "/admin/notifications?focus=delivery",
    );
    expect(screen.getByText("신호가 처음 감지됨")).toBeInTheDocument();
    expect(screen.getByText("상태 변경 기록")).toBeInTheDocument();
    expect(screen.queryByText("PRIVATE_HISTORY_CODE")).not.toBeInTheDocument();
  });

  it("does not report missing permission when a resolved case has no action", () => {
    render(<MemoryRouter>
      <AdminOperationsInspector selectedCase={{ ...selectedCase, state: "RESOLVED", allowedActions: [] }}
        history={[]} lifecycleControls={null} />
    </MemoryRouter>);
    expect(screen.queryByText(/현재 역할은 상태 변경/)).toBeNull();
    expect(screen.getByText("해결로 분류된 업무입니다.")).toBeVisible();
  });

  it("shows the permission boundary without lifecycle controls for support", () => {
    render(
      <MemoryRouter>
        <AdminOperationsInspector selectedCase={selectedCase} history={[]} lifecycleControls={null} />
      </MemoryRouter>,
    );

    expect(screen.getByText("현재 역할은 상태 변경 없이 운영 근거만 확인할 수 있습니다.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "확인 처리" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "해결 확인" })).not.toBeInTheDocument();
  });

  it("does not present a failed source attempt as successful freshness evidence", () => {
    render(
      <MemoryRouter>
        <AdminOperationsInspector
          selectedCase={{
            ...selectedCase,
            source: {
              ...selectedCase.source,
              status: "UNAVAILABLE",
              lastSuccessfulAt: null,
            },
          }}
          history={[]}
          lifecycleControls={null}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText("확인 불가 · 수집 시각 확인 불가")).toBeInTheDocument();
    expect(screen.queryByText(/2026.*기준/)).not.toBeInTheDocument();
  });
});

it("names the target and states only whether the case is assigned to the viewer", () => {
  const show = (item: AdminOperationCaseView, names = new Map([["club-1", "화요일 독서회"]])) => (
    <MemoryRouter>
      <AdminClubNames.Provider value={names}>
        <AdminOperationsInspector selectedCase={item} history={[]} lifecycleControls={null} />
      </AdminClubNames.Provider>
    </MemoryRouter>
  );
  const { rerender } = render(show(selectedCase));
  expect(screen.getByText("플랫폼")).toBeVisible();
  expect(screen.getByText("내 담당 아님")).toBeVisible();

  rerender(show({ ...selectedCase, clubId: "club-1", assignedToMe: true }));
  expect(screen.getByRole("link", { name: "화요일 독서회" })).toHaveAttribute("href", "/admin/clubs/club-1");
  expect(screen.getByText("내 담당")).toBeVisible();

  rerender(show({ ...selectedCase, clubId: "club-1" }, new Map()));
  expect(screen.getByRole("link", { name: "클럽명 확인 필요" })).toHaveAttribute("href", "/admin/clubs/club-1");
});

describe("assignment and next role", () => {
  const show = (overrides: Partial<AdminOperationCaseView>) => render(
    <MemoryRouter>
      <AdminOperationsInspector selectedCase={{ ...selectedCase, ...overrides }} history={[]} lifecycleControls={null} />
    </MemoryRouter>,
  );
  const notice = (step: string) => ({
    closingLabel: "기록 공지 전",
    closingNotice: { step, label: "기록 공지 전", advice: "호스트가 공지할 차례예요.", evidence: "" },
  });

  it.each([
    ["UNASSIGNED", false, "미배정"],
    ["ME", true, "내 담당"],
    ["OTHER", false, "다른 관리자 담당"],
  ] as const)("names the %s assignment", (assignment, assignedToMe, label) => {
    show({ assignment, assignedToMe });
    expect(screen.getByText(label)).toBeVisible();
    expect(screen.queryByText("내 담당 아님")).toBeNull();
  });

  it.each(["UNASSIGNED", "OTHER"] as const)("does not present %s as open work after resolution", (assignment) => {
    show({ assignment, state: "RESOLVED", stateLabel: "해결됨" });
    expect(screen.queryByText(/미배정|관리자 담당|내 담당/)).toBeNull();
  });

  it("keeps the host step apart from the administrator who holds the case", () => {
    show({ sourceType: "CLOSING_RISK", assignment: "OTHER", ...notice("호스트 확인") });
    expect(screen.getByText("호스트 확인")).toBeVisible();
    expect(screen.getByText("다른 관리자 담당")).toBeVisible();
    expect(screen.queryByText(/심각도/)).toBeNull();
  });

  it("does not hide an urgent signal behind the closing step", () => {
    show({ sourceType: "CLOSING_RISK", severity: "CRITICAL", severityLabel: "긴급", ...notice("처리 대기") });
    expect(screen.getByText("처리 대기")).toBeVisible();
    expect(screen.getByText("심각도 · 긴급")).toBeVisible();
  });

  it("shows the same host step as the list when only the blocker is known", () => {
    show({ sourceType: "CLOSING_RISK", closingLabel: "모임 종료 필요" });
    expect(screen.getByText("호스트 확인")).toBeVisible();
    expect(screen.getByText("심각도 · 경고")).toBeVisible();
  });
});

it.each([
  ["OPERATOR_RESOLVED", "운영자가 해결로 표시"],
  ["SIGNAL_CLEARED", "문제 신호 사라짐"],
])("records %s without inferring a recovery from the resolved state", (reasonCode, label) => {
  const resolvedAt = "2026-08-04T09:59:00Z";
  render(<MemoryRouter><AdminOperationsInspector
    selectedCase={{...selectedCase, state:"RESOLVED", stateLabel:"해결됨", resolvedAt}}
    history={[{ fromState:"OPEN", toState:"RESOLVED", action:null, reasonCode, occurredAt:resolvedAt, caseVersion:3 }]}
    lifecycleControls={null}
  /></MemoryRouter>);
  expect(screen.getByText(label)).toBeVisible();
  expect(screen.getByText("최근 확인")).toBeVisible();
  expect(screen.getByText("처음 발견")).toBeVisible();
});

it.each(["detailLoading", "detailUnavailable", "permissionDenied"])(
  "omits cached elapsed time during %s",
  (state) => {
    render(<MemoryRouter>
      <AdminOperationsInspector
        selectedCase={selectedCase}
        history={[]}
        elapsed="2시간"
        lifecycleControls={null}
        {...{ [state]: true }}
      />
    </MemoryRouter>);
    expect(screen.queryByText("이번 발생 후 경과")).toBeNull();
  },
);
