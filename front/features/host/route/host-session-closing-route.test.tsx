import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HostSessionClosingStatusResponse } from "@/features/host/api/host-contracts";

vi.mock("@/features/host/api/host-api", () => ({
  fetchHostSessionClosingStatus: vi.fn(),
  fetchManualNotificationDispatches: vi.fn(),
}));
vi.mock("./host-loader-auth", () => ({ requireHostLoaderAuth: vi.fn().mockResolvedValue(undefined) }));

import { fetchHostSessionClosingStatus, fetchManualNotificationDispatches } from "@/features/host/api/host-api";
import { hostSessionClosingLoaderFactory } from "./host-session-closing-data";
import { HostSessionClosingRoute } from "./host-session-closing-route";

const host = "/clubs/club-a/app/host";
const closing = `${host}/sessions/session-7/closing`;
const compose = `${host}/notifications?sessionId=session-7&eventType=SESSION_RECORD_UPDATED`;

const notAnnounced: HostSessionClosingStatusResponse = {
  schema: "host.session_closing_status.v1",
  session: {
    sessionId: "session-7",
    sessionNumber: 7,
    bookTitle: "Example Book",
    meetingDate: "2026-06-18",
    state: "PUBLISHED",
    recordVisibility: "MEMBER_ONLY",
  },
  overall: { state: "READY", label: "Ready", primaryAction: "SEND_NOTIFICATION" },
  checklist: [{
    id: "MEMBER_NOTIFICATION_SENT",
    state: "ACTION_REQUIRED",
    label: "Member notification sent",
    detail: "Pending",
    href: "/app/host/sessions/session-7/closing?view=notifications",
  }],
  evidence: {
    summaryPublished: true,
    highlightCount: 1,
    oneLinerCount: 1,
    feedbackDocumentState: "AVAILABLE",
    latestNotificationEvent: null,
    publicRecordHref: null,
    memberReflectionHref: null,
  },
};

const unconfirmed: HostSessionClosingStatusResponse = {
  ...notAnnounced,
  evidence: {
    ...notAnnounced.evidence,
    latestNotificationEvent: {
      eventType: "SESSION_RECORD_UPDATED", status: "PENDING", createdAt: "2026-06-18T10:00:00Z",
      inAppSent: 0, expectedInApp: 3, emailSent: 0, expectedEmail: 3,
    },
  },
};

function renderClosing(entry: string) {
  // Same freshness window as the app client: an unforced loader would reuse the old status.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });
  const router = createMemoryRouter([
    {
      path: "/clubs/:clubSlug/app/host/sessions/:sessionId/closing",
      element: <HostSessionClosingRoute />,
      loader: hostSessionClosingLoaderFactory(client),
      hydrateFallbackElement: <p>불러오는 중</p>,
    },
    { path: "/clubs/:clubSlug/app/host/notifications", element: <p>공지 작성 화면</p> },
  ], { initialEntries: [entry] });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

beforeEach(() => {
  const NativeRequest = globalThis.Request;
  vi.stubGlobal("Request", class extends NativeRequest {
    constructor(input: RequestInfo | URL, init?: RequestInit) {
      super(input, init === undefined ? init : { ...init, signal: undefined });
    }
  });
  vi.mocked(fetchHostSessionClosingStatus).mockReset().mockResolvedValue(notAnnounced);
  vi.mocked(fetchManualNotificationDispatches).mockReset().mockResolvedValue({ items: [], nextCursor: null });
});

afterEach(() => vi.unstubAllGlobals());

describe("HostSessionClosingRoute", () => {
  it("opens the composer for this club and session, then shows the new delivery on return", async () => {
    const router = renderClosing(closing);
    const next = await screen.findByRole("region", { name: "이번 회차 다음 조치" });
    expect(within(next).getByRole("link", { name: "기록 공지 작성" })).toHaveAttribute("href", compose);

    await act(async () => { await router.navigate(compose); });
    expect(await screen.findByText("공지 작성 화면")).toBeVisible();

    vi.mocked(fetchHostSessionClosingStatus).mockResolvedValue(unconfirmed);
    await act(async () => { await router.navigate(closing); });
    expect(await screen.findByText("공지 결과 확인 필요")).toBeVisible();
    expect(screen.getByRole("link", { name: "전달 결과 확인" })).toHaveAttribute("href", closing + "?view=notifications");
    expect(screen.queryByRole("link", { name: "기록 공지 작성" })).toBeNull();
    expect(fetchHostSessionClosingStatus).toHaveBeenLastCalledWith("session-7", { clubSlug: "club-a" });
  });

  it("leads the empty notice history to the composer instead of back to the editor", async () => {
    renderClosing(closing + "?view=notifications");
    const latest = await screen.findByRole("region", { name: "최근 기록 알림" });
    expect(within(latest).getByRole("link", { name: "기록 공지 작성" })).toHaveAttribute("href", compose);
    expect(screen.getByRole("link", { name: "← 마감과 공개" })).toHaveAttribute("href", closing);
  });

  it("asks to check an unconfirmed result and shows progress only from the dispatch record", async () => {
    vi.mocked(fetchHostSessionClosingStatus).mockResolvedValue(unconfirmed);
    vi.mocked(fetchManualNotificationDispatches).mockResolvedValue({
      items: [{
        manualDispatchId: "dispatch-1", eventId: "event-0001", source: "MANUAL", eventType: "SESSION_RECORD_UPDATED",
        sessionId: "session-7", sessionNumber: 7, bookTitle: "Example Book", requestedChannels: "BOTH",
        audience: "CONFIRMED_ATTENDEES", resend: false, requestedBy: "h***@example.com",
        targetCount: 3, expectedInAppCount: 3, expectedEmailCount: 3, eventStatus: "PUBLISHED",
        createdAt: "2026-06-18T10:00:00Z",
        delivery: {
          appSent: 3, emailSent: 0, emailPending: 3, emailRetry: 0, emailStopped: 0,
          emailSkipped: 0, sourceUnavailable: 0, nextRetryAt: null,
        },
      }],
      nextCursor: null,
    });
    renderClosing(closing + "?view=notifications");
    const latest = await screen.findByRole("region", { name: "최근 기록 알림" });
    expect(within(latest).getByRole("status")).toHaveTextContent("결과 확인 필요");
    expect(within(latest).getByText(/전달이 끝났는지 확인되지 않았어요/)).toBeVisible();
    expect(within(latest).getByRole("button", { name: "결과 새로고침" })).toBeEnabled();
    expect(within(latest).queryByRole("link")).toBeNull();
    expect(await screen.findByText("메일 처리 중 3건")).toBeVisible();
    expect(screen.queryByText("전달 내역 확인 필요")).toBeNull();
  });
});
