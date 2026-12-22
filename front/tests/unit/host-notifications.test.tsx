import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { createLoaderArgs } from "./helpers/router-test-args";
import { afterEach, describe, expect, it, vi } from "vitest";
import { hostNotificationsLoaderFactory } from "@/features/host/route/host-notifications-data";
import { HostNotificationsRoute } from "@/features/host/route/host-notifications-route";
import { combineManualOptions } from "@/features/host/route/host-notifications-route-model";
import {
  hostNotificationAuditQuery,
  hostNotificationDeliveriesQuery,
  hostNotificationEventsQuery,
  hostNotificationManualDispatchesQuery,
  hostNotificationManualOptionsQuery,
  hostNotificationPolicyQuery,
  hostNotificationSessionsQuery,
  hostNotificationSummaryQuery,
} from "@/features/host/queries/host-notification-queries";
import { HostNotificationsPage } from "@/features/host/ui/host-notifications-page";
import { ManualNotificationWorkbench } from "@/features/host/ui/notifications/manual-notification-workbench";
import type {
  HostNotificationDeliveryItem,
  HostNotificationEventItem,
  HostNotificationPolicyResponse,
  HostNotificationSummary,
  HostSessionListItem,
  ManualNotificationConfirmRequest,
  ManualNotificationOptionsResponse,
  ManualNotificationPreviewRequest,
  ManualNotificationPreviewResponse,
  NotificationTestMailAuditItem,
} from "@/features/host/api/host-contracts";

const summary: HostNotificationSummary = {
  pending: 2,
  failed: 1,
  dead: 1,
  sentLast24h: 3,
  latestFailures: [],
};

const audit: NotificationTestMailAuditItem[] = [
  {
    id: "audit-1",
    recipientEmail: "t***@example.com",
    status: "SENT",
    lastError: null,
    createdAt: "2026-04-29T00:00:00Z",
  },
];

const pendingEvent: HostNotificationEventItem = {
  id: "event-1",
  eventType: "FEEDBACK_DOCUMENT_PUBLISHED",
  status: "PENDING",
  attemptCount: 1,
  createdAt: "2026-04-29T00:00:00Z",
  updatedAt: "2026-04-29T00:00:00Z",
};

const deadDelivery: HostNotificationDeliveryItem = {
  id: "notification-1",
  eventId: "event-1",
  channel: "EMAIL",
  status: "DEAD",
  recipientEmail: "m***@example.com",
  attemptCount: 5,
  updatedAt: "2026-04-29T00:00:00Z",
};

const manualOptionsFixture: ManualNotificationOptionsResponse = {
  session: {
    sessionId: "session-1",
    sessionNumber: 8,
    bookTitle: "Example Book",
    date: "2026-05-20",
    state: "OPEN",
    visibility: "MEMBER",
    feedbackDocumentUploaded: true,
  },
  templates: [
    {
      eventType: "SESSION_REMINDER_DUE",
      contentRevision: "revision-1",
      label: "모임 전날 리마인더",
      enabled: true,
      disabledReason: null,
      defaultAudience: "ALL_ACTIVE_MEMBERS",
      allowedAudiences: ["ALL_ACTIVE_MEMBERS", "SESSION_PARTICIPANTS"],
      defaultChannels: "BOTH",
    },
    {
      eventType: "FEEDBACK_DOCUMENT_PUBLISHED",
      contentRevision: "revision-1",
      label: "피드백 문서 등록",
      enabled: false,
      disabledReason: "닫힌 모임의 피드백 문서가 등록된 뒤 발송할 수 있습니다.",
      defaultAudience: "CONFIRMED_ATTENDEES",
      allowedAudiences: ["CONFIRMED_ATTENDEES", "SESSION_PARTICIPANTS"],
      defaultChannels: "BOTH",
    },
  ],
  members: { items: [], nextCursor: null },
  recentDispatches: [],
};

const hostSessionOpen: HostSessionListItem = {
  recordStatus: "NOT_STARTED",
  needsAttention: false,
  hasDraft: false,
  liveRevision: 0,
  draftRevision: null,
  lastModifiedAt: null,
  sessionId: "session-open",
  sessionNumber: 9,
  title: "9회차 모임",
  bookTitle: "돈의 심리학",
  bookAuthor: "모건 하우절",
  bookImageUrl: null,
  date: "2026-07-15",
  startTime: "20:00",
  endTime: "22:00",
  locationLabel: "온라인",
  state: "OPEN",
  visibility: "MEMBER",
} as const;

const hostSessionDraft = {
  ...hostSessionOpen,
  sessionId: "session-draft",
  sessionNumber: 10,
  title: "10회차 모임",
  bookTitle: "다음 책",
  date: "2026-08-19",
  state: "DRAFT",
} as const;

const hostSessionCurrent: HostSessionListItem = {
  ...hostSessionOpen,
  sessionId: "session-1",
  sessionNumber: 8,
  title: "8회차 모임",
  bookTitle: "Example Book",
  bookAuthor: "Example Author",
  date: "2026-05-20",
};

const manualDispatch = {
  manualDispatchId: "dispatch-1",
  eventId: "event-manual",
  source: "MANUAL",
  eventType: "SESSION_REMINDER_DUE",
  sessionId: "session-1",
  sessionNumber: 8,
  bookTitle: "Example Book",
  requestedChannels: "BOTH",
  audience: "ALL_ACTIVE_MEMBERS",
  resend: true,
  requestedBy: "h***@example.com",
  targetCount: 17,
  expectedInAppCount: 17,
  expectedEmailCount: 14,
  eventStatus: "PUBLISHED",
  createdAt: "2026-05-13T10:10:00Z",
} as const;

type HostNotificationsPageProps = ComponentProps<typeof HostNotificationsPage>;

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function testQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Infinity },
      mutations: { retry: false },
    },
  });
}

function renderPage({
  summaryData = summary,
  events = [pendingEvent],
  deliveries = [deadDelivery],
  auditItems = [],
  manualOptions = manualOptionsFixture,
  hostSessions = [hostSessionCurrent, hostSessionDraft],
  initialManualSelection = { sessionId: "session-1", eventType: null },
  onProcess = vi.fn().mockResolvedValue(undefined),
  onRetry = vi.fn().mockResolvedValue(undefined),
  onRestore = vi.fn().mockResolvedValue(undefined),
  onSendTestMail = vi.fn().mockResolvedValue(undefined),
  onPreviewManual = vi.fn<HostNotificationsPageProps["onPreviewManual"]>().mockRejectedValue(new Error("Preview response not configured")),
  onConfirmManual = vi.fn().mockResolvedValue(undefined),
  onLoadManualOptions = vi.fn().mockResolvedValue(manualOptions),
  onLoadMoreManualMembers = vi.fn().mockResolvedValue(manualOptions),
  policy = { sessionReminderEnabled: false, updatedAt: null },
  onPolicyChange = vi.fn().mockResolvedValue(undefined),
}: {
  summaryData?: HostNotificationSummary;
  events?: HostNotificationEventItem[];
  deliveries?: HostNotificationDeliveryItem[];
  auditItems?: NotificationTestMailAuditItem[];
  manualOptions?: ManualNotificationOptionsResponse;
  hostSessions?: HostSessionListItem[];
  initialManualSelection?: {
    sessionId: string | null;
    eventType: ManualNotificationOptionsResponse["templates"][number]["eventType"] | null;
  };
  onProcess?: HostNotificationsPageProps["onProcess"];
  onRetry?: HostNotificationsPageProps["onRetry"];
  onRestore?: HostNotificationsPageProps["onRestore"];
  onSendTestMail?: HostNotificationsPageProps["onSendTestMail"];
  onPreviewManual?: HostNotificationsPageProps["onPreviewManual"];
  onConfirmManual?: (request: ManualNotificationConfirmRequest) => Promise<unknown>;
  onLoadManualOptions?: (sessionId?: string, search?: string) => Promise<ManualNotificationOptionsResponse>;
  onLoadMoreManualMembers?: () => Promise<ManualNotificationOptionsResponse>;
  policy?: HostNotificationPolicyResponse;
  onPolicyChange?: (enabled: boolean) => Promise<unknown>;
} = {}) {
  render(
    <HostNotificationsPage
      summary={summaryData}
      events={events}
      deliveries={deliveries}
      audit={auditItems}
      hostSessions={hostSessions}
      manualOptions={manualOptions}
      initialManualSelection={initialManualSelection}
      policy={policy}
      onPolicyChange={onPolicyChange}
      onProcess={onProcess}
      onRetry={onRetry}
      onRestore={onRestore}
      onSendTestMail={onSendTestMail}
      onPreviewManual={onPreviewManual}
      onConfirmManual={onConfirmManual}
      onLoadManualOptions={onLoadManualOptions}
      onLoadMoreManualMembers={onLoadMoreManualMembers}
    />,
  );

  return { onProcess, onRetry, onRestore, onSendTestMail, onPreviewManual, onConfirmManual };
}

