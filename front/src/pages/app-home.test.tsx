import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CurrentSessionResponse } from "@/features/current-session/api/current-session-contracts";
import { currentSessionKeys } from "@/features/current-session/queries/current-session-queries";
import { preparationKey } from "@/features/current-session/queries/preparation-drafts";
import { currentSessionLoaderFactory } from "@/features/current-session/route/current-session-data";
import { CurrentSessionRoute } from "@/features/current-session/route/current-session-route";
import { memberHomeLoader } from "@/features/member-home/route/member-home-data";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import { AuthContext } from "@/src/app/auth-state";
import { createReadmatesQueryClient } from "@/src/app/query-client";
import { currentSessionContractFixture } from "@/tests/unit/api-contract-fixtures";
import AppHomePage from "./app-home";

const club = "/clubs/reading-sai/app";
const currentKey = currentSessionKeys.current({ clubSlug: "reading-sai" });
const otherClubKey = currentSessionKeys.current({ clubSlug: "other-club" });
const auth: AuthMeResponse = {
  authenticated: true,
  userId: "reader-user",
  membershipId: "member-guest",
  clubId: "club-1",
  email: "member@example.com",
  displayName: "수",
  accountName: "이멤버5",
  role: "MEMBER",
  membershipStatus: "ACTIVE",
  approvalState: "ACTIVE",
};

let client: QueryClient;
let current: CurrentSessionResponse | "unavailable";
let currentRequests: number;

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
}

async function openCurrentMeeting() {
  const router = createMemoryRouter([
    {
      path: "/clubs/:clubSlug/app",
      Component: AppHomePage,
      loader: memberHomeLoader,
      hydrateFallbackElement: <p>불러오는 중</p>,
    },
    {
      path: "/clubs/:clubSlug/app/session/current",
      element: <CurrentSessionRoute />,
      loader: currentSessionLoaderFactory(client),
      hydrateFallbackElement: <p>불러오는 중</p>,
    },
  ], { initialEntries: [club + "/session/current"] });
  render(
    <QueryClientProvider client={client}>
      <AuthContext.Provider value={{ status: "ready", auth }}>
        <RouterProvider router={router} />
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
  expect((await screen.findAllByText("테스트 책")).length).toBeGreaterThan(0);
  return (path: string) => act(() => router.navigate(path));
}

describe("member home and the cached current meeting", () => {
  beforeEach(() => {
    client = createReadmatesQueryClient();
    current = currentSessionContractFixture;
    currentRequests = 0;
    const NativeRequest = globalThis.Request;
    vi.stubGlobal("Request", class extends NativeRequest {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        super(input, init === undefined ? init : { ...init, signal: undefined });
      }
    });
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL) => {
      const url = new URL(input.toString(), "http://localhost");
      expect(url.searchParams.get("clubSlug")).toBe("reading-sai");
      switch (url.pathname) {
        case "/api/bff/api/auth/me": return Promise.resolve(jsonResponse(auth));
        case "/api/bff/api/sessions/current":
          currentRequests += 1;
          return Promise.resolve(current === "unavailable" ? new Response(null, { status: 503 }) : jsonResponse(current));
        case "/api/bff/api/sessions/upcoming": return Promise.resolve(jsonResponse([]));
        case "/api/bff/api/archive/sessions":
        case "/api/bff/api/notes/feed": return Promise.resolve(jsonResponse({ items: [], nextCursor: null }));
        default: return Promise.reject(new Error("Unexpected URL " + url.pathname));
      }
    }));
  });
  afterEach(() => {
    cleanup();
    client.clear();
    vi.unstubAllGlobals();
  });

  it("does not reopen a meeting that home already showed as closed", async () => {
    const navigate = await openCurrentMeeting();
    const draftKey = [
      ...preparationKey(auth.userId, "reading-sai", auth.membershipId, currentSessionContractFixture.currentSession.sessionId),
      "question",
    ];
    client.setQueryData(draftKey, ["아직 저장하지 않은 질문"]);
    client.setQueryData(otherClubKey, currentSessionContractFixture);

    current = { currentSession: null };
    await navigate(club);
    expect(await screen.findByRole("heading", { name: "다음 모임을 기다리고 있어요." })).toBeVisible();
    await navigate(club + "/session/current");

    expect(await screen.findByRole("heading", { name: "아직 열린 모임이 없습니다" })).toBeVisible();
    expect(screen.queryByText("테스트 책")).toBeNull();
    expect(client.getQueryData(draftKey)).toEqual(["아직 저장하지 않은 질문"]);
    expect(client.getQueryState(draftKey)?.isInvalidated).toBe(false);
    expect(client.getQueryData(otherClubKey)).toEqual(currentSessionContractFixture);
    expect(client.getQueryState(otherClubKey)?.isInvalidated).toBe(false);
  });

  it("keeps the cached meeting while home cannot tell, then follows a successful retry", async () => {
    const navigate = await openCurrentMeeting();
    current = "unavailable";
    await navigate(club);
    const retry = await screen.findByRole("button", { name: "다시 시도" });
    expect(client.getQueryState(currentKey)?.isInvalidated).toBe(false);

    current = { currentSession: null };
    const requestsBeforeRetry = currentRequests;
    await userEvent.click(retry);
    expect(await screen.findByRole("heading", { name: "다음 모임을 기다리고 있어요." })).toBeVisible();
    await waitFor(() => expect(client.getQueryState(currentKey)?.isInvalidated).toBe(true));
    expect(currentRequests).toBe(requestsBeforeRetry + 1);
  });
});
