import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router";
import type { MyPageRouteData } from "./my-page-data";
import { MyPageRoute } from "./my-page-route";

const route = vi.hoisted(() => ({
  loaderData: null as unknown,
  revalidate: vi.fn(),
}));

const mutations = vi.hoisted(() => ({
  profile: vi.fn(),
}));

vi.mock("react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-router")>()),
  useLoaderData: () => route.loaderData,
  useRevalidator: () => ({ revalidate: route.revalidate }),
}));

vi.mock("@/features/archive/queries/profile-queries", () => ({
  useUpdateMyProfileMutation: () => ({ mutateAsync: mutations.profile }),
}));

const data: MyPageRouteData = {
  profile: {
    avatarKey: "cloud-green-book",
    displayName: "샘플 멤버",
    accountName: "sample-member",
    email: "member@example.com",
    role: "MEMBER",
    membershipStatus: "ACTIVE",
    clubName: "샘플 독서모임",
    joinedAt: "2024-11",
    sessionCount: 9,
    totalSessionCount: 9,
    completedReadingCount: 7,
    currentSessionId: "session-current",
    recentAttendances: [
      { sessionNumber: 4, attended: true, attendanceStatus: "ATTENDED", readingProgress: 100 },
      { sessionNumber: 5, attended: true, attendanceStatus: "ATTENDED", readingProgress: 80 },
      { sessionNumber: 6, attended: false, attendanceStatus: "ABSENT", readingProgress: 0 },
      { sessionNumber: 7, attended: true, attendanceStatus: "ATTENDED", readingProgress: 100 },
      { sessionNumber: 8, attended: true, attendanceStatus: "ATTENDED", readingProgress: 70 },
      { sessionNumber: 9, attended: true, attendanceStatus: "ATTENDED", readingProgress: 100 },
    ],
  },
  journey: {
    items: [{
      sessionId: "session / 9",
      sessionNumber: 9,
      bookTitle: "최근 함께 읽은 책",
      bookAuthor: "테스트 저자",
      bookImageUrl: null,
      date: "2026-07-20",
      readingProgress: 100,
      questionCount: 2,
      reviewCount: 1,
      feedbackDocument: {
        available: true,
        readable: true,
        lockedReason: null,
      },
    }],
    nextCursor: null,
    summary: {
      attendedSessionCount: 9,
      completedReadingCount: 7,
      questionCount: 28,
      reviewCount: 3,
      readableFeedbackDocumentCount: 2,
    },
  },
};

function renderRoute(
  initialEntry = "/clubs/reading-sai/app/me",
  onProfileUpdated = vi.fn().mockResolvedValue(undefined),
  canEditProfile = true,
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return {
    ...render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <MyPageRoute canEditProfile={canEditProfile} clubSlug="reading-sai" onProfileUpdated={onProfileUpdated} />
      </MemoryRouter>
    </QueryClientProvider>,
    ),
    onProfileUpdated,
  };
}

