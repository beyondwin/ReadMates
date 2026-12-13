import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import PublicHome from "@/features/public/ui/public-home";

afterEach(cleanup);
const club = { name: "읽는사이", description: "질문을 나누는 모임", cadence: "온라인 · 격주 수요일", basePath: "" };

describe("PublicHome", () => {
  it("shows only the supplied clubs, in order, with scoped introductions", () => {
    const longName = "Second".repeat(30);
    render(<PublicHome clubs={[club, { ...club, name: longName, basePath: "/clubs/other" }]} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/같은 책,\s*다른 질문\./);
    expect(screen.getAllByRole("heading", { level: 3 }).map((node) => node.textContent)).toEqual([club.name, longName]);
    expect(screen.getByRole("link", { name: /읽는사이/ })).toHaveAttribute("href", "/about");
    expect(screen.getByRole("link", { name: /Second/ })).toHaveAttribute("href", "/clubs/other/about");
    expect(screen.queryByRole("link", { name: "둘러보기" })).toBeNull();
  });

  it("preserves entry points without inventing a join link", () => {
    render(<PublicHome clubs={[{ ...club, basePath: "/clubs/other" }]} />);
    expect(screen.getByRole("link", { name: "둘러보기" })).toHaveAttribute("href", "/clubs/other/app");
    expect(screen.getByRole("link", { name: "멤버로 시작" })).toHaveAttribute(
      "href",
      "/login?returnTo=%2Fclubs%2Fother%2Fapp",
    );
    expect(screen.getByRole("link", { name: "최근 공개 기록 보기" })).toHaveAttribute("href", "/clubs/other/records");
    expect(screen.getByRole("button", { name: "받은 초대장 열기" })).toBeEnabled();
    expect(document.querySelector('a[href*="/invite/"]')).toBeNull();
  });

  it("distinguishes no results, pending and failure and hides stale data", () => {
    const retry = vi.fn();
    const { rerender } = render(<PublicHome clubs={[]} />);
    expect(screen.getByText("지금 소개할 클럽이 없어요.")).toBeVisible();
    rerender(<PublicHome clubs={[]} loading />);
    expect(screen.getByRole("status")).toHaveTextContent("클럽을 불러오는 중");
    rerender(<PublicHome clubs={[club]} onRetry={retry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("클럽을 불러오지 못했어요.");
    expect(screen.queryByText(club.name)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(retry).toHaveBeenCalledOnce();
  });
});
