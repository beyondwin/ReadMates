import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GuestHomeRoute } from "@/features/guest-browse/route/guest-scoped-app-route";
import { GuestHomeContent } from "./guest-home";

const LinkComponent = ({
  to,
  children,
  ...props
}: {
  to: string;
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) => <a {...props} href={to}>{children}</a>;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("guest member-home composition", () => {
  it("keeps browsing links in the current club even when the current meeting is empty", () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={client}>
        <GuestHomeRoute
          initialData={{
            current: { currentSession: null },
            upcoming: { items: [], nextCursor: null },
            recentRecords: [],
            capabilities: { canWrite: false },
          }}
          clubSlug="alpha"
          appBasePath="/clubs/alpha/app"
          returnTo="/clubs/alpha/app"
          LinkComponent={LinkComponent}
          GuestHomeContent={GuestHomeContent}
        />
      </QueryClientProvider>,
    );

    expect(screen.getByRole("link", { name: "클럽 노트" })).toHaveAttribute("href", "/clubs/alpha/app/notes");
    expect(screen.getByRole("link", { name: "모임 기록 보기" })).toHaveAttribute("href", "/clubs/alpha/app/archive");
  });

  it("retries only the scoped archive preview and restores both links in meeting order", async () => {
    const user = userEvent.setup();
    const record = {
      bookAuthor: "작가", date: "2026-12-05", title: "모임", bookImageUrl: null,
      attendance: 4, total: 5, state: "PUBLISHED",
    };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      items: [
        { ...record, sessionId: "two", sessionNumber: 2, bookTitle: "새 책" },
        { ...record, sessionId: "one", sessionNumber: 1, bookTitle: "지난 책" },
      ],
      nextCursor: null,
    }), { headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    render(
      <QueryClientProvider client={new QueryClient()}>
        <GuestHomeRoute
          initialData={{
            current: { currentSession: null },
            upcoming: { items: [], nextCursor: null },
            recentRecords: [],
            widgetErrors: { recentRecords: { status: 503 } },
            capabilities: { canWrite: false },
          }}
          clubSlug="alpha"
          appBasePath="/clubs/alpha/app"
          returnTo="/clubs/alpha/app"
          LinkComponent={LinkComponent}
          GuestHomeContent={GuestHomeContent}
        />
      </QueryClientProvider>,
    );
    expect(screen.queryByText("아직 둘러볼 수 있는 모임 기록이 없어요.")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "다시 시도" }));
    const links = await screen.findAllByRole("link", { name: /게스트 열람 허용/ });
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/clubs/alpha/app/sessions/two", "/clubs/alpha/app/sessions/one",
    ]);
    expect(fetchMock.mock.calls.map(([path]) => path)).toEqual(["/api/bff/api/public/clubs/alpha/browse/archive?limit=2"]);
    expect(screen.queryByRole("button", { name: "다시 시도" })).not.toBeInTheDocument();
  });

  it("keeps successful widgets, leaves a failed retry recoverable, then updates only the retried widget", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response("unavailable", { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        items: [{
          sessionId: "u1",
          sessionNumber: 2,
          title: "다음",
          bookTitle: "복구된 예정 책",
          bookAuthor: "작가",
          bookLink: null,
          bookImageUrl: null,
          date: "2026-08-09",
          startTime: "19:00",
          endTime: "21:00",
          questionDeadlineAt: "2026-08-08",
          state: "OPEN",
        }],
        nextCursor: null,
      }), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={client}>
        <GuestHomeRoute
          initialData={{
            current: { currentSession: null },
            upcoming: { items: [], nextCursor: null },
            recentRecords: [{ sessionId: "s1", bookTitle: "책" }],
            widgetErrors: { upcoming: { status: 429, retryAfterSeconds: 17 } },
            capabilities: { canWrite: false },
          }}
          clubSlug="alpha"
          appBasePath="/clubs/alpha/app"
          returnTo="/clubs/alpha/app"
          LinkComponent={LinkComponent}
          GuestHomeContent={GuestHomeContent}
        />
      </QueryClientProvider>,
    );

    expect(screen.getAllByRole("link", { name: /책.*게스트 열람 허용/ })).toHaveLength(1);
    expect(screen.getAllByText("17초 뒤에 다시 시도해 주세요.")).toHaveLength(1);
    await user.click(screen.getAllByRole("button", { name: "다시 시도" })[0]);
    expect(await screen.findByText("다시 불러오지 못했습니다. 재시도해 주세요.")).toBeVisible();
    expect(screen.getAllByRole("link", { name: /책.*게스트 열람 허용/ })).toHaveLength(1);
    await user.click(screen.getAllByRole("button", { name: "다시 시도" })[0]);
    expect(await screen.findAllByText("복구된 예정 책")).toHaveLength(1);
    expect(screen.getAllByRole("link", { name: /책.*게스트 열람 허용/ })).toHaveLength(1);
    expect(screen.queryByText("17초 뒤에 다시 시도해 주세요.")).not.toBeInTheDocument();
  });
});