describe("MyPageRoute", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 6, 29));
    route.loaderData = data;
    route.revalidate.mockReset();
    mutations.profile.mockReset().mockImplementation(async (profile: { displayName: string; avatarKey: string }) => ({
      membershipId: "member-route-profile",
      displayName: profile.displayName,
      accountName: data.profile.accountName,
      profileImageUrl: null,
      avatarKey: profile.avatarKey,
    }));
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("opens the club portrait page, preserves a legacy selection and saves a new portrait once", async () => {
    route.loaderData = { ...data, profile: { ...data.profile, avatarKey: "mushroom-green-book" } };
    const user = userEvent.setup();
    const { onProfileUpdated } = renderRoute();
    const link = screen.getByRole("link", { name: "내 초상" });
    expect(link).toHaveAttribute("href", "/clubs/reading-sai/app/me?edit=avatar");
    await user.click(link);
    expect(screen.getByRole("heading", { level: 1, name: "내 초상" })).toBeVisible();
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.click(screen.getByRole("button", { name: /책 읽는 독자/, pressed: true }));
    expect(mutations.profile).not.toHaveBeenCalled();
    const cat = screen.getByRole("button", { name: /고양이/ });
    await user.click(cat);
    expect(cat).toHaveAttribute("aria-pressed", "true");
    expect(mutations.profile).toHaveBeenCalledExactlyOnceWith({ displayName: data.profile.displayName, avatarKey: "star-notebook" });
    expect(onProfileUpdated).toHaveBeenCalledOnce();
    await user.click(screen.getByRole("link", { name: "내 공간으로" }));
    expect(screen.getByRole("heading", { name: data.profile.displayName })).toBeVisible();
  });

  it("leaves the saved portrait selected after an error and lets the reader retry", async () => {
    const user = userEvent.setup();
    mutations.profile.mockRejectedValueOnce(new Error("offline"));
    renderRoute("/clubs/reading-sai/app/me?edit=avatar");
    const cat = screen.getByRole("button", { name: /고양이/ });
    await user.click(cat);
    expect(screen.getByRole("alert")).toBeVisible();
    expect(screen.getByRole("button", { name: /책 읽는 독자/, pressed: true })).toBeVisible();
    await user.click(cat);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(cat).toHaveAttribute("aria-pressed", "true");
  });

  it("keeps the direct portrait URL read-only without edit permission", () => {
    renderRoute("/clubs/reading-sai/app/me?edit=avatar", undefined, false);
    expect(screen.queryByRole("group", { name: "독자 초상 목록" })).toBeNull();
    expect(screen.queryByRole("link", { name: "내 초상" })).toBeNull();
  });

  it("renders the profile before cumulative achievements without participation-only controls", () => {
    renderRoute();

    expect(screen.getByRole("heading", { level: 1, name: "샘플 멤버" })).toBeVisible();
    const avatar = document.querySelector(".rm-member-profile__avatar img");
    expect(avatar).toHaveAttribute(
      "src",
      "/assets/reader/letters.webp#14",
    );
    expect(avatar).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByRole("link", { name: /최근 모임 피드백/ })).toHaveAttribute(
      "href",
      "/clubs/reading-sai/app/feedback/session%20%2F%209",
    );
    screen.getByText("누적 독서 활동").click();
    expect(screen.getByText("읽고, 묻고, 기록해 온 시간")).toBeVisible();
    expect(screen.queryByRole("link", { name: "기록 보기" })).toBeNull();
    expect(screen.queryByRole("link", { name: "계정 관리" })).toBeNull();
    expect(screen.getByRole("link", {
      name: "전체 보기",
    })).toHaveAttribute(
      "href",
      "/clubs/reading-sai/app/archive?view=sessions",
    );
    expect(screen.getByRole("link", {
      name: "최근 함께 읽은 책 회차 기록",
    })).toHaveAttribute(
      "href",
      "/clubs/reading-sai/app/sessions/session%20%2F%209",
    );
    expect(screen.queryByRole("list", { name: "최근 참여 대상 회차" })).toBeNull();
    expect(screen.queryByRole("link", { name: "이번 모임 보기" })).toBeNull();
    expect(screen.queryByRole("button", { name: "로그아웃" })).toBeNull();
  });

  it.each([
    ["scoped", "/clubs/reading-sai/app/me", "/clubs/reading-sai/app"],
    ["unscoped", "/app/me", "/app"],
  ])("assembles utility links from the %s My Space route", (_, initialEntry, appBasePath) => {
    renderRoute(initialEntry);

    expect(screen.getByRole("link", { name: /알림.*수신 설정/ })).toHaveAttribute(
      "href",
      `${appBasePath}/notifications`,
    );
    expect(screen.getByRole("link", { name: /계정 설정.*프로필과 멤버십 정보/ })).toHaveAttribute(
      "href",
      `${appBasePath}/me/settings`,
    );
  });

  it("wires one combined profile callback through the My Space route", async () => {
    const user = userEvent.setup();
    const onProfileUpdated = vi.fn().mockResolvedValue(undefined);
    renderRoute("/clubs/reading-sai/app/me", onProfileUpdated);

    await user.click(screen.getByRole("button", { name: "프로필 편집" }));
    const displayName = screen.getByRole("textbox", { name: "표시 이름" });
    await user.clear(displayName);
    await user.type(displayName, "변경한 멤버");
    await user.click(screen.getByRole("button", { name: "초상 선택, 현재 책 읽는 독자" }));
    const dialog = screen.getByRole("dialog", { name: "내 초상" });
    await user.click(within(dialog).getByRole("button", {
      name: "헤드폰, 헤드폰을 쓴 독자 선택",
    }));
    expect(mutations.profile).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "선택 후 프로필로" }));
    await user.click(screen.getByRole("button", { name: "변경사항 저장" }));

    expect(mutations.profile).toHaveBeenLastCalledWith({
      displayName: "변경한 멤버",
      avatarKey: "banana-green-book",
    });
    expect(onProfileUpdated).toHaveBeenCalledTimes(1);
    expect(route.revalidate).toHaveBeenCalledTimes(1);
  });
});
