import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { AdminOperationCaseView } from "@/features/platform-admin/model/platform-admin-operations-model";
import { AdminOperationsQueue } from "./admin-operations-queue";

function queueItem(overrides: Partial<AdminOperationCaseView> = {}): AdminOperationCaseView {
  return {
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
    detailHref: "/admin/notifications",
    allowedActions: ["ACKNOWLEDGE", "SNOOZE", "RESOLVE"],
    source: {
      sourceType: "NOTIFICATION",
      status: "AVAILABLE",
      generatedAt: "2026-08-04T10:00:00Z",
      lastSuccessfulAt: "2026-08-04T10:00:00Z",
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
    ...overrides,
  };
}

describe("AdminOperationsQueue", () => {
  it("shows the snooze deadline in the queue without treating it as assignment", () => {
    const item = queueItem({ state: "SNOOZED", stateLabel: "보류됨", snoozedUntil: "2026-08-04T11:00:00Z" });
    render(<AdminOperationsQueue items={[item]} selectedCaseId={null} onSelectCase={vi.fn()} />);
    expect(screen.getByRole("button", { name: /보류 종료 .*20:00/ })).not.toHaveTextContent("내 담당");
  });

  it("distinguishes expanding loaded rows from fetching another page", async () => {
    const user = userEvent.setup();
    const more = vi.fn();
    const items = Array.from({ length: 4 }, (_, i) => queueItem({ id: String(i) }));
    render(<AdminOperationsQueue items={items} selectedCaseId={null} onSelectCase={vi.fn()} hasNextPage onLoadMore={more} />);
    await user.click(screen.getByRole("button", { name: "4건 펼치기" }));
    expect(more).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "처리할 일 더 보기" }));
    expect(more).toHaveBeenCalledTimes(1);
  });

  it("separates cases outside monitoring from verified resolutions", () => {
    render(<AdminOperationsQueue items={[
      queueItem({ id: "cleared", state: "RESOLVED" }),
      queueItem({ id: "excluded", state: "RESOLVED", outOfScope: true }),
    ]} selectedCaseId={null} onSelectCase={vi.fn()} />);
    expect(screen.getByText("조회 2건 · 해결 1건 · 대상 제외 1건")).toBeVisible();
  });

  it("shows the decision fields and exposes the selected row state", async () => {
    const user = userEvent.setup();
    const onSelectCase = vi.fn();
    render(
      <AdminOperationsQueue
        items={[queueItem()]}
        selectedCaseId="case-notification"
        onSelectCase={onSelectCase}
      />,
    );

    const row = screen.getByRole("button", { name: /알림 전달 실패·재처리 확인/ });
    expect(row).toHaveAttribute("aria-pressed", "true");
    expect(row).toHaveTextContent("알림");
    expect(row).toHaveTextContent("영향 2건");
    expect(row).toHaveTextContent("2시간 전");
    expect(row).toHaveTextContent("경고");

    await user.click(row);
    expect(onSelectCase).toHaveBeenCalledWith("case-notification");
  });

  it("shows three items initially and keeps the full queue reachable", async () => {
    const user = userEvent.setup();
    const items = Array.from({ length: 7 }, (_, index) => queueItem({ id: "item-" + index }));
    const select = vi.fn();
    render(<AdminOperationsQueue items={items} selectedCaseId={null} onSelectCase={select} />);
    const rows = () => screen.getAllByRole("button", { name: /알림 전달 실패/ });
    expect(rows()).toHaveLength(3);
    await user.click(screen.getByRole("button", { name: "모두 보기" }));
    expect(rows()).toHaveLength(7);
    await user.click(rows()[6]);
    expect(select).toHaveBeenCalledWith("item-6");
  });

  it("separates resolved work and never marks a resolved meeting as unfinished", () => {
    const closed = queueItem({ id: "done", sourceType: "CLOSING_RISK", state: "RESOLVED", stateLabel: "해결됨" });
    render(<AdminOperationsQueue items={[queueItem(), closed]} selectedCaseId={null} onSelectCase={vi.fn()} />);
    expect(screen.getByText("조회 2건 · 해결 1건")).toBeVisible();
    expect(screen.queryByText(/마감 미완료/)).toBeNull();
  });

  it("never renders an unknown raw summary code", () => {
    render(
      <AdminOperationsQueue
        items={[
          queueItem({
            summaryCode: "PRIVATE_PROVIDER_CODE" as never,
            summary: {
              title: "운영 상태 확인 필요",
              description: "안전한 운영 상세에서 상태를 확인하세요.",
            },
          }),
        ]}
        selectedCaseId={null}
        onSelectCase={vi.fn()}
      />,
    );

    expect(screen.getByText("운영 상태 확인 필요")).toBeInTheDocument();
    expect(screen.queryByText("PRIVATE_PROVIDER_CODE")).not.toBeInTheDocument();
  });
});