function installRouterRequestShim() {
  const NativeRequest = globalThis.Request;

  vi.stubGlobal(
    "Request",
    class RouterTestRequest extends NativeRequest {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        super(input, init === undefined ? init : { ...init, signal: undefined });
      }
    },
  );
}

function seedNotificationsRoute(
  client: QueryClient,
  {
    includePolicy = true,
    policy = {
      sessionReminderEnabled: false,
      updatedAt: null,
    },
  }: {
    includePolicy?: boolean;
    policy?: HostNotificationPolicyResponse;
  } = {},
) {
  const context = { clubSlug: "reading-sai" };
  client.setQueryData(hostNotificationSummaryQuery(context).queryKey, summary);
  client.setQueryData(hostNotificationEventsQuery({ limit: 50 }, context).queryKey, {
    items: [pendingEvent],
    nextCursor: null,
  });
  client.setQueryData(hostNotificationDeliveriesQuery({ limit: 50 }, context).queryKey, {
    items: [deadDelivery],
    nextCursor: null,
  });
  client.setQueryData(hostNotificationAuditQuery({ limit: 50 }, context).queryKey, {
    items: audit,
    nextCursor: null,
  });
  client.setQueryData(hostNotificationSessionsQuery(context).queryKey, {
    items: [hostSessionCurrent, hostSessionDraft],
    nextCursor: null,
  });
  if (includePolicy) {
    client.setQueryData(hostNotificationPolicyQuery(context).queryKey, policy);
  }
  client.setQueryData(hostNotificationManualOptionsQuery(
    { sessionId: "session-1", page: { limit: 50 } },
    context,
  ).queryKey, manualOptionsFixture);
  client.setQueryData(hostNotificationManualDispatchesQuery(
    { page: { limit: 20 } },
    context,
  ).queryKey, {
    items: [manualDispatch],
    nextCursor: null,
  });
}

