import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, useLocation, useNavigate } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
import { ReadMatesSessionExpiredError } from "@/shared/api/client";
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

describe("when the list and the open detail have the same version", () => {
  const path = "/admin/today?case=case-notification";
  const pagesKey = platformAdminOperationCasePagesQuery().queryKey;
  const detailKey = adminOperationsKeys.detail("case-notification");
  const observedAt = (time: string, overrides: Partial<AdminOperationCase> = {}) => operationCase({
    lastObservedAt: time,
    source: { ...operationCase().source, generatedAt: time, lastSuccessfulAt: time },
    ...overrides,
  });
  const newer = observedAt("2026-08-04T10:05:00Z", {
    severity: "CRITICAL", impactCount: 7, assignedToMe: false, assignment: "OTHER",
  });
  const inspector = () => screen.getByRole("region", { name: "처리할 일 상세" });
  const refresh = (client: QueryClient) =>
    act(() => client.refetchQueries({ queryKey: adminOperationsKeys.lists() }));
  const openCase = async () => {
    const client = freshClient();
    renderRoute(client, path);
    await waitFor(() => expect(screen.getByRole("button", { name: "확인 처리" })).toBeEnabled());
    return client;
  };
  // An explicit time keeps two results from sharing one millisecond.
  const receiveList = (client: QueryClient, response: AdminOperationCasesResponse) => act(async () => {
    const updatedAt = (client.getQueryState(detailKey)?.dataUpdatedAt ?? 0) + 1_000;
    client.setQueryData(pagesKey, { pages: [response], pageParams: [null] }, { updatedAt });
  });
  const receiveDetail = (client: QueryClient, item: AdminOperationCase, after = 1_000) => act(async () => {
    const updatedAt = (client.getQueryState(pagesKey)?.dataUpdatedAt ?? 0) + after;
    client.setQueryData(detailKey, detailResponse(item), { updatedAt });
  });

  it("shows the refreshed list values in the detail and keeps its history", async () => {
    const client = await openCase();
    expect(inspector()).toHaveTextContent("영향 2건");
    operationsApi.fetchList.mockResolvedValue(listResponse([newer]));
    await refresh(client);

    await waitFor(() => expect(inspector()).toHaveTextContent("영향 7건"));
    expect(inspector()).toHaveTextContent("심각도 · 긴급");
    expect(inspector()).toHaveTextContent("다른 관리자 담당");
    expect(inspector().querySelector(`time[datetime="${newer.lastObservedAt}"]`)).not.toBeNull();
    expect(inspector()).toHaveTextContent("신호가 처음 감지됨");
    expect(screen.getByRole("button", { name: "확인 처리" })).toBeEnabled();
    expect(operationsApi.fetchDetail).toHaveBeenCalledTimes(1);

    operationsApi.fetchList.mockRejectedValue(Object.assign(new Error(), { status: 503 }));
    await refresh(client);
    expect(await screen.findByText(/목록을 갱신하지 못했습니다/)).toBeVisible();
    expect(inspector()).toHaveTextContent("영향 7건");
    expect(screen.queryByRole("button", { name: "확인 처리" })).toBeNull();
  });

  it("removes every state change as soon as a refreshed list no longer allows it", async () => {
    const client = await openCase();
    await userEvent.click(screen.getByRole("button", { name: "해결 확인" }));
    expect(screen.getByRole("button", { name: "신호 재검증 후 해결" })).toBeEnabled();

    // A role change alone does not move any server time of the case.
    await receiveList(client, listResponse([operationCase({ allowedActions: [] })]));

    expect(await screen.findByText("현재 역할은 상태 변경 없이 운영 근거만 확인할 수 있습니다.")).toBeVisible();
    for (const name of ["확인 처리", "보류 기간", "해결 확인", "신호 재검증 후 해결"]) {
      expect(screen.queryByRole("button", { name })).toBeNull();
    }
    expect(inspector()).toHaveTextContent("신호가 처음 감지됨");
  });

  it("prefers a detail that was read after the list", async () => {
    const client = await openCase();
    await receiveList(client, listResponse([operationCase({ allowedActions: [] })]));
    await waitFor(() => expect(screen.queryByRole("button", { name: "확인 처리" })).toBeNull());

    await receiveDetail(client, operationCase());
    await waitFor(() => expect(screen.getByRole("button", { name: "확인 처리" })).toBeEnabled());
  });

  it("does not let a late list response replace a detail with a newer observation", async () => {
    const client = await openCase();
    await receiveDetail(client, newer);
    await waitFor(() => expect(inspector()).toHaveTextContent("영향 7건"));

    const late = listResponse([operationCase({ impactCount: 4 })]);
    await receiveList(client, { ...late, counts: { ...late.counts, assignedToMe: 5 } });

    expect(await screen.findByRole("button", { name: "내 담당 5건" })).toBeVisible();
    expect(inspector()).toHaveTextContent("영향 7건");
    expect(inspector()).toHaveTextContent("심각도 · 긴급");
  });

  it("does not treat an earlier page as refreshed when only the next page loads", async () => {
    operationsApi.fetchList.mockImplementation(async (filter: { cursor?: string }) => filter.cursor
      ? listResponse([operationCase({ id: "case-second" })])
      : { ...listResponse(), nextCursor: "next" });
    const client = await openCase();
    await receiveDetail(client, operationCase({ allowedActions: [] }), 1);
    await waitFor(() => expect(screen.queryByRole("button", { name: "확인 처리" })).toBeNull());

    await userEvent.click(screen.getByRole("button", { name: "처리할 일 더 보기" }));

    await waitFor(() => expect(screen.getAllByRole("button", { name: /알림 전달 실패/ })).toHaveLength(2));
    expect(screen.queryByRole("button", { name: "확인 처리" })).toBeNull();
  });
});

