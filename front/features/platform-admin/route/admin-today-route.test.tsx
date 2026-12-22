import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, useLocation, useNavigate } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  AdminOperationCase,
  AdminOperationCaseDetailResponse,
  AdminOperationCasesResponse,
} from "@/features/platform-admin/api/platform-admin-operations-contracts";
import {
  adminOperationsKeys,
  platformAdminOperationCaseQuery,
  platformAdminOperationCasePagesQuery,
  platformAdminOperationCasesQuery,
} from "@/features/platform-admin/queries/platform-admin-operations-queries";
import { findUnnamedInteractiveElements } from "@/shared/testing/accessibility-checks";
import { AdminTodayRoute } from "./admin-today-route";

const operationsApi = vi.hoisted(() => ({
  fetchList: vi.fn(),
  acknowledge: vi.fn(),
  snooze: vi.fn(),
  resolve: vi.fn(),
  fetchDetail: vi.fn(),
}));

vi.mock("@/features/platform-admin/api/platform-admin-operations-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/platform-admin/api/platform-admin-operations-api")>()),
  fetchAdminOperationCases: operationsApi.fetchList,
  acknowledgeAdminOperationCase: operationsApi.acknowledge,
  snoozeAdminOperationCase: operationsApi.snooze,
  resolveAdminOperationCase: operationsApi.resolve,
  fetchAdminOperationCase: operationsApi.fetchDetail,
}));

const generatedAt = "2026-08-04T10:00:00Z";

function operationCase(overrides: Partial<AdminOperationCase> = {}): AdminOperationCase {
  const sourceType = overrides.sourceType ?? "NOTIFICATION";
  return {
    id: "case-notification",
    sourceType,
    clubId: null,
    state: "OPEN",
    severity: "WARNING",
    summaryCode: "NOTIFICATION_DELIVERY_FAILURE",
    firstObservedAt: "2026-08-04T08:00:00Z",
    lastObservedAt: "2026-08-04T09:55:00Z",
    snoozedUntil: null,
    resolvedAt: null,
    assignedToMe: true,
    reopenCount: 0,
    version: 3,
    impactCount: 2,
    detailHref: "/admin/notifications?focus=delivery",
    allowedActions: ["ACKNOWLEDGE", "SNOOZE", "RESOLVE"],
    source: {
      sourceType,
      status: "AVAILABLE",
      generatedAt,
      lastSuccessfulAt: generatedAt,
      authoritative: true,
    },
    ...overrides,
  };
}

function listResponse(items = [operationCase()]): AdminOperationCasesResponse {
  return {
    schema: "admin.operation_cases.v1",
    generatedAt,
    counts: { open: items.filter((item) => item.state !== "RESOLVED").length, critical: 0, assignedToMe: 1, snoozed: 0 },
    sources: [operationCase().source],
    items,
    nextCursor: null,
  };
}

function detailResponse(item = operationCase()): AdminOperationCaseDetailResponse {
  return {
    schema: "admin.operation_cases.v1",
    item,
    history: [{
      fromState: null,
      toState: "OPEN",
      action: null,
      reasonCode: "SIGNAL_OPENED",
      occurredAt: "2026-08-04T08:00:00Z",
      caseVersion: 1,
    }],
  };
}

function seededClient(items = [operationCase()]) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } },
  });
  client.setQueryData(platformAdminOperationCasesQuery().queryKey, listResponse(items));
  client.setQueryData(platformAdminOperationCasesQuery({ states: ["OPEN"] }).queryKey, listResponse(items));
  client.setQueryData(platformAdminOperationCasePagesQuery().queryKey, {
    pages: [listResponse(items)],
    pageParams: [null],
  });
  client.setQueryData(platformAdminOperationCasePagesQuery({ states: ["OPEN"] }).queryKey, {
    pages: [listResponse(items)],
    pageParams: [null],
  });
  for (const item of items) {
    client.setQueryData(platformAdminOperationCaseQuery(item.id).queryKey, detailResponse(item));
  }
  return client;
}

function freshClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } },
  });
}

function LocationProbe() {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output aria-label="current location">{location.pathname}{location.search}</output>
      <button type="button" onClick={() => navigate(-1)}>뒤로</button>
    </>
  );
}

function renderRoute(client: QueryClient, initialEntry = "/admin/today") {
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AdminTodayRoute />
        <LocationProbe />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  operationsApi.fetchDetail.mockReset();
  operationsApi.fetchList.mockResolvedValue(listResponse());
  operationsApi.fetchDetail.mockResolvedValue(detailResponse());
});

