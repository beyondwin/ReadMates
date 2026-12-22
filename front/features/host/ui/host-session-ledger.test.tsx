import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  HostSessionAttentionSummary,
  HostSessionLedger,
} from "./host-session-ledger";
import type { HostSessionLedgerItem } from "@/features/host/model/host-session-ledger-model";

const items: HostSessionLedgerItem[] = [
  {
    sessionId: "session-28",
    sessionNumber: 28,
    title: "긴 한국어제목과LongEnglishTitleWithoutSpaces",
    bookTitle: "모비 딕",
    bookAuthor: "허먼 멜빌",
    bookImageUrl: null,
    date: "2026-07-23",
    startTime: "20:00",
    endTime: "22:00",
    locationLabel: "온라인",
    state: "CLOSED",
    visibility: "MEMBER",
    recordStatus: "INCOMPLETE",
    needsAttention: true,
    hasDraft: true,
    liveRevision: 2,
    draftRevision: 3,
    lastModifiedAt: "2026-07-23T10:00:00+09:00",
  },
];

const filters = {
  search: "",
  state: null,
  recordStatus: null,
  needsAttention: null,
} as const;

describe("HostSessionLedger", () => {
  it("keeps applied conditions visible when collapsed and clears them together", async () => {
    const user = userEvent.setup();
    const onFiltersChange = vi.fn();
    render(
      <HostSessionLedger
        items={[]}
        filters={{ search: "모비 딕", state: "CLOSED", recordStatus: "INCOMPLETE", needsAttention: false }}
        nextCursor={null}
        loadingMore={false}
        onFiltersChange={onFiltersChange}
        onLoadMore={vi.fn()}
      />,
    );
    const summary = screen.getByText("회차 검색과 필터").closest("summary")!;
    await user.click(summary);
    expect(summary).toHaveTextContent("모비 딕 · 종료 · 기록 미완료 · 확인 완료");
    await user.click(screen.getByRole("button", { name: "조건 초기화" }));
    expect(onFiltersChange).toHaveBeenCalledWith(filters);
  });

  it("submits normalized search and exposes filter state changes", async () => {
    const user = userEvent.setup();
    const onFiltersChange = vi.fn();
    render(
      <HostSessionLedger
        items={items}
        filters={filters}
        nextCursor={null}
        loadingMore={false}
        onFiltersChange={onFiltersChange}
        onLoadMore={vi.fn()}
      />,
    );

    await user.type(screen.getByRole("searchbox", { name: "모임 기록 검색" }), "  모비 딕  ");
    await user.click(screen.getByRole("button", { name: "검색" }));
    expect(onFiltersChange).toHaveBeenCalledWith({ ...filters, search: "모비 딕" });

    fireEvent.change(screen.getByRole("combobox", { name: "모임 상태" }), { target: { value: "CLOSED" } });
    expect(onFiltersChange).toHaveBeenCalledWith({ ...filters, state: "CLOSED" });
    fireEvent.change(screen.getByRole("combobox", { name: "기록 상태" }), { target: { value: "INCOMPLETE" } });
    expect(onFiltersChange).toHaveBeenCalledWith({ ...filters, recordStatus: "INCOMPLETE" });
  });

  it("renders semantic desktop rows and equivalent mobile cards", () => {
    const { container } = render(
      <HostSessionLedger
        items={items}
        filters={filters}
        nextCursor={null}
        loadingMore={false}
        onFiltersChange={vi.fn()}
        onLoadMore={vi.fn()}
      />,
    );

    expect(screen.getByRole("heading", { name: "2026년" })).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "표로 보기" }));
    const table = screen.getByRole("table", { name: "마감과 모임 기록" });
    expect(within(table).getByRole("row", { name: /모비 딕/ })).toBeInTheDocument();
    expect(within(table).getAllByRole("columnheader")).toHaveLength(4);
    const details = within(table).getByText("일정·공개 범위").closest("details");
    expect(details).not.toHaveAttribute("open");
    expect(details).toHaveTextContent("마지막 수정 2026.07.23 10:00");
    fireEvent.click(screen.getByRole("button", { name: "연도별로 보기" }));
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    const mobileCard = container.querySelector("article[data-session-id='session-28']");
    expect(mobileCard).toHaveTextContent("모비 딕");
    expect(mobileCard).toHaveTextContent("확인 필요");
    expect(mobileCard).toHaveTextContent("마지막 수정 2026.07.23 10:00");
    expect(mobileCard).toHaveStyle({ minWidth: "0", overflowWrap: "anywhere" });
    expect(screen.getByRole("link", { name: "28회차 초안 열기" })).toBeInTheDocument();
    expect(screen.getByText("마지막 수정 2026.07.23 10:00")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "새 모임 만들기" })).toHaveAttribute(
      "href",
      "/app/host/sessions/new",
    );
  });

  it("uses incomplete and complete record actions when no draft exists", () => {
    render(
      <HostSessionLedger
        items={[
          { ...items[0], sessionId: "incomplete", hasDraft: false, draftRevision: null },
          {
            ...items[0],
            sessionId: "complete",
            sessionNumber: 29,
            hasDraft: false,
            draftRevision: null,
            recordStatus: "COMPLETE",
            needsAttention: false,
          },
        ]}
        filters={filters}
        nextCursor={null}
        loadingMore={false}
        onFiltersChange={vi.fn()}
        onLoadMore={vi.fn()}
      />,
    );

    expect(screen.getByRole("link", { name: "28회차 이어서 수정" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "29회차 보기·수정" })).toBeInTheDocument();
  });

  it.each([
    ["the applied conditions", { ...filters, needsAttention: true }, "/app/host/sessions?needsAttention=true"],
    ["the full list", filters, "/app/host/sessions"],
  ] as const)("returns from a session to %s in both layouts", (_case, applied, href) => {
    const states = new Map<string, unknown>();
    const { container } = render(
      <HostSessionLedger
        items={items}
        filters={applied}
        nextCursor={null}
        loadingMore={false}
        onFiltersChange={vi.fn()}
        onLoadMore={vi.fn()}
        LinkComponent={({ to, state, children, ...props }) => {
          states.set(`${props.className}:${to}`, state);
          return <a {...props} href={to}>{children}</a>;
        }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "표로 보기" }));

    const target = "/app/host/sessions/session-28/edit";
    for (const className of ["nr-ledger-link", "nr-ledger-action"]) {
      expect(container.querySelector(`.${className}`)).toHaveAttribute("href", target);
      expect(states.get(`${className}:${target}`)).toEqual({
        readmatesReturnTo: href,
        readmatesReturnLabel: "회차 관리로",
      });
    }
  });

  it("does not write the return state into the fallback anchor", () => {
    render(
      <HostSessionLedger
        items={items}
        filters={filters}
        nextCursor={null}
        loadingMore={false}
        onFiltersChange={vi.fn()}
        onLoadMore={vi.fn()}
      />,
    );
    expect(screen.getByRole("link", { name: "28회차 초안 열기" })).not.toHaveAttribute("state");
  });

  it("loads the next cursor page without replacing the current rows", async () => {
    const user = userEvent.setup();
    const onLoadMore = vi.fn();
    render(
      <HostSessionLedger
        items={items}
        filters={filters}
        nextCursor="next-page"
        loadingMore={false}
        onFiltersChange={vi.fn()}
        onLoadMore={onLoadMore}
      />,
    );

    expect(screen.getByText("모비 딕")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "더 보기" }));
    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });

  it("renders dashboard attention records as one compact ledger without duplicate metrics or actions", () => {
    const attentionItems = [1, 2, 3, 4].map((number) => ({
      ...items[0],
      sessionId: `session-${number}`,
      sessionNumber: number,
      bookTitle: `책 ${number}`,
    }));
    const { container, rerender } = render(<HostSessionAttentionSummary page={{
      items: attentionItems,
      summary: {
        needsAttentionCount: 7,
        incompletePublishedCount: 4,
        draftCount: 2,
      },
    }} />);

    const ledger = screen.getByRole("list", { name: "확인 필요한 모임 기록" });
    const rows = within(ledger).getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(within(rows[0]).getByRole("link", { name: "1회차 기록 열기" })).toHaveClass(
      "rm-host-attention__row",
    );
    expect(within(rows[0]).getByText("No.1")).toHaveClass("ledger-number");
    expect(within(rows[0]).getByText("확인 필요")).not.toHaveClass("ledger-number");
    for (const value of container.querySelectorAll(".ledger-number")) {
      expect(value.textContent).toMatch(/(?:No\.\d+|\d)/);
    }
    expect(rows[0]).toHaveTextContent("책 1");
    expect(rows[0]).toHaveTextContent("확인 필요");
    expect(rows[0]).toHaveTextContent("기록 열기");
    expect(screen.queryByText("책 4")).not.toBeInTheDocument();
    expect(container.querySelector("dl")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "모임 기록 전체 보기" })).not.toBeInTheDocument();

    rerender(
      <HostSessionAttentionSummary
        page={{
          items: [],
          summary: {
            needsAttentionCount: 0,
            incompletePublishedCount: 0,
            draftCount: 0,
          },
        }}
      />,
    );
    expect(screen.getByText("확인 필요한 모임 기록이 없습니다.")).toHaveClass(
      "rm-host-attention__empty",
    );
  });
});
