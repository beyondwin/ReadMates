import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import PendingApprovalPage from "@/src/pages/pending-approval";
import { AuthContext } from "@/src/app/auth-state";
import { PendingApprovalRoute } from "@/features/auth/route/pending-approval-route";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";

const viewerAuth: AuthMeResponse = {
  authenticated: true,
  userId: "viewer-user",
  membershipId: "viewer-membership",
  clubId: "club-id",
  email: "viewer@example.com",
  displayName: "둘러보기 멤버",
  accountName: "둘러보기",
  role: "MEMBER",
  membershipStatus: "VIEWER",
  approvalState: "VIEWER",
};

function renderPendingPage(auth: AuthMeResponse, initialEntry = "/app/pending") {
  return render(
    <AuthContext.Provider value={{ status: "ready", auth }}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <PendingApprovalPage />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

afterEach(() => {
  cleanup();
});

describe("PendingApprovalPage", () => {
  it("explains viewer approval state and keeps read-only member CTAs available", () => {
    renderPendingPage(viewerAuth);

    expect(screen.queryByRole("link", { name: "로그인" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "승인 전에도 둘러볼 수 있어요." })).toBeInTheDocument();
    expect(screen.getByText("viewer@example.com")).toBeInTheDocument();
    expect(screen.getByText(/호스트가 승인하면 직접 글을 남길 수 있어요/)).toBeInTheDocument();
    expect(screen.getByText("초대 링크를 받았다면 해당 링크에서 같은 Google 계정으로 수락해 주세요.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "승인 전 둘러보기" })).toHaveAttribute("href", "/app");
    expect(screen.queryByRole("link", { name: "이번 모임 보기" })).toBeNull();
  });

  it("keeps member-app CTAs inside the scoped pending route", () => {
    renderPendingPage(viewerAuth, "/clubs/reading-sai/app/pending");
    expect(screen.getByRole("link", { name: "승인 상태 다시 확인" })).toHaveAttribute(
      "href", "/clubs/reading-sai/app/pending",
    );

    expect(screen.getByRole("link", { name: "승인 전 둘러보기" })).toHaveAttribute(
      "href",
      "/clubs/reading-sai/app",
    );
    expect(screen.queryByRole("link", { name: "이번 모임 보기" })).toBeNull();
  });

  it("keeps public exits in the club whose approval was checked", () => {
    renderPendingPage({ ...viewerAuth, membershipStatus: "LEFT", approvalState: "INACTIVE" }, "/clubs/another/app/pending");
    expect(screen.getByRole("link", { name: "공개 기록 보기" })).toHaveAttribute("href", "/clubs/another/records");
    expect(screen.getByRole("link", { name: "공개 홈으로" })).toHaveAttribute("href", "/clubs/another");
    expect(screen.getByText(/새 초대/)).toBeVisible();
  });

  it("stops asking for approval after a successful check", () => {
    renderPendingPage({ ...viewerAuth, membershipStatus: "ACTIVE", approvalState: "ACTIVE" }, "/clubs/another/app/pending");
    expect(screen.queryByRole("link", { name: "승인 상태 다시 확인" })).toBeNull();
    expect(screen.getByRole("link", { name: "이번 모임 보기" })).toHaveAttribute("href", "/clubs/another/app/session/current");
  });

  it("explains blocked approval states without member-app dead controls", () => {
    renderPendingPage({
      ...viewerAuth,
      email: "inactive@example.com",
      membershipStatus: "INACTIVE",
      approvalState: "INACTIVE",
    });

    expect(screen.getByText("승인 필요")).toBeInTheDocument();
    expect(screen.getByText("접근 보류")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "이 계정은 멤버 공간에 들어갈 수 없는 상태입니다." })).toBeInTheDocument();
    expect(screen.getByText("호스트가 이 멤버십을 비활성 상태로 전환했습니다. 공개 기록은 계속 읽을 수 있지만 멤버 앱은 열리지 않습니다.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "공개 기록 보기" })).toHaveAttribute("href", "/records");
    expect(screen.getByRole("link", { name: "공개 홈으로" })).toHaveAttribute("href", "/");
    expect(screen.queryByRole("link", { name: "이번 모임 보기" })).not.toBeInTheDocument();
  });
});

describe("PendingApprovalRoute", () => {
  it("preserves the selected club when the approval check requires a new login", () => {
    function LoginLocation() {
      const { search } = useLocation();
      return <p>{new URLSearchParams(search).get("returnTo")}</p>;
    }
    render(
      <MemoryRouter initialEntries={["/clubs/another/app/pending"]}>
        <Routes>
          <Route path="/clubs/:clubSlug/app/pending" element={<PendingApprovalRoute state={{ status: "session_expired" }} />} />
          <Route path="/login" element={<LoginLocation />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText("/clubs/another/app/pending")).toBeVisible();
  });

  it("redirects expired sessions to login instead of rendering loading", () => {
    render(
      <MemoryRouter initialEntries={["/app/pending"]}>
        <Routes>
          <Route path="/app/pending" element={<PendingApprovalRoute state={{ status: "session_expired" }} />} />
          <Route path="/login" element={<div>login</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("login")).toBeInTheDocument();
    expect(screen.queryByText("계정 승인 상태를 확인하는 중")).not.toBeInTheDocument();
  });
});