describe("when the queue cannot be refreshed", () => {
  const failure = (status: number) => Object.assign(new Error(), { status });
  const refresh = (client: QueryClient) =>
    act(() => client.refetchQueries({ queryKey: adminOperationsKeys.lists() }));

  it("keeps the last confirmed work readable but not writable until the list recovers", async () => {
    const client = freshClient();
    renderRoute(client, "/admin/today?case=case-notification");
    await waitFor(() => expect(screen.getByRole("button", { name: "확인 처리" })).toBeEnabled());

    operationsApi.fetchList.mockRejectedValue(failure(503));
    await refresh(client);

    expect(await screen.findByRole("alert")).toHaveTextContent(/목록을 갱신하지 못했습니다.*19:00 기준/);
    expect(screen.getByRole("button", { name: /알림 전달 실패/ })).toBeVisible();
    expect(screen.getByRole("region", { name: "처리할 일 상세" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "확인 처리" })).toBeNull();
    expect(screen.queryByText(/현재 역할은 상태 변경/)).toBeNull();
    expect(screen.queryByText("전체 신호 정상")).toBeNull();

    operationsApi.fetchList.mockResolvedValue(listResponse());
    await userEvent.click(screen.getByRole("button", { name: "목록 다시 확인" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "확인 처리" })).toBeEnabled());
    expect(screen.queryByText(/목록을 갱신하지 못했습니다/)).toBeNull();
  });

  it("does not turn a stale empty list into a confirmed zero", async () => {
    const client = freshClient();
    operationsApi.fetchList.mockResolvedValue(listResponse([]));
    renderRoute(client);
    expect(await screen.findByText("미해결 업무가 없습니다.")).toBeVisible();

    operationsApi.fetchList.mockRejectedValue(failure(503));
    await refresh(client);

    expect(await screen.findByRole("alert")).toHaveTextContent("목록을 갱신하지 못했습니다");
    expect(screen.queryByText("미해결 업무가 없습니다.")).toBeNull();
    expect(screen.getByText("확인된 범위에서 조건에 맞는 항목이 없습니다.")).toBeVisible();
  });

  it("hides cached work once access is denied", async () => {
    const client = freshClient();
    renderRoute(client, "/admin/today?case=case-notification");
    await screen.findByRole("region", { name: "처리할 일 상세" });
    operationsApi.fetchList.mockRejectedValue(failure(403));
    await refresh(client);
    expect(await screen.findByText(/현재 역할로 처리할 일을 확인할 수 없습니다/)).toBeVisible();
    expect(screen.queryByRole("region", { name: "처리할 일 목록" })).toBeNull();
    expect(screen.queryByRole("region", { name: "처리할 일 상세" })).toBeNull();
  });

  const cachedCases = (client: QueryClient) =>
    client.getQueriesData({ queryKey: adminOperationsKeys.cases() }).filter(([, data]) => data !== undefined);
  const expectNoCases = (client: QueryClient) => {
    expect(cachedCases(client)).toEqual([]);
    expect(screen.queryByRole("region", { name: "처리할 일 목록" })).toBeNull();
    expect(screen.queryByRole("region", { name: "처리할 일 상세" })).toBeNull();
    expect(screen.queryByRole("button", { name: /알림 전달 실패/ })).toBeNull();
  };

  it.each([
    ["403", failure(403)],
    ["401", failure(401)],
    ["an expired session", new ReadMatesSessionExpiredError()],
  ])("does not bring revoked work back after %s until a new list is approved", async (_name, denial) => {
    const client = freshClient();
    renderRoute(client, "/admin/today?case=case-notification");
    await waitFor(() => expect(screen.getByRole("button", { name: "확인 처리" })).toBeEnabled());
    const detailReads = operationsApi.fetchDetail.mock.calls.length;

    operationsApi.fetchList.mockRejectedValue(denial);
    await refresh(client);
    await screen.findByRole("button", { name: "다시 시도" });
    expectNoCases(client);

    const listError = () => client.getQueryState(adminOperationsKeys.pages())?.error;
    // A 401 and a 503 share one message, so let the last result render before reading the screen.
    const rendered = () => act(() => new Promise<void>(resolve => { setTimeout(resolve, 0); }));
    operationsApi.fetchList.mockRejectedValue(failure(503));
    await refresh(client);
    expect(listError()).toMatchObject({ status: 503 });
    await rendered();
    expect(await screen.findByText(/처리할 일을 불러오지 못했습니다/)).toBeVisible();
    expectNoCases(client);

    operationsApi.fetchList.mockRejectedValue(new TypeError("Failed to fetch"));
    await userEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    await waitFor(() => expect(listError()).toBeInstanceOf(TypeError));
    await rendered();
    expect(await screen.findByText(/처리할 일을 불러오지 못했습니다/)).toBeVisible();
    expectNoCases(client);
    expect(operationsApi.fetchDetail).toHaveBeenCalledTimes(detailReads);

    operationsApi.fetchList.mockResolvedValue(listResponse());
    await userEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "확인 처리" })).toBeEnabled());
    expect(operationsApi.fetchDetail).toHaveBeenCalledTimes(detailReads + 1);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each([
    ["the same filter", "/admin/today?case=case-notification"],
    ["another cached filter", "/admin/today?case=case-notification&state=open"],
  ])("keeps revoked work hidden after returning to %s", async (_name, returnTo) => {
    const client = seededClient();
    const first = renderRoute(client, "/admin/today?case=case-notification");
    await screen.findByRole("region", { name: "처리할 일 상세" });
    operationsApi.fetchList.mockRejectedValue(failure(403));
    await act(() => client.refetchQueries({ queryKey: adminOperationsKeys.pages(), exact: true }));
    await screen.findByText(/현재 역할로 처리할 일을 확인할 수 없습니다/);
    first.unmount();

    operationsApi.fetchList.mockRejectedValue(failure(503));
    const second = renderRoute(client, returnTo);
    expectNoCases(client);
    expect(await screen.findByText(/처리할 일을 불러오지 못했습니다/)).toBeVisible();
    expectNoCases(client);
    second.unmount();

    onlineManager.setOnline(false);
    try {
      renderRoute(client, returnTo);
      expect(await screen.findByText("처리할 일을 불러오는 중입니다.")).toBeVisible();
      expectNoCases(client);
      operationsApi.fetchList.mockResolvedValue(listResponse());
    } finally {
      act(() => onlineManager.setOnline(true));
    }
    expect(await screen.findByRole("region", { name: "처리할 일 상세" })).toBeVisible();
  });

  it("recovers an unselected list without a leftover permission notice", async () => {
    const client = freshClient();
    renderRoute(client);
    await screen.findByRole("region", { name: "처리할 일 목록" });
    operationsApi.fetchList.mockRejectedValue(failure(403));
    await refresh(client);
    await screen.findByText(/현재 역할로 처리할 일을 확인할 수 없습니다/);

    operationsApi.fetchList.mockResolvedValue(listResponse());
    await userEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(await screen.findByRole("region", { name: "처리할 일 목록" })).toBeVisible();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("keeps loaded rows and actions when only the next page fails", async () => {
    let failing = true;
    operationsApi.fetchList.mockImplementation(async (filter: { cursor?: string }) => {
      if (!filter.cursor) return { ...listResponse(), nextCursor: "next" };
      if (failing) throw failure(503);
      return listResponse([operationCase({ id: "case-second" })]);
    });
    renderRoute(freshClient(), "/admin/today?case=case-notification");
    await userEvent.click(await screen.findByRole("button", { name: "처리할 일 더 보기" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("다음 업무를 불러오지 못했습니다.");
    expect(screen.getByRole("button", { name: /알림 전달 실패/ })).toBeVisible();
    await waitFor(() => expect(screen.getByRole("button", { name: "확인 처리" })).toBeEnabled());
    expect(screen.queryByText(/목록을 갱신하지 못했습니다/)).toBeNull();

    failing = false;
    await userEvent.click(screen.getByRole("button", { name: "처리할 일 더 보기" }));
    await waitFor(() => expect(screen.getAllByRole("button", { name: /알림 전달 실패/ })).toHaveLength(2));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("does not let the next page lift the block on a stale first page", async () => {
    let failing = false;
    operationsApi.fetchList.mockImplementation(async (filter: { cursor?: string }) => {
      if (filter.cursor) return listResponse([operationCase({ id: "case-second" })]);
      if (failing) throw failure(503);
      return { ...listResponse(), nextCursor: "next" };
    });
    const client = freshClient();
    renderRoute(client, "/admin/today?case=case-notification");
    await waitFor(() => expect(screen.getByRole("button", { name: "확인 처리" })).toBeEnabled());
    expect(screen.getByRole("button", { name: "처리할 일 더 보기" })).toBeEnabled();

    failing = true;
    await refresh(client);
    expect(await screen.findByText(/목록을 갱신하지 못했습니다/)).toBeVisible();
    expect(screen.queryByRole("button", { name: "처리할 일 더 보기" })).toBeNull();
    expect(screen.queryByRole("button", { name: "확인 처리" })).toBeNull();

    failing = false;
    await userEvent.click(screen.getByRole("button", { name: "목록 다시 확인" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "확인 처리" })).toBeEnabled());
    await userEvent.click(screen.getByRole("button", { name: "처리할 일 더 보기" }));
    await waitFor(() => expect(screen.getAllByRole("button", { name: /알림 전달 실패/ })).toHaveLength(2));
  });

  it("loads another listed case for reading while the list is stale", async () => {
    const other = operationCase({ id: "case-other" });
    operationsApi.fetchList.mockResolvedValue(listResponse([operationCase(), other]));
    operationsApi.fetchDetail.mockImplementation(async (id: string) =>
      detailResponse(id === other.id ? other : operationCase()));
    const client = freshClient();
    renderRoute(client, "/admin/today?case=case-notification");
    await waitFor(() => expect(screen.getByRole("button", { name: "확인 처리" })).toBeEnabled());
    operationsApi.fetchList.mockRejectedValue(failure(503));
    await refresh(client);
    await screen.findByText(/목록을 갱신하지 못했습니다/);

    await userEvent.click(screen.getByRole("button", { name: /알림 전달 실패/, pressed: false }));

    await waitFor(() => expect(screen.getByRole("region", { name: "처리할 일 상세" }))
      .toHaveTextContent("신호가 처음 감지됨"));
    expect(operationsApi.fetchDetail).toHaveBeenLastCalledWith(other.id);
    expect(screen.queryByText("최신 상태를 확인하고 있습니다.")).toBeNull();
    expect(screen.getByText("목록을 다시 확인한 뒤 상태를 변경할 수 있습니다.")).toBeVisible();
    expect(screen.queryByRole("button", { name: "확인 처리" })).toBeNull();

    operationsApi.fetchList.mockResolvedValue(listResponse([operationCase(), other]));
    await userEvent.click(screen.getByRole("button", { name: "목록 다시 확인" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "확인 처리" })).toBeEnabled());
  });

  it.each([
    [401, /요청한 업무를 열 수 없습니다/],
    [403, /요청한 업무를 열 수 없습니다/],
    [404, /요청한 업무를 열 수 없습니다/],
    [503, /업무를 불러오지 못했습니다/],
  ])("reports a failed detail (%s) while the list is stale", async (status, message) => {
    operationsApi.fetchList.mockResolvedValue(listResponse([operationCase(), operationCase({ id: "case-other" })]));
    operationsApi.fetchDetail.mockImplementation(async (id: string) => {
      if (id === "case-other") throw failure(status);
      return detailResponse();
    });
    const client = freshClient();
    renderRoute(client, "/admin/today?case=case-notification");
    await waitFor(() => expect(screen.getByRole("button", { name: "확인 처리" })).toBeEnabled());
    operationsApi.fetchList.mockRejectedValue(failure(503));
    await refresh(client);
    await screen.findByText(/목록을 갱신하지 못했습니다/);

    await userEvent.click(screen.getByRole("button", { name: /알림 전달 실패/, pressed: false }));

    expect(await screen.findByText(message)).toBeVisible();
    expect(screen.queryByRole("region", { name: "처리할 일 상세" })).toBeNull();
    expect(screen.queryByRole("button", { name: "확인 처리" })).toBeNull();
  });
});

describe("when a refresh drops the open case from the list", () => {
  const path = "/admin/today?case=case-notification&state=open";
  const resolved = operationCase({
    state: "RESOLVED", version: 4, resolvedAt: generatedAt, allowedActions: [],
  });
  const refresh = (client: QueryClient) =>
    act(() => client.refetchQueries({ queryKey: adminOperationsKeys.lists() }));
  const deferredDetail = () => {
    let finish!: (response: AdminOperationCaseDetailResponse) => void;
    operationsApi.fetchDetail.mockReturnValueOnce(
      new Promise<AdminOperationCaseDetailResponse>(resolve => { finish = resolve; }),
    );
    return (item: AdminOperationCase) => act(async () => finish(detailResponse(item)));
  };
  const openCase = async () => {
    const client = freshClient();
    renderRoute(client, path);
    await waitFor(() => expect(screen.getByRole("button", { name: "확인 처리" })).toBeEnabled());
    expect(operationsApi.fetchDetail).toHaveBeenCalledTimes(1);
    return client;
  };

  it("reads the detail once right away and blocks changes until it is confirmed", async () => {
    const client = await openCase();
    await userEvent.click(screen.getByRole("button", { name: "해결 확인" }));
    const finish = deferredDetail();
    operationsApi.fetchList.mockResolvedValue(listResponse([]));
    await refresh(client);

    await waitFor(() => expect(operationsApi.fetchDetail).toHaveBeenCalledTimes(2));
    expect(screen.getByRole("button", { name: "확인 처리" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "신호 재검증 후 해결" })).toBeDisabled();
    expect(screen.getByText("요청한 업무를 확인하고 있습니다.")).toBeVisible();
    expect(screen.queryByText(/현재 목록에 없는 업무/)).toBeNull();
    await refresh(client);
    expect(operationsApi.fetchDetail).toHaveBeenCalledTimes(2);

    await finish(resolved);
    expect(await screen.findByText("현재 상태 · 해결됨")).toBeVisible();
    expect(screen.getByText(/현재 목록에 없는 업무입니다/)).toBeVisible();
    expect(screen.queryByRole("button", { name: "확인 처리" })).toBeNull();
    expect(screen.queryByRole("button", { name: "신호 재검증 후 해결" })).toBeNull();
    expect(screen.getByLabelText("current location")).toHaveTextContent(path);
    await refresh(client);
    expect(operationsApi.fetchDetail).toHaveBeenCalledTimes(2);
    expect(operationsApi.resolve).not.toHaveBeenCalled();
  });

  it("allows changes again when the dropped case is confirmed as still open", async () => {
    const client = await openCase();
    operationsApi.fetchList.mockResolvedValue(listResponse([]));
    await refresh(client);
    await waitFor(() => expect(operationsApi.fetchDetail).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByRole("button", { name: "확인 처리" })).toBeEnabled());
    expect(screen.getByText(/현재 목록에 없는 업무입니다/)).toBeVisible();
    await refresh(client);
    expect(operationsApi.fetchDetail).toHaveBeenCalledTimes(2);
  });

  it.each([
    [401, /요청한 업무를 열 수 없습니다/],
    [403, /요청한 업무를 열 수 없습니다/],
    [503, /업무를 불러오지 못했습니다/],
  ])("reports a failed check (%s) without showing the earlier state or repeating it", async (status, message) => {
    const client = await openCase();
    operationsApi.fetchList.mockResolvedValue(listResponse([]));
    operationsApi.fetchDetail.mockRejectedValue(Object.assign(new Error(), { status }));
    await refresh(client);

    expect(await screen.findByText(message)).toBeVisible();
    expect(screen.queryByRole("region", { name: "처리할 일 상세" })).toBeNull();
    expect(screen.queryByRole("button", { name: "확인 처리" })).toBeNull();
    await refresh(client);
    expect(operationsApi.fetchDetail).toHaveBeenCalledTimes(2);

    if (status === 503) {
      operationsApi.fetchDetail.mockResolvedValue(detailResponse(resolved));
      await userEvent.click(screen.getByRole("button", { name: "상세 다시 확인" }));
      expect(await screen.findByText("현재 상태 · 해결됨")).toBeVisible();
      expect(operationsApi.fetchDetail).toHaveBeenCalledTimes(3);
    }
  });

  it.each([
    ["repeats a read that began before the drop and returned the earlier state", operationCase(), 2],
    ["accepts a read in progress that already explains the drop", resolved, 1],
  ])("%s", async (_name, firstResult, reads) => {
    const finish = deferredDetail();
    const client = freshClient();
    renderRoute(client, path);
    await waitFor(() => expect(operationsApi.fetchDetail).toHaveBeenCalledTimes(1));
    operationsApi.fetchDetail.mockResolvedValue(detailResponse(resolved));
    operationsApi.fetchList.mockResolvedValue(listResponse([]));
    await refresh(client);
    expect(operationsApi.fetchDetail).toHaveBeenCalledTimes(1);

    await finish(firstResult);
    expect(await screen.findByText("현재 상태 · 해결됨")).toBeVisible();
    expect(operationsApi.fetchDetail).toHaveBeenCalledTimes(reads);
  });

  it("does not repeat the read that follows the operator's own change", async () => {
    await openCase();
    const acknowledged = operationCase({ state: "ACKNOWLEDGED", version: 4, allowedActions: ["SNOOZE", "RESOLVE"] });
    operationsApi.acknowledge.mockResolvedValue({ schema: "admin.operation_cases.v1", ...acknowledged });
    operationsApi.fetchList.mockResolvedValue(listResponse([]));
    operationsApi.fetchDetail.mockResolvedValue(detailResponse(acknowledged));
    await userEvent.click(screen.getByRole("button", { name: "확인 처리" }));

    expect(await screen.findByText("현재 상태 · 확인됨")).toBeVisible();
    await waitFor(() => expect(screen.getByRole("button", { name: "보류 기간" })).toBeEnabled());
    expect(operationsApi.fetchDetail).toHaveBeenCalledTimes(2);
  });

  it("does not read a linked case again when it was never in the list", async () => {
    operationsApi.fetchDetail.mockResolvedValue(detailResponse(operationCase({ id: "older" })));
    const client = freshClient();
    renderRoute(client, "/admin/today?case=older&state=open");
    await waitFor(() => expect(screen.getByRole("button", { name: "확인 처리" })).toBeEnabled());
    await refresh(client);
    operationsApi.fetchList.mockResolvedValue(listResponse([]));
    await refresh(client);
    expect(operationsApi.fetchDetail).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "확인 처리" })).toBeEnabled();
  });

  it("does not treat a filter change as a dropped case", async () => {
    const client = await openCase();
    operationsApi.fetchList.mockResolvedValue(listResponse([]));
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "상태 필터" }), "snoozed");
    expect(await screen.findByText(/현재 목록에 없는 업무입니다/)).toBeVisible();
    // Opening another list already reads the linked case once.
    await waitFor(() => expect(operationsApi.fetchDetail).toHaveBeenCalledTimes(2));
    await refresh(client);
    expect(operationsApi.fetchDetail).toHaveBeenCalledTimes(2);
  });
});

