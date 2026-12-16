import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router";
import type { AdminAuditLedgerPage } from "@/features/platform-admin/model/platform-admin-audit-model";
import { AdminAuditLedger } from "./admin-audit-ledger";

const page: AdminAuditLedgerPage = {
  generatedAt: "2026-05-27T00:00:00Z",
  filters: {},
  summary: { visibleCount: 2, sourceUnavailableCount: 0, metadataUnavailableCount: 0, unavailableSources: [] },
  nextCursor: "cursor-1",
  items: [
    {
      id: "platform_audit_events:event-1",
      occurredAt: "2026-05-27T00:01:00Z",
      sourceSlice: "S5",
      sourceTable: "platform_audit_events",
      actionCategory: "NOTIFICATION",
      actionType: "ADMIN_NOTIFICATION_REPLAY_CONFIRMED",
      outcome: "SUCCESS",
      actor: { userId: "admin-1", role: "OWNER", displayLabel: "OWNER" },
      target: { clubId: "club-1", userId: null, jobId: null, eventId: "preview-1", label: "Replay preview" },
      summary: "알림 재처리가 확정되었습니다.",
      safeMetadata: [{ label: "selectionHashPrefix", value: "aaaaaaaa", kind: "fingerprint" }],
      metadataState: "AVAILABLE",
    },
    {
      id: "platform_audit_events:event-2",
      occurredAt: "2026-05-27T00:00:00Z",
      sourceSlice: "S4",
      sourceTable: "platform_audit_events",
      actionCategory: "SUPPORT",
      actionType: "SUPPORT_ACCESS_GRANT_CREATED",
      outcome: "SUCCESS",
      actor: { userId: "admin-1", role: "OWNER", displayLabel: "OWNER" },
      target: { clubId: "club-1", userId: null, jobId: null, eventId: null, label: "사용자 숨김" },
      summary: "support grant가 생성되었습니다.",
      safeMetadata: [{ label: "scope", value: "METADATA_READ", kind: "code" }],
      metadataState: "AVAILABLE",
    },
  ],
};

describe("AdminAuditLedger", () => {
  it("renders ledger rows and safe metadata detail", async () => {
    const user = userEvent.setup();
    render(
      <AdminAuditLedger
        page={page}
        filters={{ range: "7d" }}
        loading={false}
        error={null}
        onFilterChange={vi.fn()}
        onLoadMore={vi.fn()}
      />,
    );

    expect(screen.getByRole("heading", { name: "감사 기록" })).toBeInTheDocument();
    const notificationRow = screen.getByRole("button", { name: /알림 재처리가 확정되었습니다/ });
    expect(notificationRow).toBeInTheDocument();
    await user.click(notificationRow);

    const detail = screen.getByRole("region", { name: "감사 이벤트 상세" });
    expect(within(detail).getByText("재처리 대상 식별값")).toBeInTheDocument();
    expect(detail.textContent).not.toContain("{");
    expect(within(detail).getByText("운영 판단")).toBeInTheDocument();
    expect(within(detail).getByText("기록 보존")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /지원 권한 발급.*성공/ }));
    expect(within(detail).getByRole("heading", { name: "지원 권한 발급" })).toBeVisible();
    expect(within(detail).getByText("권한 범위")).toBeVisible();
    expect(within(detail).getByText("기본 정보 열람")).toBeVisible();
    expect(screen.queryByText(/support grant/)).toBeNull();
  });

  it("exposes and clears filters inherited from links to the ledger", async () => {
    const user = userEvent.setup();
    const change = vi.fn();
    render(
      <AdminAuditLedger
        page={page}
        filters={{ range: "7d", actorRole: "HOST", actionCategory: "AI_OPS", sourceSlice: "S6" }}
        loading={false}
        error={null}
        onFilterChange={change}
        onLoadMore={vi.fn()}
      />,
    );
    expect(screen.getByText(/처리자 호스트/)).toHaveTextContent("업무 AI 작업");
    await user.click(screen.getByRole("button", { name: "조건 초기화" }));
    expect(change).toHaveBeenCalledWith({ range: "7d" });
  });

  it("does not call a partial response an empty ledger or expose internal source codes", async () => {
    const retry = vi.fn();
    render(
      <AdminAuditLedger
        page={{ ...page, items: [], nextCursor: null, summary: { ...page.summary, sourceUnavailableCount: 1, unavailableSources: ["AI_GENERATION"] } }}
        filters={{ range: "7d" }}
        loading={false}
        error={null}
        onFilterChange={vi.fn()}
        retry={retry}
        onLoadMore={vi.fn()}
      />,
    );
    expect(screen.queryByText(/AI_GENERATION|0건|기록이 없|이벤트가 없/)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it("shows partial source unavailable state", () => {
    render(
      <AdminAuditLedger
        page={{ ...page, summary: { ...page.summary, sourceUnavailableCount: 1, unavailableSources: ["AI_GENERATION"] } }}
        filters={{ range: "7d" }}
        loading={false}
        error={null}
        onFilterChange={vi.fn()}
        onLoadMore={vi.fn()}
      />,
    );

    expect(screen.getByRole("status")).toHaveTextContent("일부 감사 기록을 불러오지 못했습니다.");
  });

  it("links an AI_OPS row detail to the ai-ops club drilldown", async () => {
    const user = userEvent.setup();
    const aiPage: AdminAuditLedgerPage = {
      ...page,
      items: [
        {
          id: "platform_audit_events:event-ai",
          occurredAt: "2026-05-31T00:00:00Z",
          sourceSlice: "S6",
          sourceTable: "platform_audit_events",
          actionCategory: "AI_OPS",
          actionType: "ADMIN_AI_OPS_RETRY_COMMIT",
          outcome: "SUCCESS",
          actor: { userId: "admin-1", role: "OWNER", displayLabel: "OWNER" },
          target: { clubId: "club-7", userId: null, jobId: "job-1", eventId: null, label: "AI job" },
          summary: "AI 커밋 재시도를 실행했습니다.",
          safeMetadata: [],
          metadataState: "AVAILABLE",
        },
      ],
    };

    render(
      <MemoryRouter>
        <AdminAuditLedger
          page={aiPage}
          filters={{ range: "7d" }}
          loading={false}
          error={null}
          onFilterChange={vi.fn()}
          onLoadMore={vi.fn()}
        />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: /AI 커밋 재시도를 실행했습니다/ }));

    const detail = screen.getByRole("region", { name: "감사 이벤트 상세" });
    expect(within(detail).getByText("후속 화면 있음")).toBeInTheDocument();
    expect(within(detail).getByRole("link", { name: /AI 작업에서 보기/ })).toHaveAttribute(
      "href",
      "/admin/ai-ops?clubId=club-7",
    );
  });

  it("shows limited detail when metadata is unavailable", () => {
    render(
      <AdminAuditLedger
        page={{
          ...page,
          items: [
            {
              ...page.items[0],
              metadataState: "UNAVAILABLE",
              safeMetadata: [{ label: "rawJson", value: "{\"secret\":\"value\"}", kind: "json" }],
            },
          ],
        }}
        filters={{ range: "7d" }}
        loading={false}
        error={null}
        onFilterChange={vi.fn()}
        onLoadMore={vi.fn()}
      />,
    );

    const detail = screen.getByRole("region", { name: "감사 이벤트 상세" });
    expect(within(detail).getByText("세부 정보 제한")).toBeInTheDocument();
    expect(detail.textContent).not.toContain("secret");
    expect(detail.textContent).not.toContain("{");
  });
});
