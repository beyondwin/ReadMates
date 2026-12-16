import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { GuestArchiveContent } from "./guest-archive";

const guestArchivePage = {
  items: [
    {
      sessionId: "session-1",
      sessionNumber: 1,
      title: "첫 기록",
      bookTitle: "파도",
      bookAuthor: "작가",
      bookImageUrl: null,
      date: "2026-08-02",
      attendance: 4,
      total: 5,
      state: "CLOSED",
    },
  ],
  nextCursor: "next-page",
};

describe("GuestArchiveContent", () => {
  it("restores the latest list query after returning from a guest detail", () => {
    const client = new QueryClient();
    const page = (
      <MemoryRouter initialEntries={["/clubs/alpha/app/archive?view=sessions"]}>
        <QueryClientProvider client={client}>
          <GuestArchiveContent data={guestArchivePage} routePathname="/clubs/alpha/app/archive"
            routeSearch="?view=sessions" feedbackLockedAction={null} onLoadMoreSessions={vi.fn()} />
        </QueryClientProvider>
      </MemoryRouter>
    );
    const first = render(page);
    fireEvent.click(first.getByRole("button", { name: "검색" }));
    fireEvent.change(first.getByRole("searchbox"), { target: { value: "파도" } });
    first.unmount();
    expect(render(page).getByRole("searchbox")).toHaveValue("파도");
  });

  it.each([
    ["shelf", "/clubs/alpha/app/archive"],
    ["sessions", "/clubs/alpha/app/archive?view=sessions"],
    ["private link", "/clubs/alpha/app/archive?view=questions"],
  ])("recovers the %s archive after a rejected load-more request", async (_variant, selector) => {
    const onLoadMoreSessions = vi
      .fn()
      .mockRejectedValueOnce(new Error("temporary guest archive failure"))
      .mockResolvedValueOnce(undefined);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { container } = render(
      <MemoryRouter initialEntries={[selector]}>
        <QueryClientProvider client={client}>
          <GuestArchiveContent
            data={guestArchivePage}
            routePathname="/clubs/alpha/app/archive"
            routeSearch=""
            feedbackLockedAction={<a href="/login">멤버로 시작</a>}
            onLoadMoreSessions={onLoadMoreSessions}
          />
        </QueryClientProvider>
      </MemoryRouter>,
    );
    const scope = within(container);
    expect(container.querySelector(_variant === "shelf" ? ".nr-shelf" : ".nr-index")).toBeInTheDocument();

    expect(scope.queryByText("내 질문")).toBeNull();
    expect(scope.queryByText("내 서평")).toBeNull();
    expect(scope.queryByText("피드백 문서")).toBeNull();
    fireEvent.click(scope.getByRole("button", { name: "더 보기" }));

    expect(await scope.findByText("기록을 더 불러오지 못했습니다. 다시 시도해 주세요.")).toBeVisible();
    fireEvent.click(scope.getByRole("button", { name: "다시 시도" }));
    expect(await scope.findByRole("button", { name: "더 보기" })).toBeVisible();
    expect(scope.queryByText("기록을 더 불러오지 못했습니다. 다시 시도해 주세요.")).not.toBeInTheDocument();
    expect(onLoadMoreSessions).toHaveBeenCalledTimes(2);
  });
});