describe("the next step of a single case", () => {
  const nextStep = "알림 전달 실패와 전송 지연, 재처리 결과를 확인하세요.";
  afterEach(() => { vi.unstubAllGlobals(); });

  it("stays on the selected row after returning from the mobile detail", async () => {
    vi.stubGlobal("matchMedia", vi.fn().mockImplementation(() => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })));
    renderRoute(freshClient());
    const row = await screen.findByRole("button", { name: /알림 전달 실패/ });
    expect(row).toHaveTextContent(nextStep);

    await userEvent.click(row);
    await userEvent.click(await screen.findByRole("button", { name: "목록으로" }));

    const returned = screen.getByRole("button", { name: /알림 전달 실패/, pressed: true });
    expect(returned).toHaveFocus();
    expect(returned).toHaveTextContent(nextStep);
    expect(screen.getByLabelText("current location")).toHaveTextContent("case=case-notification");
  });

  it("is not repeated on the desktop row beside the open detail", async () => {
    renderRoute(freshClient(), "/admin/today?case=case-notification");
    expect(await screen.findByRole("region", { name: "처리할 일 상세" })).toHaveTextContent(nextStep);
    expect(screen.getByRole("button", { name: /알림 전달 실패/, pressed: true })).not.toHaveTextContent(nextStep);
  });
});