describe("empty queue", () => {
  const empty = { items: [], selectedCaseId: null, onSelectCase: vi.fn() };

  it("separates no unresolved work, no filter match, and collection failures", () => {
    const { rerender } = render(<AdminOperationsQueue {...empty} />);
    expect(screen.getByText("미해결 업무가 없습니다.")).toBeVisible();
    expect(screen.getByText("0건")).toBeVisible();

    rerender(<AdminOperationsQueue {...empty} filtered />);
    expect(screen.getByText("현재 조건에 맞는 처리할 일이 없습니다.")).toBeVisible();

    rerender(<AdminOperationsQueue {...empty} coverage="partial" />);
    expect(screen.getByText("확인된 범위에서 조건에 맞는 항목이 없습니다.")).toBeVisible();
    expect(screen.getByText("확인된 0건")).toBeVisible();

    rerender(<AdminOperationsQueue {...empty} coverage="unknown" />);
    expect(screen.getByText("정보를 수집하지 못해 처리할 일이 있는지 알 수 없습니다.")).toBeVisible();
    expect(screen.getByText("건수 확인 불가")).toBeVisible();
    expect(screen.queryByText(/0건|미해결 업무가 없습니다|조건에 맞는/)).toBeNull();
  });
});

describe("a single unresolved case", () => {
  const closing = queueItem({
    sourceType: "CLOSING_RISK",
    closingLabel: "모임 기록 작성 필요",
    summary: { title: "7회 · 페인트", description: "모임 기록 작성 필요 · 클럽 운영 현황에서 회차를 확인하세요." },
  });

  it("shows the next step once without opening the detail", () => {
    render(<AdminOperationsQueue items={[closing]} selectedCaseId={null} onSelectCase={vi.fn()} />);
    const row = screen.getByRole("button", { name: /7회 · 페인트/ });
    expect(row).toHaveTextContent("클럽 운영 현황에서 회차를 확인하세요.");
    expect(row.textContent?.match(/모임 기록 작성 필요/g)).toHaveLength(1);
  });

  it("keeps the impact next to a next step that does not repeat it", () => {
    render(<AdminOperationsQueue items={[queueItem()]} selectedCaseId={null} onSelectCase={vi.fn()} />);
    const row = screen.getByRole("button", { name: /알림 전달 실패/ });
    expect(row).toHaveTextContent("영향 2건");
    expect(row).toHaveTextContent("실패한 건과 재처리 결과를 확인하세요.");
  });

  it("keeps the next step on a selected row while its detail is closed", () => {
    render(<AdminOperationsQueue items={[closing]} selectedCaseId={closing.id} onSelectCase={vi.fn()} />);
    const row = screen.getByRole("button", { name: /7회 · 페인트/, pressed: true });
    expect(row).toHaveTextContent("클럽 운영 현황에서 회차를 확인하세요.");
    expect(row.textContent?.match(/모임 기록 작성 필요/g)).toHaveLength(1);
  });

  it.each([
    ["the detail is open", { selectedCaseId: closing.id, detailOpen: true }, [closing]],
    ["more pages exist", { hasNextPage: true }, [closing]],
    ["the case is resolved", {}, [{ ...closing, state: "RESOLVED" as const }]],
    ["there are several cases", {}, [closing, queueItem({ id: "other" })]],
  ])("does not repeat the detail text when %s", (_, props, items) => {
    render(<AdminOperationsQueue items={items} selectedCaseId={null} onSelectCase={vi.fn()} {...props} />);
    expect(screen.queryByText(/클럽 운영 현황에서 회차를/)).toBeNull();
  });
});

it("distinguishes a partial observation from an unavailable one", () => {
  const source = queueItem().source;
  render(<AdminOperationsQueue items={[
    queueItem({ id: "partial", source: { ...source, status: "PARTIAL" } }),
    queueItem({ id: "failed", source: { ...source, status: "UNAVAILABLE" } }),
  ]} selectedCaseId={null} onSelectCase={vi.fn()} />);
  const [partial, failed] = screen.getAllByRole("button", { name: /알림 전달 실패/ });
  expect(partial).toHaveTextContent("일부 확인 불가");
  expect(partial).not.toHaveTextContent("현재 상태 확인 불가");
  expect(failed).toHaveTextContent("현재 상태 확인 불가");
});

it("reports a failed next page beside its retry", async () => {
  const more = vi.fn();
  render(<AdminOperationsQueue items={[queueItem()]} selectedCaseId={null} onSelectCase={vi.fn()}
    hasNextPage loadMoreFailed onLoadMore={more} />);
  expect(screen.getByRole("alert")).toHaveTextContent("다음 업무를 불러오지 못했습니다.");
  await userEvent.click(screen.getByRole("button", { name: "처리할 일 더 보기" }));
  expect(more).toHaveBeenCalledTimes(1);
});

it("states when the problem was first and last observed and distinguishes recurrences", () => {
  render(<AdminOperationsQueue items={[queueItem({ reopenCount: 2 })]} selectedCaseId={null} onSelectCase={vi.fn()} />);
  const row = screen.getByRole("button", {name:/다시 발생 2회/});
  expect(row).toHaveTextContent("처음 발견 2시간 전");
  expect(row).toHaveTextContent("최근 확인");
  expect(row.querySelectorAll("time")[1]).toHaveAttribute("datetime", "2026-08-04T09:55:00Z");
});
