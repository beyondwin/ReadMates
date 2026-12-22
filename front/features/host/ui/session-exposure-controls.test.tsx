import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SessionExposureControls } from "./session-exposure-controls";

describe("SessionExposureControls", () => {
  it("does not offer public-record placement for draft sessions", () => {
    render(
      <SessionExposureControls
        state="DRAFT"
        accessScope="GUEST_READABLE"
        siteVisibility="HIDDEN"
        onAccessScopeChange={vi.fn()}
        onSiteVisibilityChange={vi.fn()}
      />,
    );

    expect(screen.getByText("공개 클럽에서는 로그인하지 않은 게스트도 앱에서 읽을 수 있어요.")).toBeVisible();
    expect(screen.getByRole("radio", { name: "게스트 공개" })).toBeChecked();
    expect(screen.queryByRole("checkbox", { name: "공개 기록에 게시" })).not.toBeInTheDocument();
  });

  it("keeps member records off the public site", () => {
    render(<SessionExposureControls state="CLOSED" accessScope="MEMBER_ONLY" siteVisibility="HIDDEN"
      onAccessScopeChange={vi.fn()} onSiteVisibilityChange={vi.fn()} />);
    expect(screen.getByRole("radio", {name: "정식 멤버만"})).toBeChecked();
    expect(screen.getByRole("checkbox")).toBeDisabled();
  });

  it("offers public-record placement only after a session closes", () => {
    render(
      <SessionExposureControls
        state="CLOSED"
        accessScope="GUEST_READABLE"
        siteVisibility="PUBLIC_RECORD"
        onAccessScopeChange={vi.fn()}
        onSiteVisibilityChange={vi.fn()}
      />,
    );

    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByRole("checkbox")).toHaveAccessibleDescription("발행하면 공개 클럽의 사이트 기록 목록에도 표시됩니다.");
    expect(screen.getByRole("checkbox", { name: "공개 기록에 게시" })).toBeChecked();
  });
});