it("does not report a filtered zero as normal when that source is not collected", async () => {
  const disabled = { ...operationCase().source, sourceType: "CLOSING_RISK" as const, status: "DISABLED" as const, authoritative: false };
  operationsApi.fetchList.mockResolvedValue({ ...listResponse([]), sources: [operationCase().source, disabled] });
  renderRoute(freshClient(), "/admin/today?state=open&source=closing_risk");
  expect(await screen.findByText("정보를 수집하지 못해 처리할 일이 있는지 알 수 없습니다.")).toBeVisible();
});

it("keeps the global count when only the filtered source is not collected", async () => {
  const failed = { ...operationCase().source, sourceType: "AI_JOB" as const, status: "UNAVAILABLE" as const, authoritative: false };
  operationsApi.fetchList.mockResolvedValue({ ...listResponse([]), sources: [operationCase().source, failed] });
  renderRoute(freshClient(), "/admin/today?state=open&source=ai_job");
  expect(await screen.findByText("건수 확인 불가")).toBeVisible();
  const scopes = screen.getByRole("group", { name: "처리할 일 요약" });
  expect(scopes).toHaveTextContent("확인된 업무 기준");
  expect(scopes).toHaveTextContent("미해결 0건");
});

it("keeps the quick filters usable without a count when nothing is collected", async () => {
  const user = userEvent.setup();
  operationsApi.fetchList.mockResolvedValue({
    ...listResponse([]),
    counts: { open: 0, critical: 0, assignedToMe: 0, snoozed: 0 },
    sources: [{ ...operationCase().source, status: "UNAVAILABLE", authoritative: false }],
  });
  renderRoute(freshClient());

  const scopes = await screen.findByRole("group", { name: "처리할 일 요약" });
  expect(scopes).toHaveTextContent("건수 확인 불가");
  expect(scopes).not.toHaveTextContent(/\d건/);
  expect(screen.getByRole("button", { name: "미해결" })).toHaveAttribute("aria-pressed", "true");
  for (const name of ["내 담당", "보류", "긴급"]) {
    await user.click(await screen.findByRole("button", { name }));
    await waitFor(() => expect(screen.getByRole("button", { name })).toHaveAttribute("aria-pressed", "true"));
  }
  expect(operationsApi.fetchList).toHaveBeenLastCalledWith({
    states: ["OPEN", "ACKNOWLEDGED", "SNOOZED"], severities: ["CRITICAL"],
  });
});