function renderNotificationsRoute(
  client = testQueryClient(),
  options?: {
    includePolicy?: boolean;
    policy?: HostNotificationPolicyResponse;
  },
) {
  installRouterRequestShim();
  seedNotificationsRoute(client, options);
  const router = createMemoryRouter([
    {
      path: "/clubs/:clubSlug/app/host/notifications",
      element: <HostNotificationsRoute />,
      loader: () => ({
        initialManualSelection: { sessionId: "session-1", eventType: null },
      }),
      hydrateFallbackElement: <div>알림 정보를 불러오는 중</div>,
    },
  ], {
    initialEntries: ["/clubs/reading-sai/app/host/notifications"],
  });

  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );

  return { client, router };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("hostNotificationsLoader", () => {
  it("loads manual options for the first open host session when the URL has no session id", async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = input.toString();
      if (url === "/api/bff/api/auth/me?clubSlug=reading-sai") {
        return Promise.resolve(jsonResponse({
          authenticated: true,
          userId: "user-host",
          membershipId: "membership-host",
          clubId: "club-1",
          email: "host@example.com",
          displayName: "호스트",
          accountName: "호",
          role: "HOST",
          membershipStatus: "ACTIVE",
          approvalState: "ACTIVE",
        }));
      }
      if (url === "/api/bff/api/host/notifications/summary?clubSlug=reading-sai") return Promise.resolve(jsonResponse(summary));
      if (url === "/api/bff/api/host/notifications/events?limit=50&clubSlug=reading-sai") return Promise.resolve(jsonResponse({ items: [], nextCursor: null }));
      if (url === "/api/bff/api/host/notifications/deliveries?limit=50&clubSlug=reading-sai") return Promise.resolve(jsonResponse({ items: [], nextCursor: null }));
      if (url === "/api/bff/api/host/notifications/test-mail/audit?limit=50&clubSlug=reading-sai") return Promise.resolve(jsonResponse({ items: [], nextCursor: null }));
      if (url === "/api/bff/api/host/sessions?limit=50&clubSlug=reading-sai") {
        return Promise.resolve(jsonResponse({ items: [hostSessionDraft, hostSessionOpen], nextCursor: null }));
      }
      if (url === "/api/bff/api/host/notifications/manual/options?sessionId=session-open&limit=50&clubSlug=reading-sai") {
        return Promise.resolve(jsonResponse({ ...manualOptionsFixture, session: { ...manualOptionsFixture.session, sessionId: "session-open" } }));
      }
      if (url === "/api/bff/api/host/notifications/manual/dispatches?limit=20&clubSlug=reading-sai") {
        return Promise.resolve(jsonResponse({ items: [], nextCursor: null }));
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    const client = testQueryClient();
    const loader = hostNotificationsLoaderFactory(client);
    await expect(loader(createLoaderArgs({
      pattern: "/clubs/:clubSlug/app/host/notifications",
      params: { clubSlug: "reading-sai" },
      request: new Request("https://readmates.test/clubs/reading-sai/app/host/notifications"),
    }))).resolves.toMatchObject({
      initialManualSelection: { sessionId: "session-open", eventType: null },
    });

    const context = { clubSlug: "reading-sai" };
    expect(client.getQueryData(hostNotificationSummaryQuery(context).queryKey)).toEqual(summary);
    expect(client.getQueryData(hostNotificationEventsQuery({ limit: 50 }, context).queryKey)).toEqual({
      items: [],
      nextCursor: null,
    });
    expect(client.getQueryData(hostNotificationManualOptionsQuery(
      { sessionId: "session-open", page: { limit: 50 } },
      context,
    ).queryKey)).toMatchObject({
      session: { sessionId: "session-open" },
    });
  });

  it("seeds the host session list into the shared host session cache", async () => {
    const sessionsPage = { items: [hostSessionDraft, hostSessionOpen], nextCursor: null };
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = input.toString();
      if (url === "/api/bff/api/auth/me?clubSlug=reading-sai") {
        return Promise.resolve(jsonResponse({
          authenticated: true,
          userId: "user-host",
          membershipId: "membership-host",
          clubId: "club-1",
          email: "host@example.com",
          displayName: "호스트",
          accountName: "호",
          role: "HOST",
          membershipStatus: "ACTIVE",
          approvalState: "ACTIVE",
        }));
      }
      if (url === "/api/bff/api/host/notifications/summary?clubSlug=reading-sai") return Promise.resolve(jsonResponse(summary));
      if (url === "/api/bff/api/host/notifications/events?limit=50&clubSlug=reading-sai") return Promise.resolve(jsonResponse({ items: [], nextCursor: null }));
      if (url === "/api/bff/api/host/notifications/deliveries?limit=50&clubSlug=reading-sai") return Promise.resolve(jsonResponse({ items: [], nextCursor: null }));
      if (url === "/api/bff/api/host/notifications/test-mail/audit?limit=50&clubSlug=reading-sai") return Promise.resolve(jsonResponse({ items: [], nextCursor: null }));
      if (url === "/api/bff/api/host/sessions?limit=50&clubSlug=reading-sai") {
        return Promise.resolve(jsonResponse(sessionsPage));
      }
      if (url === "/api/bff/api/host/notifications/manual/options?sessionId=session-open&limit=50&clubSlug=reading-sai") {
        return Promise.resolve(jsonResponse({ ...manualOptionsFixture, session: { ...manualOptionsFixture.session, sessionId: "session-open" } }));
      }
      if (url === "/api/bff/api/host/notifications/manual/dispatches?limit=20&clubSlug=reading-sai") {
        return Promise.resolve(jsonResponse({ items: [], nextCursor: null }));
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    const client = testQueryClient();
    const loader = hostNotificationsLoaderFactory(client);
    await loader(createLoaderArgs({
      pattern: "/clubs/:clubSlug/app/host/notifications",
      params: { clubSlug: "reading-sai" },
      request: new Request("https://readmates.test/clubs/reading-sai/app/host/notifications"),
    }));

    const { hostSessionListQuery } = await import("@/features/host/queries/host-session-queries");
    expect(client.getQueryData(hostSessionListQuery({ limit: 50 }, { clubSlug: "reading-sai" }).queryKey))
      .toEqual(sessionsPage);
  });

  it("falls back from an unknown URL session id before loading manual options", async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = input.toString();
      if (url === "/api/bff/api/auth/me?clubSlug=reading-sai") {
        return Promise.resolve(jsonResponse({
          authenticated: true,
          userId: "user-host",
          membershipId: "membership-host",
          clubId: "club-1",
          email: "host@example.com",
          displayName: "호스트",
          accountName: "호",
          role: "HOST",
          membershipStatus: "ACTIVE",
          approvalState: "ACTIVE",
        }));
      }
      if (url === "/api/bff/api/host/notifications/summary?clubSlug=reading-sai") return Promise.resolve(jsonResponse(summary));
      if (url === "/api/bff/api/host/notifications/events?limit=50&clubSlug=reading-sai") return Promise.resolve(jsonResponse({ items: [], nextCursor: null }));
      if (url === "/api/bff/api/host/notifications/deliveries?limit=50&clubSlug=reading-sai") return Promise.resolve(jsonResponse({ items: [], nextCursor: null }));
      if (url === "/api/bff/api/host/notifications/test-mail/audit?limit=50&clubSlug=reading-sai") return Promise.resolve(jsonResponse({ items: [], nextCursor: null }));
      if (url === "/api/bff/api/host/sessions?limit=50&clubSlug=reading-sai") {
        return Promise.resolve(jsonResponse({ items: [hostSessionOpen], nextCursor: null }));
      }
      if (url === "/api/bff/api/host/sessions/missing?clubSlug=reading-sai") return Promise.resolve(jsonResponse({}, 404));
      if (url === "/api/bff/api/host/notifications/manual/options?sessionId=session-open&limit=50&clubSlug=reading-sai") {
        return Promise.resolve(jsonResponse({ ...manualOptionsFixture, session: { ...manualOptionsFixture.session, sessionId: "session-open" } }));
      }
      if (url === "/api/bff/api/host/notifications/manual/dispatches?limit=20&clubSlug=reading-sai") {
        return Promise.resolve(jsonResponse({ items: [], nextCursor: null }));
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    const client = testQueryClient();
    const loader = hostNotificationsLoaderFactory(client);
    await loader(createLoaderArgs({
      pattern: "/clubs/:clubSlug/app/host/notifications",
      params: { clubSlug: "reading-sai" },
      request: new Request("https://readmates.test/clubs/reading-sai/app/host/notifications?sessionId=missing"),
    }));

    expect(fetchMock).not.toHaveBeenCalledWith(
      expect.stringContaining("sessionId=missing"),
      expect.anything(),
    );

    const load = (search: string) => loader(createLoaderArgs({
      pattern: "/clubs/:clubSlug/app/host/notifications",
      params: { clubSlug: "reading-sai" },
      request: new Request("https://readmates.test/clubs/reading-sai/app/host/notifications?" + search),
    }));
    expect((await load("sessionId=missing&eventType=SESSION_RECORD_UPDATED")).initialManualSelection)
      .toMatchObject({ recordSessionMissing: true });
    expect((await load("sessionId=session-open&eventType=SESSION_RECORD_UPDATED")).initialManualSelection)
      .not.toHaveProperty("recordSessionMissing");
  });
});

describe("record notice for a session outside the first page", () => {
  const notice = "/clubs/reading-sai/app/host/notifications?sessionId=session-old&eventType=SESSION_RECORD_UPDATED";
  const olderSession = {
    sessionId: "session-old",
    sessionNumber: 1,
    title: "1회차 모임",
    bookTitle: "첫 번째 책",
    bookAuthor: "Example Author",
    bookLink: null,
    bookImageUrl: null,
    locationLabel: "온라인",
    meetingUrl: null,
    meetingPasscode: null,
    date: "2022-01-19",
    startTime: "20:00",
    endTime: "22:00",
    questionDeadlineAt: "2022-01-18T23:59:00+09:00",
    visibility: "MEMBER_ONLY",
    publication: null,
    state: "PUBLISHED",
    attendees: [],
    feedbackDocument: { uploaded: true, fileName: null, uploadedAt: null },
  };

  function stubNoticeApi(detail: () => Response) {
    const requests: { path: string; search: URLSearchParams; body: unknown }[] = [];
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(input.toString(), "https://readmates.test");
      const path = url.pathname.replace("/api/bff/api/", "");
      requests.push({ path, search: url.searchParams, body: init?.body ? JSON.parse(String(init.body)) : null });
      const empty = { items: [], nextCursor: null };
      switch (path) {
        case "auth/me":
          return Promise.resolve(jsonResponse({
            authenticated: true, userId: "user-host", membershipId: "membership-host", clubId: "club-1",
            email: "host@example.com", displayName: "호스트", accountName: "호",
            role: "HOST", membershipStatus: "ACTIVE", approvalState: "ACTIVE",
          }));
        case "host/notifications/summary": return Promise.resolve(jsonResponse(summary));
        case "host/notifications/policy":
          return Promise.resolve(jsonResponse({ sessionReminderEnabled: false, updatedAt: null }));
        case "host/notifications/events":
        case "host/notifications/deliveries":
        case "host/notifications/test-mail/audit":
        case "host/notifications/manual/dispatches":
          return Promise.resolve(jsonResponse(empty));
        case "host/sessions":
          return Promise.resolve(jsonResponse({ items: [hostSessionOpen], nextCursor: "cursor-2" }));
        case "host/sessions/session-old": return Promise.resolve(detail());
        case "host/notifications/manual/options": {
          const older = url.searchParams.get("sessionId") === "session-old";
          return Promise.resolve(jsonResponse({
            ...manualOptionsFixture,
            session: older
              ? { ...manualOptionsFixture.session, sessionId: "session-old", sessionNumber: 1, bookTitle: "첫 번째 책", state: "PUBLISHED" }
              : { ...manualOptionsFixture.session, sessionId: "session-open" },
            templates: [{
              ...manualOptionsFixture.templates[0], eventType: "SESSION_RECORD_UPDATED", label: "세션 기록 수정",
            }],
          }));
        }
        case "host/notifications/manual/preview":
          return Promise.resolve(jsonResponse({
            previewId: "preview-old",
            expiresAt: "2099-01-01T00:00:00Z",
            template: { eventType: "SESSION_RECORD_UPDATED", label: "세션 기록 수정", subject: "세션 기록 수정", bodyPreview: "기록을 확인해 주세요." },
            audience: { baseGroup: "ALL_ACTIVE_MEMBERS", baseCount: 3, excludedCount: 0, includedCount: 0, finalTargetCount: 3 },
            channels: { requested: "BOTH", inAppEligibleCount: 3, emailEligibleCount: 3, emailSkippedByPreferenceCount: 0, emailMissingCount: 0 },
            duplicates: { requiresResendConfirmation: false, recentDispatches: [] },
            warnings: [],
          }));
        default: return Promise.reject(new Error(`Unexpected URL: ${url}`));
      }
    }));
    return requests;
  }

  const loadNotice = () => hostNotificationsLoaderFactory(testQueryClient())(createLoaderArgs({
    pattern: "/clubs/:clubSlug/app/host/notifications",
    params: { clubSlug: "reading-sai" },
    request: new Request("https://readmates.test" + notice),
  }));

  it("composes, previews and returns to closing for exactly the requested session", async () => {
    installRouterRequestShim();
    const requests = stubNoticeApi(() => jsonResponse(olderSession));
    const client = testQueryClient();
    const router = createMemoryRouter([{
      path: "/clubs/:clubSlug/app/host/notifications",
      element: <HostNotificationsRoute />,
      loader: hostNotificationsLoaderFactory(client),
      hydrateFallbackElement: <div>알림 정보를 불러오는 중</div>,
    }], { initialEntries: [notice] });
    render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    const letter = await screen.findByRole("region", { name: "선택한 공지 요약" });
    expect(letter).toHaveTextContent("첫 번째 책");
    expect(letter).toHaveTextContent("1회차");
    expect(screen.getByRole("link", { name: "← 1회차 마감과 공개" }))
      .toHaveAttribute("href", "/clubs/reading-sai/app/host/sessions/session-old/closing");
    expect(screen.getAllByRole("option", { name: /첫 번째 책/, hidden: true })).toHaveLength(1);

    const previewButton = within(letter).getByRole("button", { name: "발송 문안 확인" });
    await waitFor(() => expect(previewButton).toBeEnabled());
    await userEvent.setup().click(previewButton);
    expect(await screen.findByRole("dialog", { name: "발송 전 확인" })).toHaveTextContent("1회차 · 첫 번째 책");
    expect(requests.find(({ path }) => path.endsWith("manual/preview"))?.body)
      .toMatchObject({ sessionId: "session-old", eventType: "SESSION_RECORD_UPDATED" });

    const details = requests.filter(({ path }) => path === "host/sessions/session-old");
    expect(details).toHaveLength(1);
    expect(details[0].search.get("clubSlug")).toBe("reading-sai");
    expect(requests.filter(({ path }) => path === "host/sessions")).toHaveLength(1);
  });

  it.each([
    ["없는 회차나 다른 클럽의 회차", () => jsonResponse({}, 404)],
    ["권한이 없는 회차", () => jsonResponse({}, 403)],
    ["잘못된 회차 주소", () => jsonResponse({}, 400)],
    ["요청과 다른 회차 응답", () => jsonResponse({ ...olderSession, sessionId: "session-other" })],
  ])("stops composing for %s", async (_case, detail) => {
    const requests = stubNoticeApi(detail);
    const data = await loadNotice();
    expect(data.initialManualSelection.recordSessionMissing).toBe(true);
    expect(data.recordSession).toBeUndefined();
    expect(requests.some(({ search }) => search.get("sessionId") === "session-old")).toBe(false);
  });

  it("does not report a temporary failure as a missing session", async () => {
    stubNoticeApi(() => jsonResponse({}, 503));
    await expect(loadNotice()).rejects.toMatchObject({ status: 503 });
  });
});

