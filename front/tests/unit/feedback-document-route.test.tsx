import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, useLocation } from "react-router";
import { RouterProvider } from "react-router/dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import FeedbackDocumentRoutePage from "@/src/pages/feedback-document";
import FeedbackDocumentPrintRoutePage from "@/src/pages/feedback-print";
import { feedbackDocumentLoaderFactory } from "@/features/feedback/route/feedback-document-data";
import { FeedbackRouteError } from "@/features/feedback/route/feedback-route-state";
import { hostFeedbackDocumentPreviewLoaderFactory } from "@/src/app/host-routes/feedback-document-preview-data";
import { HostFeedbackDocumentPreviewRouteElement } from "@/src/app/host-routes/feedback-document-preview-route-element";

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

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const activeAuth = {
  authenticated: true,
  userId: "member-user",
  membershipId: "member-membership",
  clubId: "club-id",
  email: "member@example.com",
  displayName: "이멤버5",
  accountName: "멤버",
  role: "MEMBER",
  membershipStatus: "ACTIVE",
  approvalState: "ACTIVE",
};

const hostAuth = {
  ...activeAuth,
  userId: "host-user",
  membershipId: "host-membership",
  email: "host@example.com",
  displayName: "호스트",
  accountName: "호스트",
  role: "HOST",
};

function setupBffStatus(status: number) {
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL) => {
      const url = input.toString();

      if (url === "/api/bff/api/auth/me") {
        return Promise.resolve(
          new Response(JSON.stringify(activeAuth), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        );
      }

      return Promise.resolve(new Response("", { status }));
    }),
  );
}

function setupBffJson(body: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL) => {
      const url = input.toString();

      return Promise.resolve(
        new Response(JSON.stringify(url === "/api/bff/api/auth/me" ? activeAuth : body), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
    }),
  );
}

function setupBffAuth(body: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL) => {
      const url = input.toString();

      if (url === "/api/bff/api/auth/me") {
        return Promise.resolve(
          new Response(JSON.stringify(body), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        );
      }

      return Promise.resolve(new Response(JSON.stringify({ message: "unexpected request" }), { status: 404 }));
    }),
  );
}

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });
}

