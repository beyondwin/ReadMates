import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeEach, expect, it, vi } from "vitest";
import {
  MEMBER_READ_SURFACE_CAPABILITIES,
  VIEWER_READ_SURFACE_CAPABILITIES,
} from "@/shared/model/read-surface-capabilities";
import { ArchiveListRoute } from "./archive-list-route";

const api = vi.hoisted(() => ({ read: vi.fn(), response: vi.fn() }));
vi.mock("@/shared/api/client", () => ({
  readmatesFetch: api.read,
  readmatesFetchResponse: api.response,
  RECOVER_READ_SESSION_EXPIRY: {},
}));

function openArchive(view = "", viewer = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  const base = "/clubs/sample/app/archive";
  const router = createMemoryRouter(
    [
      {
        path: "/clubs/:clubSlug/app/archive",
        element: (
          <ArchiveListRoute
            viewerId="reader"
            capabilities={viewer ? VIEWER_READ_SURFACE_CAPABILITIES : MEMBER_READ_SURFACE_CAPABILITIES}
          />
        ),
      },
    ],
    { initialEntries: [base + view] },
  );
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, user: userEvent.setup(), client };
}

function item(n: number) {
  return {
    sessionId: "session-" + n,
    sessionNumber: n,
    bookTitle: "책 " + n,
    bookAuthor: "작가",
    title: "오늘의 책",
    date: "2026-01-02",
    text: "기록 " + n,
    priority: 1,
    attendance: 8,
    total: 10,
    state: "CLOSED",
    published: false,
    uploadedAt: "2026-01-03T00:00:00Z",
  };
}
function page(path: string) {
  const next = path.includes("cursor=");
  return { items: [item(next ? 2 : 1)], nextCursor: next ? null : "more" };
}

beforeEach(() => {
  api.read.mockReset().mockImplementation(async (path: string) => page(path));
  api.response.mockReset().mockImplementation(async (path: string) => Response.json(page(path)));
});

it("keeps scoped search and list pagination when moving between shelf and archive", async () => {
  const { user, router } = openArchive();
  await user.click(await screen.findByRole("button", { name: "더 보기" }));
  await user.click(await screen.findByRole("button", { name: "책 2" }));
  expect(screen.getByRole("link", { name: "기록 읽기" })).toHaveAttribute(
    "href",
    "/clubs/sample/app/sessions/session-2",
  );
  await user.click(screen.getByRole("button", { name: "검색" }));
  await user.type(screen.getByRole("searchbox"), "책 2");
  await user.click(screen.getByRole("button", { name: "목록" }));
  expect(screen.getByRole("searchbox")).toHaveValue("책 2");
  expect(router.state.location.search).toBe("?view=sessions");
  await user.clear(screen.getByRole("searchbox"));
  await user.type(screen.getByRole("searchbox"), "작가");
  await user.click(screen.getByRole("button", { name: "책장" }));
  expect(screen.getByRole("searchbox")).toHaveValue("작가");
  expect(screen.getByRole("button", { name: "책 2" })).toHaveAttribute("aria-pressed", "true");
});

it("keeps viewer feedback locked without a protected request", async () => {
  openArchive("?view=report", true);
  expect(await screen.findByText(/정식 멤버에게 열립니다/)).toBeVisible();
  expect(api.response).not.toHaveBeenCalled();
});

it("retries a temporary response and removes earlier titles after permission is revoked", async () => {
  api.response.mockResolvedValueOnce(new Response(null, { status: 503 }));
  const { user } = openArchive("?view=report");
  await user.click(await screen.findByRole("button", { name: "다시 확인" }));
  expect(await screen.findByRole("heading", { name: "책 1" })).toBeVisible();
  api.response.mockResolvedValueOnce(new Response(null, { status: 403 }));
  await user.click(screen.getByRole("button", { name: "더 보기" }));
  expect(await screen.findByText(/열람할 권한이 없어요/)).toBeVisible();
  expect(screen.queryByText("책 1")).toBeNull();
  await user.click(screen.getByRole("button", { name: "책등으로 보기" }));
  expect(screen.queryByRole("link", { name: "AI 피드백" })).toBeNull();
});

it("appends each collection with its own cursor without mixing feedback and my writing", async () => {
  const { user, router } = openArchive("?view=sessions");
  await screen.findByRole("button", { name: "내 질문" });
  for (const [label, view] of [
    ["내 질문", "questions"],
    ["내 서평", "reviews"],
    ["피드백 문서", "report"],
    ["모임", "sessions"],
  ]) {
    await user.click(screen.getByRole("button", { name: label }));
    expect(router.state.location.search).toBe("?view=" + view);
    await user.click(screen.getByRole("button", { name: "더 보기" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "더 보기" })).toBeNull());
    expect(screen.getAllByRole("link", { name: /책 2/ })).toHaveLength(1);
  }
  expect(api.read.mock.calls.filter(([url]) => url.includes("cursor=more"))).toHaveLength(3);
  expect(api.response.mock.calls.filter(([url]) => url.includes("cursor=more"))).toHaveLength(1);
});