describe("HostNotificationsRoute", () => {
  it("deduplicates overlapping manual member cursor pages by membership id", () => {
    const member = {
      membershipId: "member-overlap",
      displayName: "겹치는 멤버",
      maskedEmail: "o***@example.com",
      role: "MEMBER" as const,
      membershipStatus: "ACTIVE" as const,
      sessionParticipationStatus: "ACTIVE" as const,
      attendanceStatus: null,
      emailEligibility: "ELIGIBLE" as const,
      inAppEligibility: "ELIGIBLE" as const,
    };

    const combined = combineManualOptions([
      {
        ...manualOptionsFixture,
        members: { items: [member], nextCursor: "cursor-2" },
      },
      {
        ...manualOptionsFixture,
        members: {
          items: [member, { ...member, membershipId: "member-next", displayName: "다음 멤버" }],
          nextCursor: null,
        },
      },
    ]);

    expect(combined.members.items.map((item) => item.membershipId)).toEqual([
      "member-overlap",
      "member-next",
    ]);
  });

  it("renders host notifications route from query seeded data", async () => {
    renderNotificationsRoute();

    expect(await screen.findByRole("heading", { name: "모임 공지" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "새 알림 발송" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "최근 수동 발송" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "새 알림 발송" }));
    expect(screen.getByRole("radio", { name: "앱 + 이메일" })).toBeChecked();
    expect(screen.getByRole("switch", { name: "모임 전날 자동 리마인더" })).not.toBeChecked();
    expect(screen.queryByText(/OPEN|HOST_ONLY/)).not.toBeInTheDocument();
  });

  it.each([
    {
      direction: "OFF에서 ON",
      initialEnabled: false,
      targetEnabled: true,
    },
    {
      direction: "ON에서 OFF",
      initialEnabled: true,
      targetEnabled: false,
    },
  ])(
    "$direction 저장 실패를 서버 확정값으로 복원하고 같은 목표로 다시 시도한다",
    async ({ initialEnabled, targetEnabled }) => {
      const client = testQueryClient();
      let serverTruth: HostNotificationPolicyResponse = {
        sessionReminderEnabled: initialEnabled,
        updatedAt: null,
      };
      let putCount = 0;
      let policyGetCount = 0;
      const putBodies: string[] = [];
      const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = input.toString();

        if (
          url === "/api/bff/api/host/notifications/policy?clubSlug=reading-sai"
          && init?.method === "PUT"
        ) {
          putCount += 1;
          putBodies.push(String(init.body));
          if (putCount === 2) {
            serverTruth = {
              sessionReminderEnabled: targetEnabled,
              updatedAt: "2026-07-27T12:00:00+09:00",
            };
          }
          return Promise.resolve(
            putCount === 1
              ? jsonResponse({ message: "save failed" }, 500)
              : jsonResponse(serverTruth),
          );
        }

        if (
          url === "/api/bff/api/host/notifications/policy?clubSlug=reading-sai"
          && !init?.method
        ) {
          policyGetCount += 1;
          return Promise.resolve(jsonResponse(serverTruth));
        }

        return Promise.reject(new Error(`Unexpected request: ${url}`));
      });
      vi.stubGlobal("fetch", fetchMock);
      renderNotificationsRoute(client, { policy: serverTruth });

      const reminder = await screen.findByRole("switch", {
        name: "모임 전날 자동 리마인더",
      });
      expect(reminder).toHaveProperty("checked", initialEnabled);

      await userEvent.click(reminder);

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "리마인더 정책을 저장하지 못했습니다",
      );
      expect(reminder).toHaveProperty("checked", initialEnabled);
      expect(policyGetCount).toBe(1);

      await userEvent.click(
        await screen.findByRole("button", { name: "다시 시도" }),
      );

      await waitFor(() => {
        expect(reminder).toHaveProperty("checked", targetEnabled);
      });
      expect(putCount).toBe(2);
      expect(putBodies).toEqual([
        JSON.stringify({ sessionReminderEnabled: targetEnabled }),
        JSON.stringify({ sessionReminderEnabled: targetEnabled }),
      ]);
    },
  );

  it("keeps the successful PUT response when the follow-up policy GET fails", async () => {
    const client = testQueryClient();
    const otherClubPolicy = {
      sessionReminderEnabled: false,
      updatedAt: "2026-07-24T09:55:00+09:00",
    };
    client.setQueryData(
      hostNotificationPolicyQuery({ clubSlug: "other-club" }).queryKey,
      otherClubPolicy,
    );
    const updatedPolicy = {
      sessionReminderEnabled: true,
      updatedAt: "2026-07-24T10:00:00+09:00",
    };
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = input.toString();

      if (
        url === "/api/bff/api/host/notifications/policy?clubSlug=reading-sai"
        && init?.method === "PUT"
      ) {
        return Promise.resolve(jsonResponse(updatedPolicy));
      }

      if (
        url === "/api/bff/api/host/notifications/policy?clubSlug=reading-sai"
        && !init?.method
      ) {
        return Promise.resolve(jsonResponse({ message: "refetch failed" }, 500));
      }

      return Promise.reject(new Error(`Unexpected request: ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);
    renderNotificationsRoute(client);

    await userEvent.click(
      await screen.findByRole("switch", { name: "모임 전날 자동 리마인더" }),
    );

    await waitFor(() => {
      expect(screen.getByRole("switch", { name: "모임 전날 자동 리마인더" })).toBeChecked();
    });
    expect(client.getQueryData(
      hostNotificationPolicyQuery({ clubSlug: "reading-sai" }).queryKey,
    )).toEqual(updatedPolicy);
    expect(client.getQueryData(
      hostNotificationPolicyQuery({ clubSlug: "other-club" }).queryKey,
    )).toEqual(otherClubPolicy);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows an initial policy load error and retries into the club-scoped server truth", async () => {
    const client = testQueryClient();
    let policyGetCount = 0;
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = input.toString();

      if (
        url === "/api/bff/api/host/notifications/policy?clubSlug=reading-sai"
        && !init?.method
      ) {
        policyGetCount += 1;
        return Promise.resolve(
          policyGetCount === 1
            ? jsonResponse({ message: "load failed" }, 500)
            : jsonResponse({
                sessionReminderEnabled: true,
                updatedAt: "2026-07-24T10:05:00+09:00",
              }),
        );
      }

      return Promise.reject(new Error(`Unexpected request: ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);
    renderNotificationsRoute(client, { includePolicy: false });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "자동 리마인더 정책을 불러오지 못했습니다",
    );

    await userEvent.click(screen.getByRole("button", { name: "정책 다시 불러오기" }));

    await waitFor(() => {
      expect(screen.getByRole("switch", { name: "모임 전날 자동 리마인더" })).toBeChecked();
    });
    expect(policyGetCount).toBe(2);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("reconciles an ambiguous failed PUT to the club-scoped server truth", async () => {
    const client = testQueryClient();
    const serverTruth = {
      sessionReminderEnabled: true,
      updatedAt: "2026-07-24T10:10:00+09:00",
    };
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = input.toString();

      if (
        url === "/api/bff/api/host/notifications/policy?clubSlug=reading-sai"
        && init?.method === "PUT"
      ) {
        return Promise.resolve(jsonResponse({ message: "ambiguous failure" }, 500));
      }

      if (
        url === "/api/bff/api/host/notifications/policy?clubSlug=reading-sai"
        && !init?.method
      ) {
        return Promise.resolve(jsonResponse(serverTruth));
      }

      return Promise.reject(new Error(`Unexpected request: ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);
    renderNotificationsRoute(client);

    await userEvent.click(
      await screen.findByRole("switch", { name: "모임 전날 자동 리마인더" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "리마인더 정책을 저장하지 못했습니다",
    );
    await waitFor(() => {
      expect(screen.getByRole("switch", { name: "모임 전날 자동 리마인더" })).toBeChecked();
    });
    expect(client.getQueryData(
      hostNotificationPolicyQuery({ clubSlug: "reading-sai" }).queryKey,
    )).toEqual(serverTruth);
  });

  it("disables manual preview button while manual options refetch is in flight after a session change", async () => {
    const client = testQueryClient();
    seedNotificationsRoute(client);

    let resolveManualOptionsForDraft: ((value: ManualNotificationOptionsResponse) => void) | null = null;
    const pendingManualOptionsForDraft = new Promise<ManualNotificationOptionsResponse>((resolve) => {
      resolveManualOptionsForDraft = resolve;
    });

    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL) => {
      const url = input.toString();
      if (url === "/api/bff/api/host/notifications/summary?clubSlug=reading-sai") {
        return Promise.resolve(jsonResponse(summary));
      }
      if (url === "/api/bff/api/host/notifications/events?limit=50&clubSlug=reading-sai") {
        return Promise.resolve(jsonResponse({ items: [pendingEvent], nextCursor: null }));
      }
      if (url === "/api/bff/api/host/notifications/deliveries?limit=50&clubSlug=reading-sai") {
        return Promise.resolve(jsonResponse({ items: [deadDelivery], nextCursor: null }));
      }
      if (url === "/api/bff/api/host/notifications/manual/options?sessionId=session-draft&limit=50&clubSlug=reading-sai") {
        return pendingManualOptionsForDraft.then((body) => jsonResponse(body));
      }
      if (url === "/api/bff/api/host/notifications/manual/dispatches?limit=20&clubSlug=reading-sai") {
        return Promise.resolve(jsonResponse({ items: [manualDispatch], nextCursor: null }));
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    }));

    renderNotificationsRoute(client);
    await screen.findByRole("heading", { name: "새 알림 발송" });

    fireEvent.click(screen.getByRole("button", { name: "새 알림 발송" }));
    const previewButton = screen.getByRole("button", { name: "미리보기 열기" });
    expect(previewButton).not.toBeDisabled();

    const sessionSelect = screen.getByLabelText("모임 선택");
    await userEvent.selectOptions(sessionSelect, "session-draft");

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "확인 중" })).toBeDisabled();
    });

    resolveManualOptionsForDraft!({
      ...manualOptionsFixture,
      session: {
        sessionId: "session-draft",
        sessionNumber: hostSessionDraft.sessionNumber,
        bookTitle: hostSessionDraft.bookTitle,
        date: hostSessionDraft.date,
        state: hostSessionDraft.state,
        visibility: hostSessionDraft.visibility,
        feedbackDocumentUploaded: false,
      },
    });

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "미리보기 열기" })).not.toBeDisabled();
    });
  });

  it("refreshes manual dispatch ledger after confirm mutation invalidates query state", async () => {
    const client = testQueryClient();
    seedNotificationsRoute(client);
    client.setQueryData(hostNotificationManualDispatchesQuery(
      { page: { limit: 20 } },
      { clubSlug: "reading-sai" },
    ).queryKey, {
      items: [],
      nextCursor: null,
    });
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = input.toString();
      if (url === "/api/bff/api/host/notifications/manual?clubSlug=reading-sai" && init?.method === "POST") {
        return Promise.resolve(jsonResponse({
          manualDispatchId: "dispatch-2",
          eventId: "event-manual-2",
          status: "PUBLISHED",
          createdAt: "2026-05-18T00:00:00Z",
          selection: {
            sessionId: "session-1",
            eventType: "SESSION_REMINDER_DUE",
            audience: "ALL_ACTIVE_MEMBERS",
            requestedChannels: "BOTH",
            targetCount: 3,
          },
        }));
      }
      if (url === "/api/bff/api/host/notifications/summary?clubSlug=reading-sai") {
        return Promise.resolve(jsonResponse(summary));
      }
      if (url === "/api/bff/api/host/notifications/events?limit=50&clubSlug=reading-sai") {
        return Promise.resolve(jsonResponse({ items: [pendingEvent], nextCursor: null }));
      }
      if (url === "/api/bff/api/host/notifications/deliveries?limit=50&clubSlug=reading-sai") {
        return Promise.resolve(jsonResponse({ items: [deadDelivery], nextCursor: null }));
      }
      if (url === "/api/bff/api/host/notifications/manual/options?sessionId=session-1&limit=50&clubSlug=reading-sai") {
        return Promise.resolve(jsonResponse(manualOptionsFixture));
      }
      if (url === "/api/bff/api/host/notifications/manual/dispatches?limit=20&clubSlug=reading-sai") {
        return Promise.resolve(jsonResponse({ items: [manualDispatch], nextCursor: null }));
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    }));

    renderNotificationsRoute(client);
    expect(await screen.findByRole("heading", { name: "새 알림 발송" })).toBeInTheDocument();

    await client.invalidateQueries({
      queryKey: hostNotificationManualDispatchesQuery(
        { page: { limit: 20 } },
        { clubSlug: "reading-sai" },
      ).queryKey,
    });

    const recentDispatches = screen.getByRole("region", { name: "최근 수동 발송" });
    await waitFor(() => {
      expect(within(recentDispatches).getByText(/Example Book/)).toBeInTheDocument();
    });
  });
});

describe("HostNotificationsPage", () => {
  it("preserves the selected enabled template when session options change", async () => {
    const user = userEvent.setup();
    const sessionOneOptions = {
      ...manualOptionsFixture,
      templates: manualOptionsFixture.templates.map((template, index) => ({
        ...template,
        contentRevision: `${index + 1}`.repeat(64),
        enabled: true,
        disabledReason: null,
      })),
    } satisfies ManualNotificationOptionsResponse;
    const sessionTwoOptions = {
      ...sessionOneOptions,
      session: {
        ...sessionOneOptions.session!,
        sessionId: "session-draft",
      },
      templates: sessionOneOptions.templates.map((template, index) => ({
        ...template,
        contentRevision: `${index + 3}`.repeat(64),
      })),
    } satisfies ManualNotificationOptionsResponse;
    const workbenchProps = {
      hostSessions: [hostSessionCurrent, hostSessionDraft],
      initialSessionId: "session-1",
      initialEventType: null,
      preview: null,
      busy: false,
      error: null,
      onPreview: vi.fn().mockResolvedValue(undefined),
      onConfirm: vi.fn().mockResolvedValue(undefined),
      onPreviewDismiss: vi.fn(),
      onSessionChange: vi.fn().mockResolvedValue(sessionTwoOptions),
      onLoadManualOptions: vi.fn().mockResolvedValue(sessionTwoOptions),
      onLoadMoreManualMembers: vi.fn().mockResolvedValue(sessionTwoOptions),
    };
    const view = render(
      <ManualNotificationWorkbench {...workbenchProps} options={sessionOneOptions} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "새 알림 발송" }));
    await user.click(screen.getByRole("radio", { name: "피드백 문서 등록" }));
    expect(screen.getByRole("radio", { name: "피드백 문서 등록" })).toBeChecked();

    await user.selectOptions(screen.getByLabelText("모임 선택"), "session-draft");
    view.rerender(
      <ManualNotificationWorkbench {...workbenchProps} options={sessionTwoOptions} />,
    );

    expect(screen.getByRole("radio", { name: "피드백 문서 등록" })).toBeChecked();
  });

  it("falls back to the first enabled template when the selected template becomes invalid", async () => {
    const user = userEvent.setup();
    const sessionOneOptions = {
      ...manualOptionsFixture,
      templates: manualOptionsFixture.templates.map((template, index) => ({
        ...template,
        contentRevision: `${index + 1}`.repeat(64),
        enabled: true,
        disabledReason: null,
      })),
    } satisfies ManualNotificationOptionsResponse;
    const sessionTwoOptions = {
      ...sessionOneOptions,
      session: {
        ...sessionOneOptions.session!,
        sessionId: "session-draft",
      },
      templates: sessionOneOptions.templates.map((template, index) => ({
        ...template,
        contentRevision: `${index + 3}`.repeat(64),
        enabled: template.eventType !== "FEEDBACK_DOCUMENT_PUBLISHED",
        disabledReason: template.eventType === "FEEDBACK_DOCUMENT_PUBLISHED"
          ? "이 모임에서는 사용할 수 없습니다."
          : null,
      })),
    } satisfies ManualNotificationOptionsResponse;
    const workbenchProps = {
      hostSessions: [hostSessionCurrent, hostSessionDraft],
      initialSessionId: "session-1",
      initialEventType: null,
      preview: null,
      busy: false,
      error: null,
      onPreview: vi.fn().mockResolvedValue(undefined),
      onConfirm: vi.fn().mockResolvedValue(undefined),
      onPreviewDismiss: vi.fn(),
      onSessionChange: vi.fn().mockResolvedValue(sessionTwoOptions),
      onLoadManualOptions: vi.fn().mockResolvedValue(sessionTwoOptions),
      onLoadMoreManualMembers: vi.fn().mockResolvedValue(sessionTwoOptions),
    };
    const view = render(
      <ManualNotificationWorkbench {...workbenchProps} options={sessionOneOptions} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "새 알림 발송" }));
    await user.click(screen.getByRole("radio", { name: "피드백 문서 등록" }));
    await user.selectOptions(screen.getByLabelText("모임 선택"), "session-draft");
    view.rerender(
      <ManualNotificationWorkbench {...workbenchProps} options={sessionTwoOptions} />,
    );

    expect(screen.getByRole("radio", { name: "모임 전날 리마인더" })).toBeChecked();
  });

  it("offers each allowed reminder audience once and previews session participants", async () => {
    const user = userEvent.setup();
    const onPreviewManual = vi.fn().mockResolvedValue(undefined);

    renderPage({ onPreviewManual });

    fireEvent.click(screen.getByRole("button", { name: "새 알림 발송" }));
    expect(screen.getAllByRole("radio", { name: /전체 활성 멤버/ })).toHaveLength(1);
    expect(screen.queryByRole("radio", { name: /추천 대상/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "모임 참가자" }));
    await user.click(screen.getByRole("button", { name: "미리보기 열기" }));

    expect(onPreviewManual).toHaveBeenCalledWith(expect.objectContaining({
      audience: "SESSION_PARTICIPANTS",
    }));
  });

  it("renders the sending workbench before the operations rail and history", () => {
    renderPage();

    const rail = screen.getByRole("region", { name: "알림 운영 상태" });
    const workbench = screen.getByRole("region", { name: "새 알림 발송" });
    const recent = screen.getByRole("region", { name: "최근 수동 발송" });
    const full = screen.getByRole("region", { name: "전체 수동 발송" });
    const detailToggle = screen.getByRole("button", { name: /운영 상세/ });

    expect(
      workbench.compareDocumentPosition(rail) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      workbench.compareDocumentPosition(recent) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      recent.compareDocumentPosition(detailToggle) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(recent.getAttribute("aria-labelledby")).not.toBe(
      full.getAttribute("aria-labelledby"),
    );
    expect(
      screen.queryByRole("heading", { name: "자동 리마인더 정책" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "알림 발송 요약" }),
    ).not.toBeInTheDocument();
  });

  it("renders recent manual dispatches and source metadata", () => {
    renderPage({
      manualOptions: {
        ...manualOptionsFixture,
        recentDispatches: [manualDispatch],
      } as ManualNotificationOptionsResponse,
      events: [
        {
          ...pendingEvent,
          id: "event-manual",
          eventType: "SESSION_REMINDER_DUE",
          source: "MANUAL",
          manualDispatch: {
            manualDispatchId: "dispatch-1",
            requestedChannels: "BOTH",
            audience: "ALL_ACTIVE_MEMBERS",
            resend: true,
            requestedBy: "h***@example.com",
            targetCount: 17,
            expectedInAppCount: 17,
            expectedEmailCount: 14,
          },
        } as HostNotificationEventItem,
      ],
    });

    expect(screen.getByRole("heading", { name: "최근 수동 발송" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "새 알림 발송" }));
    expect(screen.getByRole("radio", { name: "앱 + 이메일" })).toBeChecked();
    expect(screen.getAllByText("수동").length).toBeGreaterThan(0);
  });

  it("renders a session selector instead of a raw session id field", () => {
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "새 알림 발송" }));
    expect(screen.getByLabelText("모임 선택")).toHaveValue("session-1");
    expect(screen.queryByLabelText("모임 ID")).not.toBeInTheDocument();
    expect(screen.getByRole("option", {
      name: "8회차 · Example Book · 2026-05-20",
    })).toBeInTheDocument();
    expect(screen.getByText(/진행 중.*게스트 공개.*피드백 문서 준비됨/)).toBeInTheDocument();
    expect(screen.queryByText(/OPEN|HOST_ONLY/)).not.toBeInTheDocument();
  });

  it("disables manual preview when there are no host sessions", () => {
    renderPage({
      hostSessions: [],
      manualOptions: { ...manualOptionsFixture, session: null },
      initialManualSelection: { sessionId: null, eventType: null },
    });

    expect(screen.getByText("선택 가능한 모임이 없습니다.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "미리보기 열기" })).toBeDisabled();
  });

  it("asks the route to reload manual options when the host changes the selected session", async () => {
    const user = userEvent.setup();
    const onLoadManualOptions = vi.fn().mockResolvedValue(manualOptionsFixture);

    renderPage({ onLoadManualOptions });

    await user.selectOptions(screen.getByLabelText("모임 선택"), "session-draft");

    expect(onLoadManualOptions).toHaveBeenCalledWith("session-draft", undefined);
  });

  it("shows an inline error when changing sessions cannot reload manual options", async () => {
    const user = userEvent.setup();
    const onLoadManualOptions = vi.fn().mockRejectedValue(new Error("network failed"));

    renderPage({ onLoadManualOptions });

    await user.selectOptions(screen.getByLabelText("모임 선택"), "session-draft");

    expect(await screen.findByRole("alert")).toHaveTextContent("모임 정보를 불러오지 못했습니다.");
  });

  it("searches manual notification members and loads more", async () => {
    const user = userEvent.setup();
    const selectableOptions = {
      ...manualOptionsFixture,
      templates: manualOptionsFixture.templates.map((template) =>
        template.eventType === "SESSION_REMINDER_DUE"
          ? {
              ...template,
              allowedAudiences: [
                ...template.allowedAudiences,
                "SELECTED_MEMBERS" as const,
              ],
            }
          : template),
    } satisfies ManualNotificationOptionsResponse;
    const searchedOptions = {
      ...selectableOptions,
      members: {
        items: [],
        nextCursor: "cursor-2",
      },
    } as ManualNotificationOptionsResponse;
    const nextOptions = {
      ...selectableOptions,
      members: {
        items: [
          {
            membershipId: "member-2",
            displayName: "추가 멤버 이름",
            maskedEmail: "m***@example.com",
            role: "MEMBER",
            membershipStatus: "ACTIVE",
            sessionParticipationStatus: "ACTIVE",
            attendanceStatus: null,
            emailEligibility: "ELIGIBLE",
            inAppEligibility: "ELIGIBLE",
          },
        ],
        nextCursor: null,
      },
    } as ManualNotificationOptionsResponse;
    const onLoadManualOptions = vi.fn().mockResolvedValue(searchedOptions);
    const onLoadMoreManualMembers = vi.fn().mockResolvedValue(nextOptions);

    renderPage({
      manualOptions: {
        ...selectableOptions,
        members: { items: [], nextCursor: "cursor-1" },
      },
      onLoadManualOptions,
      onLoadMoreManualMembers,
    });

    fireEvent.click(screen.getByRole("button", { name: "새 알림 발송" }));
    await user.click(screen.getByRole("radio", { name: "직접 선택" }));
    await user.type(screen.getByRole("searchbox", { name: "멤버 검색" }), "김");
    await user.click(screen.getByRole("button", { name: "검색" }));
    expect(onLoadManualOptions).toHaveBeenCalledWith("session-1", "김");

    await user.click(screen.getByRole("button", { name: "멤버 더 보기" }));
    expect(onLoadMoreManualMembers).toHaveBeenCalledTimes(1);
  });

  it("previews and confirms a manual notification with resend confirmation", async () => {
    const user = userEvent.setup();
    const onPreviewManual = vi.fn<(request: ManualNotificationPreviewRequest) => Promise<ManualNotificationPreviewResponse>>().mockResolvedValue({
      previewId: "preview-1",
      expiresAt: "2026-05-13T09:10:00Z",
      template: {
        eventType: "SESSION_REMINDER_DUE",
        label: "모임 전날 리마인더",
        subject: "모임 전날 리마인더",
        bodyPreview: "모임 전 준비를 확인해 주세요.",
      },
      audience: {
        baseGroup: "ALL_ACTIVE_MEMBERS",
        baseCount: 3,
        excludedCount: 0,
        includedCount: 0,
        finalTargetCount: 3,
      },
      channels: {
        requested: "BOTH",
        inAppEligibleCount: 3,
        emailEligibleCount: 2,
        emailSkippedByPreferenceCount: 1,
        emailMissingCount: 0,
      },
      duplicates: {
        requiresResendConfirmation: true,
        recentDispatches: [
          {
            manualDispatchId: "dispatch-1",
            eventType: "SESSION_REMINDER_DUE",
            requestedChannels: "BOTH",
            createdAt: "2026-05-12T09:00:00Z",
            requestedBy: "h***@example.com",
            targetCount: 3,
          },
        ],
      },
      warnings: [{ code: "EMAIL_PREFERENCE_SKIPS", message: "이메일 알림 설정 때문에 1명에게는 이메일이 가지 않습니다." }],
    });
    const onConfirmManual = vi.fn<(request: ManualNotificationConfirmRequest) => Promise<void>>().mockResolvedValue(undefined);

    renderPage({ onPreviewManual, onConfirmManual, manualOptions: manualOptionsFixture });

    fireEvent.click(screen.getByRole("button", { name: "새 알림 발송" }));
    await user.click(screen.getByRole("radio", { name: "모임 전날 리마인더" }));
    await user.click(screen.getByRole("button", { name: "미리보기 열기" }));

    expect(await screen.findByText("앱 알림 가능")).toBeInTheDocument();
    expect(screen.getByText("이메일 가능")).toBeInTheDocument();
    expect(screen.getAllByText("3명").length).toBeGreaterThan(0);
    expect(screen.getByText("2명")).toBeInTheDocument();
    const previewPanel = screen.getByRole("heading", { name: "발송 전 확인" }).closest("section");
    expect(previewPanel).not.toBeNull();
    expect(within(previewPanel as HTMLElement).getAllByText("모임 전날 리마인더")).toHaveLength(2);
    expect(within(previewPanel as HTMLElement).getByText("모임 전 준비를 확인해 주세요.")).toBeInTheDocument();
    expect(screen.getByText("같은 공지를 이미 요청했어요. 전달 내역을 먼저 확인하세요.")).toBeInTheDocument();

    const confirm = screen.getByRole("button", { name: "3명에게 알림 발송" });
    expect(confirm).toBeDisabled();
    await user.click(screen.getByRole("checkbox", { name: "재발송을 확인했습니다" }));
    await user.click(confirm);

    expect(onConfirmManual).toHaveBeenCalledWith(expect.objectContaining({ previewId: "preview-1", resendConfirmed: true }));
  });

  it("renders event and delivery operation ledgers", async () => {
    const user = userEvent.setup();

    renderPage();

    await user.click(screen.getByRole("tab", { name: "이벤트" }));
    expect(screen.getByText("Kafka 발행 대기")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "배송" }));

    expect(screen.getByText("EMAIL")).toBeInTheDocument();
  });

  it("renders notification ledger and restores a dead item after confirmation", async () => {
    const user = userEvent.setup();
    const onRestore = vi.fn().mockResolvedValue(undefined);

    renderPage({ onRestore });

    expect(screen.getByText("모임 공지")).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "배송" }));
    expect(screen.getByText("m***@example.com")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "복구" }));
    await user.click(screen.getByRole("button", { name: "복구 확인" }));

    expect(onRestore).toHaveBeenCalledWith("notification-1");
  });

  it("retries pending and failed notifications only", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn().mockResolvedValue(undefined);
    const pendingItem: HostNotificationDeliveryItem = { ...deadDelivery, id: "notification-2", status: "PENDING" };
    const sentItem: HostNotificationDeliveryItem = { ...deadDelivery, id: "notification-3", status: "SENT" };

    renderPage({ deliveries: [pendingItem, sentItem], onRetry });
    await user.click(screen.getByRole("tab", { name: "배송" }));

    await user.click(screen.getByRole("button", { name: "재시도" }));

    expect(onRetry).toHaveBeenCalledWith("notification-2");
    const sentRow = screen.getByText("SENT").closest("article");
    expect(sentRow).not.toBeNull();
    expect(within(sentRow as HTMLElement).queryByRole("button", { name: "재시도" })).not.toBeInTheDocument();
  });

  it("processes pending and failed notifications", async () => {
    const user = userEvent.setup();
    const onProcess = vi.fn().mockResolvedValue(undefined);

    renderPage({ onProcess });

    await user.click(screen.getByRole("button", { name: "3건 처리" }));

    expect(onProcess).toHaveBeenCalledTimes(1);
  });

  it("does not render a disabled process action in a healthy state", () => {
    renderPage({
      summaryData: { pending: 0, failed: 0, dead: 0, sentLast24h: 0, latestFailures: [] },
      events: [],
      deliveries: [],
    });

    expect(
      screen.queryByRole("button", {
        name: /처리할 알림 없음|건 처리|대기·실패 처리/,
      }),
    ).not.toBeInTheDocument();
  });

  it("keeps stale-summary processing available for a pending email delivery", async () => {
    const user = userEvent.setup();
    const onProcess = vi.fn().mockResolvedValue(undefined);
    const pendingEmail: HostNotificationDeliveryItem = {
      ...deadDelivery,
      id: "notification-email",
      channel: "EMAIL",
      status: "PENDING",
    };

    renderPage({
      summaryData: { ...summary, pending: 0, failed: 0 },
      events: [],
      deliveries: [pendingEmail],
      onProcess,
    });

    await user.click(screen.getByRole("button", { name: "대기·실패 처리" }));

    expect(onProcess).toHaveBeenCalledTimes(1);
  });

  it("does not offer stale-summary processing for a pending in-app delivery", () => {
    const onProcess = vi.fn().mockResolvedValue(undefined);
    const pendingInApp: HostNotificationDeliveryItem = {
      ...deadDelivery,
      id: "notification-in-app",
      channel: "IN_APP",
      status: "PENDING",
    };

    renderPage({
      summaryData: { ...summary, pending: 0, failed: 0 },
      events: [],
      deliveries: [pendingInApp],
      onProcess,
    });

    expect(
      screen.queryByRole("button", { name: "대기·실패 처리" }),
    ).not.toBeInTheDocument();
    expect(onProcess).not.toHaveBeenCalled();
  });

  it("keeps processing available for a visible pending row when summary counts are stale", async () => {
    const user = userEvent.setup();
    const onProcess = vi.fn().mockResolvedValue(undefined);

    renderPage({
      summaryData: { ...summary, pending: 0, failed: 0 },
      events: [pendingEvent],
      deliveries: [],
      onProcess,
    });

    await user.click(screen.getByRole("button", { name: "대기·실패 처리" }));

    expect(onProcess).toHaveBeenCalledTimes(1);
  });

  it("keeps notification operations disabled while route data is refreshing", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn().mockResolvedValue(undefined);
    const pendingItem: HostNotificationDeliveryItem = { ...deadDelivery, id: "notification-2", status: "FAILED" };

    render(
      <HostNotificationsPage
        summary={summary}
        events={[pendingEvent]}
        deliveries={[pendingItem]}
        audit={[]}
        manualOptions={manualOptionsFixture}
        initialManualSelection={{ sessionId: "session-1", eventType: null }}
        isRefreshing
        onProcess={vi.fn()}
        onRetry={onRetry}
        onRestore={vi.fn()}
        onSendTestMail={vi.fn()}
        onPreviewManual={vi.fn().mockResolvedValue(undefined)}
        onConfirmManual={vi.fn().mockResolvedValue(undefined)}
      />,
    );

    expect(screen.getByRole("button", { name: "새로고침 중" })).toBeDisabled();
    await user.click(screen.getByRole("tab", { name: "배송" }));
    const retryButton = screen.getByRole("button", { name: "재시도" });
    expect(retryButton).toBeDisabled();

    await user.click(retryButton);

    expect(onRetry).not.toHaveBeenCalled();
  });

  it("disables processing while another page operation is pending", async () => {
    const user = userEvent.setup();
    const onProcess = vi.fn().mockResolvedValue(undefined);
    const onRetry = vi.fn(() => new Promise<unknown>(() => undefined));
    const failedEmail: HostNotificationDeliveryItem = {
      ...deadDelivery,
      id: "notification-failed",
      status: "FAILED",
    };

    renderPage({
      deliveries: [failedEmail],
      onProcess,
      onRetry,
    });
    await user.click(screen.getByRole("tab", { name: "배송" }));
    await user.click(screen.getByRole("button", { name: "재시도" }));

    const processButton = screen.getByRole("button", { name: "3건 처리" });
    expect(processButton).toBeDisabled();
    await user.click(processButton);
    expect(onProcess).not.toHaveBeenCalled();
  });

  it("shows restore failures inside the active confirmation dialog", async () => {
    const user = userEvent.setup();
    const onRestore = vi.fn().mockRejectedValue(new Error("restore failed"));

    renderPage({ onRestore });

    await user.click(screen.getByRole("tab", { name: "배송" }));
    await user.click(screen.getByRole("button", { name: "복구" }));
    await user.click(screen.getByRole("button", { name: "복구 확인" }));

    const dialog = screen.getByRole("dialog", { name: "중단된 알림을 복구할까요?" });
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "복구하지 못했습니다. 목록을 새로고침한 뒤 다시 시도해 주세요.",
    );
  });

  it("sends a test mail request and renders masked audit rows", async () => {
    const user = userEvent.setup();
    const onSendTestMail = vi.fn().mockResolvedValue(undefined);

    renderPage({ auditItems: audit, onSendTestMail });

    await user.type(screen.getByLabelText("테스트 메일 주소"), "test@example.com");
    await user.click(screen.getByRole("button", { name: "테스트 발송" }));

    expect(onSendTestMail).toHaveBeenCalledWith({ recipientEmail: "test@example.com" });
    expect(screen.getByText("t***@example.com")).toBeInTheDocument();
  });

  it("keeps manual preview visible while parent query props refresh", async () => {
    const user = userEvent.setup();
    const preview: ManualNotificationPreviewResponse = {
      previewId: "preview-keep",
      expiresAt: "2026-05-13T09:10:00Z",
      template: {
        eventType: "SESSION_REMINDER_DUE",
        label: "모임 전날 리마인더",
        subject: "모임 전날 리마인더",
        bodyPreview: "모임 전 준비를 확인해 주세요.",
      },
      audience: {
        baseGroup: "ALL_ACTIVE_MEMBERS",
        baseCount: 3,
        excludedCount: 0,
        includedCount: 0,
        finalTargetCount: 3,
      },
      channels: {
        requested: "BOTH",
        inAppEligibleCount: 3,
        emailEligibleCount: 2,
        emailSkippedByPreferenceCount: 1,
        emailMissingCount: 0,
      },
      duplicates: {
        requiresResendConfirmation: false,
        recentDispatches: [],
      },
      warnings: [],
    };
    const onPreviewManual = vi.fn<(request: ManualNotificationPreviewRequest) => Promise<ManualNotificationPreviewResponse>>()
      .mockResolvedValue(preview);
    const { rerender } = render(
      <HostNotificationsPage
        summary={summary}
        events={[pendingEvent]}
        deliveries={[deadDelivery]}
        audit={[]}
        hostSessions={[hostSessionCurrent, hostSessionDraft]}
        manualOptions={manualOptionsFixture}
        manualDispatches={[]}
        initialManualSelection={{ sessionId: "session-1", eventType: null }}
        onProcess={vi.fn()}
        onRetry={vi.fn()}
        onRestore={vi.fn()}
        onSendTestMail={vi.fn()}
        onPreviewManual={onPreviewManual}
        onConfirmManual={vi.fn()}
        onLoadManualOptions={vi.fn().mockResolvedValue(manualOptionsFixture)}
        onLoadMoreManualMembers={vi.fn().mockResolvedValue(manualOptionsFixture)}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "새 알림 발송" }));
    await user.click(screen.getByRole("button", { name: "미리보기 열기" }));
    expect(await screen.findByRole("heading", { name: "발송 전 확인" })).toBeInTheDocument();

    rerender(
      <HostNotificationsPage
        summary={{ ...summary, sentLast24h: summary.sentLast24h + 1 }}
        events={[{ ...pendingEvent, attemptCount: 2 }]}
        deliveries={[deadDelivery]}
        audit={[]}
        hostSessions={[hostSessionCurrent, hostSessionDraft]}
        manualOptions={{ ...manualOptionsFixture }}
        manualDispatches={[manualDispatch]}
        initialManualSelection={{ sessionId: "session-1", eventType: null }}
        onProcess={vi.fn()}
        onRetry={vi.fn()}
        onRestore={vi.fn()}
        onSendTestMail={vi.fn()}
        onPreviewManual={onPreviewManual}
        onConfirmManual={vi.fn()}
        onLoadManualOptions={vi.fn().mockResolvedValue(manualOptionsFixture)}
        onLoadMoreManualMembers={vi.fn().mockResolvedValue(manualOptionsFixture)}
      />,
    );

    expect(screen.getByRole("heading", { name: "발송 전 확인" })).toBeInTheDocument();
    expect(screen.getByText("모임 전 준비를 확인해 주세요.")).toBeInTheDocument();
  });

  it("blocks confirm until resend confirmation is selected when preview reports duplicates", async () => {
    const user = userEvent.setup();
    const duplicatePreview: ManualNotificationPreviewResponse = {
      previewId: "preview-duplicate",
      expiresAt: "2026-05-13T09:10:00Z",
      template: {
        eventType: "SESSION_REMINDER_DUE",
        label: "모임 전날 리마인더",
        subject: "모임 전날 리마인더",
        bodyPreview: "모임 전 준비를 확인해 주세요.",
      },
      audience: {
        baseGroup: "ALL_ACTIVE_MEMBERS",
        baseCount: 3,
        excludedCount: 0,
        includedCount: 0,
        finalTargetCount: 3,
      },
      channels: {
        requested: "BOTH",
        inAppEligibleCount: 3,
        emailEligibleCount: 3,
        emailSkippedByPreferenceCount: 0,
        emailMissingCount: 0,
      },
      duplicates: {
        requiresResendConfirmation: true,
        recentDispatches: [manualDispatch],
      },
      warnings: [],
    };
    const onPreviewManual = vi.fn().mockResolvedValue(duplicatePreview);
    const onConfirmManual = vi.fn().mockResolvedValue(undefined);

    renderPage({ onPreviewManual, onConfirmManual });

    fireEvent.click(screen.getByRole("button", { name: "새 알림 발송" }));
    await user.click(screen.getByRole("button", { name: "미리보기 열기" }));
    await screen.findByRole("heading", { name: "발송 전 확인" });

    const confirmButton = screen.getByRole("button", { name: "3명에게 알림 발송" });
    expect(confirmButton).toBeDisabled();
    await user.click(confirmButton);
    expect(onConfirmManual).not.toHaveBeenCalled();

    await user.click(screen.getByRole("checkbox", { name: "재발송을 확인했습니다" }));
    expect(confirmButton).toBeEnabled();
  });
});
