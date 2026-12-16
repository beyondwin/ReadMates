import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthContext, anonymousAuth } from "@/shared/auth/auth-state";
import { PublicEntryActions } from "./public-entry-actions";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("PublicEntryActions", () => {
  it("opens the specific club restriction notice when a membership is suspended", () => {
    const auth = {
      ...anonymousAuth,
      authenticated: true,
      joinedClubs: [{
        clubSlug: "sample", clubName: "샘플", membershipId: "one", clubId: "sample",
        role: "MEMBER" as const, status: "SUSPENDED" as const, primaryHost: null,
      }],
    };
    render(
      <AuthContext.Provider value={{ status: "ready", auth }}>
        <MemoryRouter><PublicEntryActions publicBasePath="/clubs/sample" /></MemoryRouter>
      </AuthContext.Provider>,
    );
    expect(screen.getByRole("link", { name: "멤버십 확인" })).toHaveAttribute("href", "/clubs/sample/app/pending");
    expect(screen.queryByRole("link", { name: "멤버로 시작" })).toBeNull();
  });

  it("always renders target-club browse and idempotent member-start actions", () => {
    render(<MemoryRouter><PublicEntryActions publicBasePath="/clubs/reading-sai" /></MemoryRouter>);

    expect(screen.getByRole("link", { name: "둘러보기" })).toHaveAttribute("href", "/clubs/reading-sai/app");
    expect(screen.getByRole("link", { name: "멤버로 시작" })).toHaveAttribute(
      "href",
      "/login?returnTo=%2Fclubs%2Freading-sai%2Fapp",
    );
  });
});