describe("unassigned platform work", () => {
  const states = ["OPEN", "ACKNOWLEDGED", "SNOOZED"];
  const assignedResult = "확인했습니다. ‘내 담당’ 목록에서 이어서 처리하세요.";
  const generalResult = "확인했습니다. 원인을 처리한 뒤 해결 여부를 확인하세요.";
  const unassigned =operationCase({ assignedToMe: false, assignment: "UNASSIGNED" });
  const counted = (items = [unassigned], count = 2): AdminOperationCasesResponse => {
    const response = listResponse(items);
    return { ...response, counts: { ...response.counts, unassigned: count } };
  };
  const search = () => Object.fromEntries(
    new URLSearchParams(screen.getByLabelText("current location").textContent?.split("?")[1] ?? ""),
  );

  it("replaces the other conditions, cursor and selection with every unassigned unresolved case", async () => {
    operationsApi.fetchList.mockResolvedValue(counted());
    operationsApi.fetchDetail.mockResolvedValue(detailResponse(unassigned));
    renderRoute(freshClient(), "/admin/today?case=case-notification&severity=warning&source=notification&assignee=me&cursor=next");
    await userEvent.click(await screen.findByRole("button", { name: "미배정 2건" }));

    await waitFor(() => expect(operationsApi.fetchList).toHaveBeenLastCalledWith({ states, assignee: "UNASSIGNED" }));
    expect(search()).toEqual({ state: "open,acknowledged,snoozed", assignee: "unassigned" });
    expect(await screen.findByRole("button", { name: "미배정 2건" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("region", { name: "처리할 일 상세" })).toBeNull();
  });

  it("combines with the other filters and can be cleared on its own", async () => {
    operationsApi.fetchList.mockResolvedValue(counted());
    renderRoute(freshClient(), "/admin/today?severity=warning&assignee=me");
    expect(await screen.findByRole("checkbox", { name: "내 담당만" })).toBeChecked();

    await userEvent.click(screen.getByRole("checkbox", { name: "미배정만" }));
    await waitFor(() => expect(screen.getByRole("checkbox", { name: "미배정만" })).toBeChecked());
    expect(screen.getByRole("checkbox", { name: "내 담당만" })).not.toBeChecked();
    expect(operationsApi.fetchList).toHaveBeenLastCalledWith({ states, severities: ["WARNING"], assignee: "UNASSIGNED" });

    await userEvent.click(screen.getByRole("checkbox", { name: "미배정만" }));
    await waitFor(() => expect(screen.getByRole("checkbox", { name: "미배정만" })).not.toBeChecked());
    expect(operationsApi.fetchList).toHaveBeenLastCalledWith({ states, severities: ["WARNING"] });
    expect(search()).toEqual({ state: "open,acknowledged,snoozed", severity: "warning" });
  });

  it.each([
    ["with the new field", { assignment: "ME" as const }],
    ["without the new field", { assignment: undefined }],
  ])("keeps the same detail open after an acknowledged case leaves the list %s", async (_name, assignment) => {
    operationsApi.fetchList.mockResolvedValue(counted());
    operationsApi.fetchDetail.mockResolvedValue(detailResponse(unassigned));
    renderRoute(
      freshClient(),
      "/admin/today?case=case-notification&state=open,acknowledged,snoozed&assignee=unassigned",
    );
    await waitFor(() => expect(screen.getByRole("button", { name: "확인 처리" })).toBeEnabled());

    const acknowledged = operationCase({
      ...assignment, state: "ACKNOWLEDGED", assignedToMe: true, version: 4, allowedActions: ["SNOOZE", "RESOLVE"],
    });
    operationsApi.acknowledge.mockResolvedValue({ schema: "admin.operation_cases.v1", ...acknowledged });
    operationsApi.fetchList.mockResolvedValue(counted([], 1));
    operationsApi.fetchDetail.mockResolvedValue(detailResponse(acknowledged));
    await userEvent.click(screen.getByRole("button", { name: "확인 처리" }));

    expect(operationsApi.acknowledge).toHaveBeenCalledExactlyOnceWith("case-notification", 3);
    expect(await screen.findByText("현재 상태 · 확인됨")).toBeVisible();
    await waitFor(() => expect(screen.getByRole("button", { name: "보류 기간" })).toBeEnabled());
    // One sentence gives both the result and the new place of the case.
    expect(screen.getAllByText(assignedResult)).toHaveLength(1);
    expect(screen.getByText(assignedResult).closest("[role=status]")).not.toBeNull();
    expect(screen.queryByText(generalResult)).toBeNull();
    expect(screen.queryByText(/현재 목록에 없는 업무/)).toBeNull();
    expect(screen.queryByText(/확인 처리하면 내 담당이 됩니다/)).toBeNull();
    expect(screen.getByRole("button", { name: "미배정 1건" })).toHaveAttribute("aria-pressed", "true");
    expect(search()).toMatchObject({ case: "case-notification", assignee: "unassigned" });
    // The operator's own assignment explains the drop, so the detail is not read a third time.
    expect(operationsApi.fetchDetail).toHaveBeenCalledTimes(2);

    await userEvent.click(screen.getByRole("button", { name: "상세 닫기" }));
    expect(search()).toEqual({ state: "open,acknowledged,snoozed", assignee: "unassigned" });
  });

  it("reports the new assignment once while the case stays in the list", async () => {
    operationsApi.fetchList.mockResolvedValue(counted());
    operationsApi.fetchDetail.mockResolvedValue(detailResponse(unassigned));
    renderRoute(freshClient(), "/admin/today?case=case-notification");
    await waitFor(() => expect(screen.getByRole("button", { name: "확인 처리" })).toBeEnabled());
    expect(screen.getByRole("button", { name: "확인 처리" })).toHaveAccessibleDescription("확인 처리하면 내 담당이 됩니다.");

    const mine = operationCase({ assignment: "ME", state: "ACKNOWLEDGED", version: 4, allowedActions: ["SNOOZE", "RESOLVE"] });
    operationsApi.acknowledge.mockResolvedValue({ schema: "admin.operation_cases.v1", ...mine });
    operationsApi.fetchList.mockResolvedValue(counted([mine], 1));
    operationsApi.fetchDetail.mockResolvedValue(detailResponse(mine));
    await userEvent.click(screen.getByRole("button", { name: "확인 처리" }));

    expect(await screen.findAllByText(assignedResult)).toHaveLength(1);
    expect(screen.queryByText(generalResult)).toBeNull();
  });

  it.each([
    ["another administrator already holds the case", { assignment: "OTHER" as const, assignedToMe: false }, { assignment: "OTHER" as const, assignedToMe: false }],
    ["the operator already holds the case", { assignment: "ME" as const, assignedToMe: true }, { assignment: "ME" as const, assignedToMe: true }],
    ["the earlier assignment is unknown", { assignment: undefined, assignedToMe: false }, { assignment: undefined, assignedToMe: true }],
    ["the response does not confirm the assignment", { assignment: "UNASSIGNED" as const, assignedToMe: false }, { assignment: "OTHER" as const, assignedToMe: false }],
  ])("does not claim a new assignment when %s", async (_name, before, after) => {
    const open = operationCase(before);
    operationsApi.fetchList.mockResolvedValue(listResponse([open]));
    operationsApi.fetchDetail.mockResolvedValue(detailResponse(open));
    renderRoute(freshClient(), "/admin/today?case=case-notification");
    await waitFor(() => expect(screen.getByRole("button", { name: "확인 처리" })).toBeEnabled());
    expect(screen.queryAllByText(/확인 처리하면 내 담당이 됩니다/)).toHaveLength(before.assignment === "UNASSIGNED" ? 1 : 0);

    const acknowledged = operationCase({ ...after, state: "ACKNOWLEDGED", version: 4, allowedActions: ["SNOOZE", "RESOLVE"] });
    operationsApi.acknowledge.mockResolvedValue({ schema: "admin.operation_cases.v1", ...acknowledged });
    operationsApi.fetchList.mockResolvedValue(listResponse([acknowledged]));
    operationsApi.fetchDetail.mockResolvedValue(detailResponse(acknowledged));
    await userEvent.click(screen.getByRole("button", { name: "확인 처리" }));

    expect(await screen.findByText(generalResult)).toBeVisible();
    expect(screen.queryByText(assignedResult)).toBeNull();
  });

  it("keeps the next step of the remaining row while a dropped case is open", async () => {
    const remaining = operationCase({ id: "case-other", assignedToMe: false, assignment: "UNASSIGNED" });
    operationsApi.fetchList.mockResolvedValue(counted([remaining], 1));
    operationsApi.fetchDetail.mockResolvedValue(detailResponse());
    renderRoute(freshClient(), "/admin/today?case=case-notification&assignee=unassigned");
    await screen.findByRole("region", { name: "처리할 일 상세" });
    expect(screen.getByRole("button", { name: /알림 전달 실패/ }))
      .toHaveTextContent("알림 전달 실패와 전송 지연, 재처리 결과를 확인하세요.");
  });

  it("offers a reset when an older server starts to reject the open filter", async () => {
    operationsApi.fetchList.mockResolvedValue(counted());
    operationsApi.fetchDetail.mockResolvedValue(detailResponse(unassigned));
    const client = freshClient();
    renderRoute(client, "/admin/today?state=open,acknowledged,snoozed&assignee=unassigned");
    await screen.findByRole("region", { name: "처리할 일 목록" });

    operationsApi.fetchList.mockImplementation(async (filter: { assignee?: string }) => {
      if (filter.assignee === "UNASSIGNED") throw Object.assign(new Error(), { status: 400 });
      return listResponse();
    });
    await act(() => client.refetchQueries({ queryKey: adminOperationsKeys.lists() }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("목록을 갱신하지 못했습니다");
    expect(screen.queryByRole("button", { name: "목록 다시 확인" })).toBeNull();
    await userEvent.click(within(alert).getByRole("button", { name: "조건 초기화" }));
    await waitFor(() => expect(operationsApi.fetchList).toHaveBeenLastCalledWith({ states }));
    expect(await screen.findByRole("region", { name: "처리할 일 목록" })).toBeVisible();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(search()).toEqual({});
  });

  it("does not offer the filter when the server has no count for it", async () => {
    renderRoute(freshClient(), "/admin/today?severity=warning");
    expect(await screen.findByRole("button", { name: "내 담당 1건" })).toBeVisible();
    expect(screen.queryByRole("button", { name: /미배정/ })).toBeNull();
    expect(screen.queryByRole("checkbox", { name: "미배정만" })).toBeNull();
  });

  it("recovers from a saved filter that the server rejects", async () => {
    operationsApi.fetchList.mockImplementation(async (filter: { assignee?: string }) => {
      if (filter.assignee === "UNASSIGNED") throw Object.assign(new Error(), { status: 400 });
      return listResponse();
    });
    renderRoute(freshClient(), "/admin/today?assignee=unassigned");
    expect(await screen.findByRole("alert")).toHaveTextContent("이 조건으로는 처리할 일을 조회할 수 없습니다.");
    await userEvent.click(screen.getByRole("button", { name: "조건 초기화" }));
    expect(await screen.findByRole("region", { name: "처리할 일 목록" })).toBeVisible();
    expect(search()).toEqual({});
  });

  it("keeps the filter usable without a number when nothing is collected", async () => {
    operationsApi.fetchList.mockResolvedValue({
      ...listResponse([]),
      counts: { open: 0, critical: 0, assignedToMe: 0, snoozed: 0, unassigned: 0 },
      sources: [{ ...operationCase().source, status: "UNAVAILABLE", authoritative: false }],
    });
    renderRoute(freshClient());
    await userEvent.click(await screen.findByRole("button", { name: "미배정" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "미배정" })).toHaveAttribute("aria-pressed", "true"));
    expect(screen.getByText("정보를 수집하지 못해 처리할 일이 있는지 알 수 없습니다.")).toBeVisible();
  });
});

it("does not send a platform-wide delivery failure to a club", async () => {
  renderRoute(freshClient());
  const row = await screen.findByRole("button", { name: /알림 전달 실패·재처리 확인/ });
  expect(row).toHaveTextContent("플랫폼");
  expect(row).toHaveTextContent("알림 전달 실패와 전송 지연, 재처리 결과를 확인하세요.");
  expect(row).not.toHaveTextContent("이 클럽");
});

it("opens the same case from a copied link without the sender's list conditions", async () => {
  const item = operationCase({ id: "older", version: 8, assignedToMe: false });
  operationsApi.fetchDetail.mockResolvedValue(detailResponse(item));
  const user = userEvent.setup();
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  try {
    const sender = renderRoute(
      freshClient(), "/admin/today?case=older&state=open&assignee=me&cursor=next&token=private#today-priorities",
    );
    await user.click(await screen.findByRole("button", { name: "업무 링크 복사" }));
    const copied = new URL(writeText.mock.calls[0][0]);
    expect(copied.href).toBe(window.location.origin + "/admin/today?case=older");
    sender.unmount();

    operationsApi.fetchList.mockClear();
    renderRoute(freshClient(), copied.pathname + copied.search);
    expect(await screen.findByRole("region", { name: "처리할 일 상세" })).toHaveTextContent("older");
    expect(operationsApi.fetchList).toHaveBeenCalledExactlyOnceWith({});
    expect(operationsApi.acknowledge).not.toHaveBeenCalled();
  } finally {
    Reflect.deleteProperty(navigator, "clipboard");
  }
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
