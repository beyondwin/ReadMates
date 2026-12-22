import { QueryClient } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentType } from "react";
import { createMemoryRouter, type RouteObject } from "react-router";
import { RouterProvider } from "react-router/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import { checkWorkspaceAccess, holdWorkspaceWrites } from "@/shared/auth/workspace-resume";
import { anonymousAuth, AuthContext } from "@/src/app/auth-state";
import { ClubHostAppRouteLayout, ClubMemberAppRouteLayout } from "@/src/app/layouts/club-app-route-layout";
import { adminRoutes } from "@/src/app/routes/admin";
import { hostRoutes } from "@/src/app/routes/host";
import { memberRoutes } from "@/src/app/routes/member";

vi.mock("@/shared/auth/workspace-resume", () => ({
  checkWorkspaceAccess: vi.fn(),
  holdWorkspaceWrites: vi.fn(),
  rejectHeldWorkspaceWrites: vi.fn(),
}));
vi.mock("@/src/app/layouts/app-route-layout", () => ({ AppRouteLayout: () => <main>workspace</main> }));
vi.mock("@/features/platform-admin/route/admin-shell-layout", () => ({
  AdminShellLayout: () => <main>workspace</main>,
}));
vi.mock("@/features/club-selection/route/club-selection-route", () => ({
  ClubSelectionRoute: () => <main>workspace</main>,
}));
vi.mock("@/features/club-selection/route/club-selection-data", () => ({ clubSelectionLoader: () => null }));

const member: AuthMeResponse = {
  ...anonymousAuth,
  authenticated: true,
  userId: "user-1",
  membershipId: "membership-1",
  clubId: "club-1",
  role: "MEMBER",
  membershipStatus: "ACTIVE",
  approvalState: "ACTIVE",
};
const viewer: AuthMeResponse = { ...member, membershipStatus: "VIEWER", approvalState: "VIEWER" };
const host: AuthMeResponse = { ...member, role: "HOST" };
const suspended: AuthMeResponse = { ...member, membershipStatus: "SUSPENDED", approvalState: "SUSPENDED" };
const admin: AuthMeResponse = {
  ...member,
  platformAdmin: { userId: "user-1", email: "admin@example.test", role: "OWNER" },
};

async function open(route: RouteObject, path: string, auth: AuthMeResponse, refreshedAuth = auth) {
  const router = createMemoryRouter([route], { initialEntries: [path] });
  const tree = (current: AuthMeResponse) => (
    <AuthContext.Provider value={{ status: "ready", auth: current }}>
      <RouterProvider router={router} />
    </AuthContext.Provider>
  );
  const view = render(tree(auth));
  await screen.findByText("workspace");
  view.rerender(tree(refreshedAuth));
  expect(checkWorkspaceAccess).not.toHaveBeenCalled();
  fireEvent(window, new Event("focus"));
}

/** The real unscoped trees. An unknown child path opens the shell without a page loader. */
function legacyMemberApp() {
  return memberRoutes(new QueryClient()).find((route) => route.path === "/app")!;
}

function legacyHostApp(): RouteObject {
  const route = hostRoutes(new QueryClient()).find(({ id }) => id === "app-host")!;
  return { ...route, loader: () => null };
}

beforeEach(() => {
  const NativeRequest = globalThis.Request;
  vi.stubGlobal("Request", class RouterTestRequest extends NativeRequest {
    constructor(input: RequestInfo | URL, init?: RequestInit) {
      super(input, init === undefined ? init : { ...init, signal: undefined });
    }
  });
  vi.mocked(holdWorkspaceWrites).mockReturnValue(() => {});
  vi.mocked(checkWorkspaceAccess).mockReturnValue(new Promise(() => {}));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("workspace return checks by screen", () => {
  it.each([
    ["MEMBER", member],
    ["VIEWER", viewer],
    ["HOST", host],
  ])("checks a %s in the member workspace against its loader auth and club", async (audience, auth) => {
    await open({
      path: "/clubs/:clubSlug/app",
      loader: () => ({ audience, auth, club: null }),
      element: <ClubMemberAppRouteLayout />,
    }, "/clubs/reading-sai/app", { ...auth, userId: "unscoped-user" });

    expect(checkWorkspaceAccess).toHaveBeenCalledExactlyOnceWith(
      auth, { kind: "club", clubSlug: "reading-sai" }, expect.any(AbortSignal),
    );
  });

  it.each([
    ["an anonymous guest", anonymousAuth],
    ["a signed-in account without club access", suspended],
  ])("leaves the guest app of %s alone", async (_name, auth) => {
    await open({
      path: "/clubs/:clubSlug/app",
      loader: () => ({ audience: "GUEST", auth, club: null }),
      element: <ClubMemberAppRouteLayout />,
    }, "/clubs/reading-sai/app", auth);

    expect(checkWorkspaceAccess).not.toHaveBeenCalled();
    expect(holdWorkspaceWrites).not.toHaveBeenCalled();
  });

  it("checks the host workspace against its loader auth and club", async () => {
    await open({
      path: "/clubs/:clubSlug/app/host",
      loader: () => host,
      element: <ClubHostAppRouteLayout />,
    }, "/clubs/reading-sai/app/host", host);

    expect(checkWorkspaceAccess).toHaveBeenCalledExactlyOnceWith(
      host, { kind: "club", clubSlug: "reading-sai" }, expect.any(AbortSignal),
    );
  });

  it.each([
    ["MEMBER", "member", legacyMemberApp, "/app/unknown", member],
    ["VIEWER", "member", legacyMemberApp, "/app/unknown", viewer],
    ["HOST", "member", legacyMemberApp, "/app/unknown", host],
    ["HOST", "host", legacyHostApp, "/app/host/unknown", host],
  ])("checks a %s in the unscoped %s workspace without a club", async (_role, _workspace, route, path, auth) => {
    await open(route(), path, auth);

    expect(checkWorkspaceAccess).toHaveBeenCalledExactlyOnceWith(
      auth, { kind: "legacy" }, expect.any(AbortSignal),
    );
  });

  it("keeps the entry account of an unscoped workspace when a refresh brings another one", async () => {
    await open(legacyMemberApp(), "/app/unknown", member, { ...member, userId: "user-2" });

    expect(checkWorkspaceAccess).toHaveBeenCalledExactlyOnceWith(
      member, { kind: "legacy" }, expect.any(AbortSignal),
    );
  });

  it("leaves the club selector alone", async () => {
    await open(legacyMemberApp(), "/app", member);

    expect(checkWorkspaceAccess).not.toHaveBeenCalled();
    expect(holdWorkspaceWrites).not.toHaveBeenCalled();
  });

  it("checks platform admin without a club", async () => {
    const [shell] = adminRoutes(new QueryClient());
    if (typeof shell.lazy !== "function") throw new Error("The admin shell is expected to load lazily.");
    const { Component } = (await shell.lazy()) as { Component: ComponentType };
    await open({ path: "/admin", loader: () => admin, Component }, "/admin", admin);

    expect(checkWorkspaceAccess).toHaveBeenCalledExactlyOnceWith(
      admin, { kind: "admin" }, expect.any(AbortSignal),
    );
  });
});
