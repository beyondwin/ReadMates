import { authMeContractFixture } from "./api-contract-fixtures";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import { render, screen } from "@testing-library/react";
import { Link, MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { recommendedClubEntryUrl } from "@/features/club-selection/model/club-entry";
import { ClubSelectionPage } from "@/features/club-selection/ui/club-selection-page";

const singleClubAuth = {
  authenticated: true,
  joinedClubs: [
    {
      clubId: "club-1",
      clubSlug: "reading-sai",
      clubName: "읽는사이",
      membershipId: "membership-1",
      role: "HOST",
      status: "ACTIVE",
      primaryHost: "reading-sai.example.test",
    },
  ],
};

const multiClubAuth: AuthMeResponse = {
  ...authMeContractFixture,
  joinedClubs: [
    {
      clubId: "club-1",
      clubSlug: "reading-sai",
      clubName: "읽는사이",
      membershipId: "membership-1",
      role: "HOST",
      status: "ACTIVE",
      primaryHost: "reading-sai.example.test",
    },
    {
      clubId: "club-2",
      clubSlug: "sample-book-club",
      clubName: "샘플 북클럽",
      membershipId: "membership-2",
      role: "MEMBER",
      status: "VIEWER",
      primaryHost: null,
    },
  ],
};

describe("club selection entry", () => {
  it("redirects to the only joined club", () => {
    expect(recommendedClubEntryUrl(singleClubAuth)).toBe("/clubs/reading-sai/app");
  });

  it("honors the server-recommended app entry URL before local fallback", () => {
    expect(
      recommendedClubEntryUrl({
        authenticated: true,
        recommendedAppEntryUrl: "/clubs/server-choice/app",
      }),
    ).toBe("/clubs/server-choice/app");
  });

  it("ignores unsafe server-recommended app entry URLs", () => {
    expect(
      recommendedClubEntryUrl({
        authenticated: true,
        recommendedAppEntryUrl: "https://example.test/clubs/server-choice/app",
        joinedClubs: [{ clubSlug: "local-choice", status: "ACTIVE" }],
      }),
    ).toBe("/clubs/local-choice/app");
  });

  it("redirects anonymous users to login", () => {
    expect(recommendedClubEntryUrl({ authenticated: false })).toBe("/login");
  });

  it("keeps the club list reachable after the only membership is suspended", () => {
    const joinedClubs = [{ clubSlug: "sample", status: "SUSPENDED" }];
    for (const recommendedAppEntryUrl of [null, "/clubs/sample/app"]) {
      expect(recommendedClubEntryUrl({ authenticated: true, joinedClubs, recommendedAppEntryUrl })).toBeNull();
    }
  });

  it("shows selector when multiple usable clubs exist", () => {
    expect(recommendedClubEntryUrl(multiClubAuth)).toBeNull();
  });

  it("ignores non-usable memberships when choosing the entry club", () => {
    expect(
      recommendedClubEntryUrl({
        authenticated: true,
        joinedClubs: [
          { clubSlug: "invited-club", status: "INVITED" },
          { clubSlug: "left-club", status: "LEFT" },
          { clubSlug: "active-club", status: "ACTIVE" },
        ],
      }),
    ).toBe("/clubs/active-club/app");
  });

  it("shows the open book and my response only in the active club", () => {
    const currentSession = {
      bookTitle: "작은 것들의 신",
      bookAuthor: "아룬다티 로이",
      bookImageUrl: "https://example.test/book.jpg",
      date: "2026-12-16",
      startTime: "20:00",
      myRsvpStatus: "GOING" as const,
    };
    const auth = {
      ...multiClubAuth,
      joinedClubs: multiClubAuth.joinedClubs?.map((club) => ({ ...club, currentSession })),
    };
    render(
      <MemoryRouter>
        <ClubSelectionPage auth={auth} linkComponent={Link} />
      </MemoryRouter>,
    );

    const active = screen.getByRole("link", { name: /읽는사이/ });
    expect(active).toHaveTextContent("작은 것들의 신");
    expect(active).toHaveTextContent("12.16 수 · 저녁 8시 · 참석");
    expect(active.querySelector("img")).toHaveAttribute("src", currentSession.bookImageUrl);
    const restricted = screen.getByRole("link", { name: /샘플 북클럽/ });
    expect(restricted).not.toHaveTextContent("작은 것들의 신");
    expect(restricted.querySelector("img")).toBeNull();
  });

  it("counts only meetings with a date and distinguishes no response from non-participation", () => {
    const session = {
      bookTitle: "어느 겨울",
      bookAuthor: "김연주",
      bookImageUrl: null,
      date: "2026-12-16",
      startTime: "19:30",
      myRsvpStatus: null,
    };
    const auth: AuthMeResponse = {
      ...multiClubAuth,
      joinedClubs: multiClubAuth.joinedClubs?.map((club) => ({
        ...club,
        status: "ACTIVE",
        currentSession: club.role === "HOST" ? session : {
          ...session,
          date: "2026-12-23",
          bookTitle: "이처럼 사소한 것들",
          myRsvpStatus: "NO_RESPONSE",
        },
      })),
    };
    render(
      <MemoryRouter>
        <ClubSelectionPage auth={auth} linkComponent={Link} />
      </MemoryRouter>,
    );

    expect(screen.getByText("12월에 두 모임이 있어요.")).toBeVisible();
    expect(screen.getByRole("link", { name: /읽는사이/ })).not.toHaveTextContent("응답 전");
    expect(screen.getByRole("link", { name: /샘플 북클럽/ })).toHaveTextContent("12.23 수 · 저녁 7시 30분 · 응답 전");
  });

  it("goes straight to membership status for a suspended club", () => {
    const auth = {
      ...multiClubAuth,
      joinedClubs: multiClubAuth.joinedClubs?.map((club) => ({ ...club, status: "SUSPENDED" as const })),
    };
    render(<MemoryRouter><ClubSelectionPage auth={auth} linkComponent={Link} /></MemoryRouter>);
    expect(screen.getByRole("link", { name: /샘플 북클럽/ })).toHaveAttribute("href", "/clubs/sample-book-club/app/pending");
    expect(screen.getByRole("link", { name: "ReadMates" })).toHaveAttribute("href", "/");
  });

  it("renders joined clubs as scoped app links with role and status badges", () => {
    render(
      <MemoryRouter>
        <ClubSelectionPage auth={multiClubAuth} linkComponent={Link} />
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { name: "내 클럽" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /읽는사이/ })).toHaveAttribute("href", "/clubs/reading-sai/app");
    expect(screen.getByRole("link", { name: /샘플 북클럽/ })).toHaveAttribute("href", "/clubs/sample-book-club/app");
    expect(screen.getByText("호스트")).toBeInTheDocument();
    expect(screen.getByText("승인 전 열람")).toBeInTheDocument();
    expect(screen.getByText("1개 클럽에서 활동하고 있어요.")).toBeVisible();
    expect(screen.getByText("다음 모임 준비 중")).toBeVisible();
    expect(screen.getByRole("link", { name: /다른 클럽 둘러보기/ })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: /샘플 북클럽/ })).not.toHaveTextContent("모임으로 가기");
  });
});