function renderFeedbackRoute(
  path: string | { pathname: string; state?: unknown },
  printMode = false,
) {
  installRouterRequestShim();
  const queryClient = createTestQueryClient();
  const router = createMemoryRouter(
    [
      {
        path: "/app/feedback/:sessionId",
        element: printMode ? <FeedbackDocumentPrintRoutePage /> : <FeedbackDocumentRoutePage />,
        loader: feedbackDocumentLoaderFactory(queryClient),
        errorElement: <FeedbackRouteError />,
        hydrateFallbackElement: <div>피드백 문서를 불러오는 중</div>,
      },
      {
        path: "/app/feedback/:sessionId/print",
        element: <FeedbackDocumentPrintRoutePage />,
        loader: feedbackDocumentLoaderFactory(queryClient),
        errorElement: <FeedbackRouteError />,
        hydrateFallbackElement: <div>피드백 문서를 불러오는 중</div>,
      },
      { path: "/login", element: <main><h1>다시 만나 반가워요.</h1></main> },
    ],
    { initialEntries: [path] },
  );

  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

function renderHostFeedbackPreviewRoute(path: string) {
  installRouterRequestShim();
  const queryClient = createTestQueryClient();
  const router = createMemoryRouter(
    [
      {
        path: "/clubs/:clubSlug/app/host/sessions/:sessionId/feedback-document",
        element: <HostFeedbackDocumentPreviewRouteElement />,
        loader: hostFeedbackDocumentPreviewLoaderFactory(queryClient),
        errorElement: <FeedbackRouteError />,
        hydrateFallbackElement: <div>호스트 피드백 문서를 불러오는 중</div>,
      },
      { path: "/clubs/:clubSlug/app", element: <main><h1>멤버 앱</h1></main> },
      { path: "/login", element: <main><h1>다시 만나 반가워요.</h1></main> },
    ],
    { initialEntries: [path] },
  );

  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

function LocationStateEcho() {
  const location = useLocation();
  const state = location.state as { readmatesReturnTo?: string; readmatesReturnLabel?: string } | null;

  return (
    <main>
      <div data-testid="return-to">{state?.readmatesReturnTo ?? ""}</div>
      <div data-testid="return-label">{state?.readmatesReturnLabel ?? ""}</div>
    </main>
  );
}

function renderFeedbackReturnFlow(path: string | { pathname: string; state?: unknown }) {
  installRouterRequestShim();
  const queryClient = createTestQueryClient();
  const router = createMemoryRouter(
    [
      {
        path: "/app/feedback/:sessionId",
        element: <FeedbackDocumentRoutePage />,
        loader: feedbackDocumentLoaderFactory(queryClient),
        errorElement: <FeedbackRouteError />,
        hydrateFallbackElement: <div>피드백 문서를 불러오는 중</div>,
      },
      { path: "/app/sessions/:sessionId", element: <LocationStateEcho /> },
    ],
    { initialEntries: [path] },
  );

  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

describe("Feedback document routes", () => {
  it("redirects anonymous users before fetching feedback document data", async () => {
    setupBffAuth({
      authenticated: false,
      userId: null,
      membershipId: null,
      clubId: null,
      email: null,
      displayName: null,
      accountName: null,
      role: null,
      membershipStatus: null,
      approvalState: "ANONYMOUS",
    });

    renderFeedbackRoute("/app/feedback/session-1");

    expect(await screen.findByRole("heading", { name: "다시 만나 반가워요." })).toBeInTheDocument();
    expect(globalThis.fetch).not.toHaveBeenCalledWith(
      "/api/bff/api/sessions/session-1/feedback-document",
      expect.anything(),
    );
  });

  it("renders access denied for inactive users before fetching feedback document data", async () => {
    setupBffAuth({
      authenticated: true,
      userId: "inactive-user",
      membershipId: "inactive-membership",
      clubId: "club-id",
      email: "inactive@example.com",
      displayName: "비활성 멤버",
      accountName: "비활성",
      role: "MEMBER",
      membershipStatus: "INACTIVE",
      approvalState: "INACTIVE",
    });

    renderFeedbackRoute("/app/feedback/session-1");

    expect(
      await screen.findByRole("heading", { name: "피드백 문서는 정식 멤버에게만 열립니다." }),
    ).toBeInTheDocument();
    expect(globalThis.fetch).not.toHaveBeenCalledWith(
      "/api/bff/api/sessions/session-1/feedback-document",
      expect.anything(),
    );
  });

  it("renders access denied when the BFF rejects feedback document access", async () => {
    setupBffStatus(403);

    renderFeedbackRoute("/app/feedback/00000000-0000-0000-0000-000000000301");

    expect(
      await screen.findByRole("heading", { name: "피드백 문서는 정식 멤버에게만 열립니다." }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("둘러보기 멤버나 제한된 멤버는 모임 기록을 읽을 수 있지만, 회차 피드백 문서는 볼 수 없습니다."),
    ).toBeInTheDocument();
  });

  it("renders a quiet unavailable state when the feedback document is missing", async () => {
    setupBffStatus(404);

    renderFeedbackRoute("/app/feedback/missing-session");

    expect(await screen.findByRole("heading", { name: "아직 열람 가능한 피드백 문서가 없습니다." })).toBeInTheDocument();
    expect(screen.getByText("호스트가 피드백 문서를 등록하면 이 화면에서 확인할 수 있습니다.")).toBeInTheDocument();
  });

  it("renders the shared error state for unexpected BFF errors", async () => {
    setupBffStatus(500);

    renderFeedbackRoute("/app/feedback/service-error");

    expect(await screen.findByRole("heading", { name: "요청을 마치지 못했습니다." })).toBeInTheDocument();
  });

  it("renders print-route access errors without calling print", async () => {
    const printMock = vi.fn();
    setupBffStatus(403);
    vi.stubGlobal("print", printMock);

    renderFeedbackRoute("/app/feedback/00000000-0000-0000-0000-000000000301/print");

    expect(
      await screen.findByRole("heading", { name: "피드백 문서는 정식 멤버에게만 열립니다." }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("둘러보기 멤버나 제한된 멤버는 모임 기록을 읽을 수 있지만, 회차 피드백 문서는 볼 수 없습니다."),
    ).toBeInTheDocument();
    expect(printMock).not.toHaveBeenCalled();
  });

  it("does not open the browser print dialog while document downloads are disabled", async () => {
    const printMock = vi.fn();
    setupBffJson({
      sessionId: "session-1",
      sessionNumber: 1,
      title: "독서모임 1차 피드백",
      subtitle: "팩트풀니스 · 2025.11.26",
      bookTitle: "팩트풀니스",
      date: "2025-11-26",
      fileName: "251126 1차.md",
      uploadedAt: "2026-04-20T09:00:00Z",
      metadata: [],
      observerNotes: [],
      participants: [],
    });
    vi.stubGlobal("print", printMock);

    renderFeedbackRoute("/app/feedback/session-1/print");
    expect(await screen.findByText("전체 문서 미리보기")).toBeVisible();

    expect(await screen.findByRole("heading", { name: "AI 피드백 독서모임 1차 피드백" })).toBeInTheDocument();
    expect(printMock).not.toHaveBeenCalled();
  });

  it("omits the my page return copy on the feedback document route", async () => {
    setupBffJson({
      sessionId: "session-1",
      sessionNumber: 1,
      title: "독서모임 1차 피드백",
      subtitle: "팩트풀니스 · 2025.11.26",
      bookTitle: "팩트풀니스",
      date: "2025-11-26",
      fileName: "251126 1차.md",
      uploadedAt: "2026-04-20T09:00:00Z",
      metadata: [],
      observerNotes: [],
      participants: [],
    });

    renderFeedbackRoute({
      pathname: "/app/feedback/session-1",
      state: {
        readmatesReturnTo: "/app/me",
        readmatesReturnLabel: "내 공간으로 돌아가기",
      },
    });

    expect(await screen.findByRole("heading", { name: "AI 피드백 독서모임 1차 피드백" })).toBeInTheDocument();
    expect(screen.queryByText("내 공간으로 돌아가기")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "PDF로 저장" })).not.toBeInTheDocument();
  });

  it("returns to session detail with the session detail archive return state intact", async () => {
    const user = userEvent.setup();
    setupBffJson({
      sessionId: "session-1",
      sessionNumber: 1,
      title: "독서모임 1차 피드백",
      subtitle: "팩트풀니스 · 2025.11.26",
      bookTitle: "팩트풀니스",
      date: "2025-11-26",
      fileName: "251126 1차.md",
      uploadedAt: "2026-04-20T09:00:00Z",
      metadata: [],
      observerNotes: [],
      participants: [],
    });

    renderFeedbackReturnFlow({
      pathname: "/app/feedback/session-1",
      state: {
        readmatesReturnTo: "/app/sessions/session-1#feedback",
        readmatesReturnLabel: "모임으로 돌아가기",
        readmatesReturnState: {
          readmatesReturnTo: "/app/archive?view=reviews",
          readmatesReturnLabel: "모임 기록으로",
        },
      },
    });

    expect(await screen.findByRole("heading", { name: "AI 피드백 독서모임 1차 피드백" })).toBeInTheDocument();
    const returnLink = screen.getByRole("link", { name: "모임으로 돌아가기" });
    expect(returnLink).toHaveAttribute("href", "/app/sessions/session-1#feedback");
    expect(returnLink).toHaveTextContent("← 모임");

    await user.click(returnLink);

    expect(screen.getByTestId("return-to")).toHaveTextContent("/app/archive?view=reviews");
    expect(screen.getByTestId("return-label")).toHaveTextContent("모임 기록으로");
  });
});

describe("Host feedback document preview route", () => {
  it("renders an OPEN session document from the club-scoped host preview API", async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = input.toString();

      if (url === "/api/bff/api/auth/me?clubSlug=reading-sai") {
        return Promise.resolve(new Response(JSON.stringify(hostAuth), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }));
      }

      if (url === "/api/bff/api/host/sessions/open-session/feedback-document/preview?clubSlug=reading-sai") {
        return Promise.resolve(new Response(JSON.stringify({
          sessionId: "open-session",
          sessionNumber: 8,
          title: "열린 모임 피드백 미리보기",
          subtitle: "테스트 책 · 2026.07.24",
          bookTitle: "테스트 책",
          date: "2026-07-24",
          fileName: "session-8-feedback.md",
          uploadedAt: "2026-07-24T09:00:00Z",
          metadata: [],
          observerNotes: [],
          participants: [],
        }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }));
      }

      return Promise.reject(new Error(`Unexpected request: ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    renderHostFeedbackPreviewRoute(
      "/clubs/reading-sai/app/host/sessions/open-session/feedback-document",
    );

    expect(await screen.findByRole("heading", { name: "AI 피드백 검토 열린 모임 피드백 미리보기" })).toBeInTheDocument();
    const summary = screen.getByText("피드백 원문과 대화 근거");
    expect(summary.closest("details")).toHaveAttribute("open");
    expect(screen.getByRole("heading", { name: "테스트 책" })).toBeVisible();
    expect(screen.getByText("8회")).toBeVisible();
    expect(screen.getByText(/호스트$/)).toBeVisible();
    const closing = screen.getByRole("link", { name: "마감 검토로" });
    expect(closing).toHaveAttribute("href", "/clubs/reading-sai/app/host/sessions/open-session/closing");
    summary.click();
    expect(summary.closest("details")).not.toHaveAttribute("open");
    expect(closing).toBeVisible();
    expect(screen.getByText("2026.07.24")).toBeVisible();
    expect(
      screen.getByText("운영 확인본 · 이 미리보기 경로는 멤버에게 공개되지 않습니다."),
    ).toBeInTheDocument();
    expect(screen.queryByText("정식 멤버용 피드백")).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/bff/api/host/sessions/open-session/feedback-document/preview?clubSlug=reading-sai",
      expect.anything(),
    );
    expect(fetchMock).not.toHaveBeenCalledWith(
      expect.stringContaining("/api/sessions/open-session/feedback-document"),
      expect.anything(),
    );
  });

  it("renders the missing-document state from the host preview API", async () => {
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL) => {
      const url = input.toString();

      if (url === "/api/bff/api/auth/me?clubSlug=reading-sai") {
        return Promise.resolve(new Response(JSON.stringify(hostAuth), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }));
      }

      return Promise.resolve(new Response("", { status: 404 }));
    }));

    renderHostFeedbackPreviewRoute(
      "/clubs/reading-sai/app/host/sessions/missing-session/feedback-document",
    );

    expect(await screen.findByRole("heading", { name: "아직 미리볼 피드백 문서가 없습니다." })).toBeInTheDocument();
    expect(screen.getByText("호스트 미리보기")).toBeInTheDocument();
    expect(
      screen.getByText("미발행 문서는 멤버 화면에 노출되지 않으며, 호스트가 먼저 검토할 수 있습니다."),
    ).toBeInTheDocument();
  });

  it("uses host access copy when the host preview API denies document access", async () => {
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL) => {
      const url = input.toString();

      if (url === "/api/bff/api/auth/me?clubSlug=reading-sai") {
        return Promise.resolve(new Response(JSON.stringify(hostAuth), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }));
      }

      return Promise.resolve(new Response("", { status: 403 }));
    }));

    renderHostFeedbackPreviewRoute(
      "/clubs/reading-sai/app/host/sessions/denied-session/feedback-document",
    );

    expect(
      await screen.findByRole("heading", { name: "이 피드백 문서를 미리볼 권한이 없습니다." }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("호스트 전용 미리보기는 현재 클럽의 호스트만 열 수 있습니다."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/정식 멤버/)).not.toBeInTheDocument();
  });

  it("requires host authorization before requesting preview data", async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = input.toString();

      if (url === "/api/bff/api/auth/me?clubSlug=reading-sai") {
        return Promise.resolve(new Response(JSON.stringify(activeAuth), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }));
      }

      return Promise.reject(new Error(`Unexpected request: ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    renderHostFeedbackPreviewRoute(
      "/clubs/reading-sai/app/host/sessions/open-session/feedback-document",
    );

    expect(await screen.findByRole("heading", { name: "멤버 앱" })).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith(
      expect.stringContaining("/feedback-document/preview"),
      expect.anything(),
    );
  });
});