describe("AdminTodayRoute", () => {
  it("opens a linked case outside the current page without counting it as a row", async () => {
    const user = userEvent.setup();
    operationsApi.fetchList.mockResolvedValue({ ...listResponse(), nextCursor: "next" });
    operationsApi.fetchDetail.mockResolvedValue(detailResponse(operationCase({ id: "older", version: 8 })));
    renderRoute(freshClient(), "/admin/today?case=older&state=open&source=notification");
    await screen.findByRole("region", { name: "처리할 일 상세" });
    expect(operationsApi.fetchDetail).toHaveBeenCalledWith("older");
    expect(operationsApi.fetchList).toHaveBeenCalledTimes(1);
    expect(screen.getByText("1+건")).toBeVisible();
    expect(screen.getByText(/현재 목록에 없는 업무입니다/)).toBeVisible();
    expect(screen.getByLabelText("current location")).toHaveTextContent("case=older");
    await user.click(screen.getByRole("button", { name: "상세 닫기" }));
    expect(screen.getByLabelText("current location")).toHaveTextContent("/admin/today?state=open&source=notification");
    expect(screen.queryByRole("region", { name: "처리할 일 상세" })).toBeNull();
  });

  it.each([403, 404, 503])("does not offer mutations for failed direct reads (%s)", async (status) => {
    operationsApi.fetchDetail.mockRejectedValueOnce(Object.assign(new Error(), { status }));
    renderRoute(freshClient(), "/admin/today?case=missing");
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(status === 503 ? "다시" : "열 수 없습니다");
    expect(screen.queryByRole("button", { name: "확인 처리" })).toBeNull();
    expect(screen.getByLabelText("current location")).toHaveTextContent("case=missing");
    if (status === 503) {
      operationsApi.fetchDetail.mockResolvedValue(detailResponse(operationCase({ id: "missing" })));
      await userEvent.click(screen.getByRole("button", { name: "상세 다시 확인" }));
      expect(await screen.findByRole("region", { name: "처리할 일 상세" })).toBeVisible();
      expect(operationsApi.fetchList).toHaveBeenCalledTimes(1);
    }
  });

  it("rejects a different detail ID even if the list has that ID", async () => {
    renderRoute(freshClient(), "/admin/today?case=wrong-id");
    expect(await screen.findByRole("alert")).toHaveTextContent("열 수 없습니다");
    expect(screen.queryByRole("region", { name: "처리할 일 상세" })).toBeNull();
  });

  it("keeps the clicked row selected when a linked response arrives late", async () => {
    let finish!: (response: AdminOperationCaseDetailResponse) => void;
    const late = new Promise<AdminOperationCaseDetailResponse>(resolve => { finish = resolve; });
    operationsApi.fetchDetail.mockReturnValueOnce(late);
    const client = freshClient();
    renderRoute(client, "/admin/today?case=slow");
    await waitFor(() => expect(operationsApi.fetchDetail).toHaveBeenCalledWith("slow"));
    await userEvent.click(screen.getByRole("button", { name: /알림 전달 실패/ }));
    await screen.findByRole("region", { name: "처리할 일 상세" });
    finish(detailResponse(operationCase({ id: "slow", state: "RESOLVED", allowedActions: [] })));
    await waitFor(() => expect(client.isFetching({ queryKey: adminOperationsKeys.detail("slow") })).toBe(0));
    expect(screen.getByLabelText("current location")).toHaveTextContent("case=case-notification");
    expect(screen.getByRole("button", { name: "확인 처리" })).toBeEnabled();
    expect(screen.queryByText(/현재 목록에 없는 업무/)).toBeNull();
  });

  it("preserves the history scope when dismissing an unfiltered old URL", async () => {
    operationsApi.fetchDetail.mockResolvedValue(detailResponse(operationCase({ id: "old" })));
    renderRoute(freshClient(), "/admin/today?case=old&source=notification");
    await screen.findByRole("region", { name: "처리할 일 상세" });
    await userEvent.click(screen.getByRole("button", { name: "상세 닫기" }));
    expect(screen.getByRole("combobox", { name: "상태 필터" })).toHaveValue("all");
    await waitFor(() => expect(operationsApi.fetchList).toHaveBeenLastCalledWith({
      states: ["OPEN", "ACKNOWLEDGED", "SNOOZED", "RESOLVED"], sources: ["NOTIFICATION"],
    }));
  });

  it("does not expose a cached case after a new denial", async () => {
    const client = freshClient();
    client.setQueryData(adminOperationsKeys.detail("old"), detailResponse(operationCase({ id: "old" })));
    operationsApi.fetchDetail.mockRejectedValueOnce(Object.assign(new Error(), { status: 403 }));
    renderRoute(client, "/admin/today?case=old");
    expect(await screen.findByRole("alert")).toHaveTextContent("열 수 없습니다");
    expect(screen.queryByRole("region", { name: "처리할 일 상세" })).toBeNull();
  });

  it("keeps writes disabled while the detail is behind the list", async () => {
    const current = operationCase({ version: 7 });
    operationsApi.fetchList.mockResolvedValue(listResponse([current]));
    renderRoute(freshClient(), "/admin/today?case=case-notification");
    const retry = await screen.findByRole("button", { name: "상세 다시 확인" });
    await waitFor(() => expect(retry).toBeEnabled());
    expect(screen.getByRole("button", { name: "확인 처리" })).toBeDisabled();
    operationsApi.fetchDetail.mockResolvedValue(detailResponse(current));
    await userEvent.click(retry);
    await waitFor(() => expect(screen.getByRole("button", { name: "확인 처리" })).toBeEnabled());
    expect(operationsApi.acknowledge).not.toHaveBeenCalled();
  });

  it("queries unresolved cases before paging and replaces filters for global counts", async () => {
    const user = userEvent.setup();
    const client = seededClient();
    operationsApi.fetchList.mockResolvedValue(listResponse());
    renderRoute(client, "/admin/today?source=notification");
    const states = ["OPEN", "ACKNOWLEDGED", "SNOOZED"];
    await waitFor(() => expect(operationsApi.fetchList).toHaveBeenCalledWith({ states, sources: ["NOTIFICATION"] }));
    await user.click(await screen.findByRole("button", { name: "내 담당 1건" }));
    await waitFor(() => expect(operationsApi.fetchList).toHaveBeenCalledWith({ states, assignee: "ME" }));
    await user.click(await screen.findByRole("button", { name: "긴급 0건" }));
    await waitFor(() => expect(operationsApi.fetchList).toHaveBeenCalledWith({ states, severities: ["CRITICAL"] }));
    await user.click(await screen.findByRole("button", { name: "보류 0건" }));
    await waitFor(() => expect(operationsApi.fetchList).toHaveBeenCalledWith({ states: ["SNOOZED"] }));
    await user.click(await screen.findByRole("button", { name: "회차 마감" }));
    await waitFor(() => expect(operationsApi.fetchList).toHaveBeenCalledWith({ states, sources: ["CLOSING_RISK"] }));
    await user.click(await screen.findByRole("button", { name: "해결 · 대상 제외" }));
    await waitFor(() => expect(operationsApi.fetchList).toHaveBeenCalledWith({ states: ["RESOLVED"] }));
  });

  it("restores a seeded case selection and renders the queue and inspector", async () => {
    const { container } = renderRoute(seededClient(), "/admin/today?case=case-notification");

    expect(await screen.findByRole("heading", { name: "오늘의 운영" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "처리할 일 목록" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "처리할 일 상세" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /알림 전달 실패·재처리 확인/ })).toHaveAttribute("aria-pressed", "true");
    expect(findUnnamedInteractiveElements(container)).toEqual([]);
  });

  it("preserves a visible selected case when a filter changes", async () => {
    const user = userEvent.setup();
    renderRoute(seededClient(), "/admin/today?case=case-notification");

    await user.selectOptions(await screen.findByRole("combobox", { name: "상태 필터" }), "open");

    await waitFor(() => {
      expect(screen.getByLabelText("current location")).toHaveTextContent(
        "/admin/today?case=case-notification&state=open",
      );
    });
    expect(screen.getByRole("button", { name: /알림 전달 실패·재처리 확인/ })).toHaveAttribute("aria-pressed", "true");
  });

  it("does not expose lifecycle mutation buttons to support", async () => {
    renderRoute(
      seededClient([operationCase({ allowedActions: [] })]),
      "/admin/today?case=case-notification",
    );

    expect(await screen.findByText("현재 역할은 상태 변경 없이 운영 근거만 확인할 수 있습니다.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "확인 처리" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "해결 확인" })).not.toBeInTheDocument();
  });

  it("recovers from a 409 by announcing refresh-required copy and refetching detail", async () => {
    const user = userEvent.setup();
    operationsApi.acknowledge.mockRejectedValue(
      Object.assign(new Error("다른 운영자가 먼저 상태를 변경했습니다."), {
        status: 409,
        code: "CASE_VERSION_CONFLICT",
      }),
    );
    const client = seededClient();
    renderRoute(client, "/admin/today?case=case-notification");

    await user.click(await screen.findByRole("button", { name: "확인 처리" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "최신 상태를 다시 불러왔습니다. 내용을 확인한 뒤 다시 시도해 주세요.",
    );
    await waitFor(() => expect(operationsApi.fetchDetail).toHaveBeenCalledWith("case-notification"));
    expect(client.getQueryState(adminOperationsKeys.detail("case-notification"))?.fetchStatus).toBe("idle");
  });

  it("never lets an older detail version overwrite a newer polled list lifecycle", async () => {
    const user = userEvent.setup();
    const currentListCase = operationCase({
      state: "ACKNOWLEDGED",
      version: 5,
      allowedActions: ["SNOOZE", "RESOLVE"],
    });
    const staleDetailCase = operationCase({ state: "OPEN", version: 4 });
    operationsApi.acknowledge.mockResolvedValue({
      schema: "admin.operation_cases.v1",
      ...currentListCase,
      state: "ACKNOWLEDGED",
      version: 6,
    });
    operationsApi.fetchDetail.mockResolvedValue(detailResponse(currentListCase));
    const client = seededClient([currentListCase]);
    client.setQueryData(
      platformAdminOperationCaseQuery(currentListCase.id).queryKey,
      detailResponse(staleDetailCase),
    );

    renderRoute(client, "/admin/today?case=case-notification");

    expect(await screen.findAllByText("현재 상태 · 확인됨")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "확인 처리" })).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "보류 기간" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "보류 기간" }));
    await user.click(screen.getByRole("button", { name: "4시간 보류" }));

    await waitFor(() => {
      expect(operationsApi.snooze).toHaveBeenCalledWith(
        "case-notification",
        5,
        expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
      );
    });
  });

  it("loads cursor continuations into one queue while preserving filters and selection", async () => {
    const user = userEvent.setup();
    const first = operationCase({ id: "case-first", severity: "CRITICAL" });
    operationsApi.fetchDetail.mockResolvedValue(detailResponse(first));
    const second = operationCase({ id: "case-second", severity: "WARNING" });
    operationsApi.fetchList.mockImplementation(async (filter: { cursor?: string }) => {
      if (filter.cursor === "cursor-page-2") return listResponse([second]);
      return { ...listResponse([first]), nextCursor: "cursor-page-2" };
    });
    const client = freshClient();

    renderRoute(client, "/admin/today?case=case-first&state=open&source=notification");

    expect(await screen.findByRole("button", { name: /case-first|알림 전달 실패/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await user.click(screen.getByRole("button", { name: "처리할 일 더 보기" }));

    expect(await screen.findAllByRole("button", { name: /알림 전달 실패/ })).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "처리할 일 더 보기" })).not.toBeInTheDocument();
    expect(operationsApi.fetchList).toHaveBeenNthCalledWith(1, {
      states: ["OPEN"],
      sources: ["NOTIFICATION"],
    });
    expect(operationsApi.fetchList).toHaveBeenNthCalledWith(2, {
      states: ["OPEN"],
      sources: ["NOTIFICATION"],
      cursor: "cursor-page-2",
    });
    expect(screen.getByLabelText("current location")).toHaveTextContent(
      "/admin/today?case=case-first&state=open&source=notification",
    );
    expect(screen.getByRole("button", { name: /알림 전달 실패/, pressed: true })).toBeInTheDocument();
  });

  it("explains an active signal without mislabeling it as a version conflict", async () => {
    const user = userEvent.setup();
    operationsApi.resolve.mockRejectedValue(
      Object.assign(new Error("현재 신호가 여전히 활성 상태입니다."), {
        status: 409,
        code: "CASE_STILL_ACTIVE",
      }),
    );
    renderRoute(seededClient(), "/admin/today?case=case-notification");

    await user.click(await screen.findByRole("button", { name: "해결 확인" }));
    await user.click(screen.getByRole("button", { name: "신호 재검증 후 해결" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "신호가 아직 활성 상태입니다. 운영 상세에서 원인을 해소한 뒤 다시 확인해 주세요.",
    );
    expect(operationsApi.fetchDetail).toHaveBeenCalledTimes(1);
  });

  it("restores user-selected filters through browser history", async () => {
    const user = userEvent.setup();
    renderRoute(seededClient(), "/admin/today?case=case-notification");

    const filter = await screen.findByRole("combobox", { name: "상태 필터" });
    await user.selectOptions(filter, "open");
    await waitFor(() => expect(filter).toHaveValue("open"));

    await user.click(screen.getByRole("button", { name: "뒤로" }));

    await waitFor(() => {
      expect(screen.getByLabelText("current location")).toHaveTextContent(
        "/admin/today?case=case-notification",
      );
      expect(filter).toHaveValue("all");
    });
  });

  it("retries an unavailable source through the list query without running a lifecycle mutation", async () => {
    const user = userEvent.setup();
    const unavailable = {
      ...operationCase().source,
      sourceType: "AI_JOB" as const,
      status: "UNAVAILABLE" as const,
      lastSuccessfulAt: "2026-08-04T09:20:00Z",
      authoritative: false,
    };
    const response = { ...listResponse(), sources: [operationCase().source, unavailable] };
    const client = seededClient();
    client.setQueryData(platformAdminOperationCasesQuery().queryKey, response);
    client.setQueryData(platformAdminOperationCasePagesQuery().queryKey, {
      pages: [response],
      pageParams: [null],
    });
    operationsApi.fetchList.mockResolvedValue(response);
    renderRoute(client, "/admin/today?case=case-notification");

    await user.click(await screen.findByRole("button", { name: "AI 작업 다시 확인" }));

    await waitFor(() => expect(operationsApi.fetchList).toHaveBeenCalledTimes(1));
    expect(operationsApi.acknowledge).not.toHaveBeenCalled();
    expect(operationsApi.snooze).not.toHaveBeenCalled();
    expect(operationsApi.resolve).not.toHaveBeenCalled();
  });

  it("replaces the command surface with a safe alert when list access is denied", async () => {
    operationsApi.fetchList.mockRejectedValue(
      Object.assign(new Error("forbidden"), { status: 403, code: "FORBIDDEN" }),
    );
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    renderRoute(client);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "현재 역할로 처리할 일을 확인할 수 없습니다. 권한을 확인해 주세요.",
    );
    expect(screen.queryByRole("region", { name: "처리할 일 목록" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "확인 처리" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "해결 확인" })).not.toBeInTheDocument();
  });

  it("removes stale lifecycle actions when a mutation is denied", async () => {
    const user = userEvent.setup();
    operationsApi.acknowledge.mockRejectedValue(
      Object.assign(new Error("forbidden"), { status: 403, code: "FORBIDDEN" }),
    );
    renderRoute(seededClient(), "/admin/today?case=case-notification");

    await user.click(await screen.findByRole("button", { name: "확인 처리" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "상태 변경 권한이 더 이상 유효하지 않습니다. 새로고침 후 권한을 확인해 주세요.",
    );
    expect(screen.queryByRole("button", { name: "확인 처리" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "해결 확인" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /알림 전달 실패/ }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "상태 변경 권한이 더 이상 유효하지 않습니다. 새로고침 후 권한을 확인해 주세요.",
    );
    expect(screen.queryByRole("button", { name: "확인 처리" })).not.toBeInTheDocument();
  });
});

it("shows the current incident age from the server list and matching detail only", async () => {
  const item = operationCase({ reopenCount: 1, version: 2 });
  const detail: AdminOperationCaseDetailResponse = {
    ...detailResponse(item),
    history: [{
      fromState: "RESOLVED", toState: "OPEN", action: null, reasonCode: "SIGNAL_REOPENED",
      occurredAt: "2026-08-04T09:45:00Z", caseVersion: 2,
    }],
  };
  const client = seededClient([item]);
  client.setQueryData(platformAdminOperationCaseQuery(item.id).queryKey, detail);
  operationsApi.fetchDetail.mockResolvedValue(detail);
  operationsApi.fetchList.mockResolvedValue(listResponse([item]));
  renderRoute(client, "/admin/today?case=case-notification");
  expect(await screen.findByText("이번 발생 후 경과")).toBeVisible();
  expect(screen.getByText("15분 · 미룬 시간 포함")).toBeVisible();
});
