import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { FirstHostPanel } from "./first-host-panel";

const status = {
  clubId: "club", version: "current", state: "EXPIRED" as const, delivery: null,
  expiresAt: "2026-10-01T09:00:00Z", checkedAt: "2026-11-01T09:00:00Z",
  actions: ["INVITE" as const, "ASSIGN" as const],
};
const preview = {
  clubId: "club", clubName: "느린 산책", slug: "slow", name: "가을", email: "reader@example.com",
  action: "ASSIGN" as const, confirmation: "reviewed",
};
function setup(owner = true) {
  const onCommit = vi.fn();
  const onReview = vi.fn().mockResolvedValue(preview);
  render(<MemoryRouter><FirstHostPanel status={status} owner={owner} name="느린 산책"
    onReview={onReview} onCommit={onCommit} onRefresh={vi.fn()} /></MemoryRouter>);
  return { onCommit, onReview };
}

describe("첫 호스트 지정", () => {
  it("소유자가 아니면 서버 응답에 조치가 남아 있어도 열지 않는다", () => {
    setup(false);
    expect(screen.queryByRole("button", {name: "첫 호스트 지정"})).toBeNull();
    expect(screen.getByText(/플랫폼 소유자/)).toBeInTheDocument();
  });
  it("대상 확인 후 수정하거나 취소하면 확정하지 않는다", async () => {
    const {onCommit, onReview} = setup();
    fireEvent.click(screen.getByRole("button", {name: "첫 호스트 지정"}));
    fireEvent.click(screen.getByLabelText(/기존 계정/));
    fireEvent.change(screen.getByLabelText(/이메일/), {target:{value: preview.email}});
    fireEvent.click(screen.getByRole("button", {name:"대상 확인"}));
    fireEvent.click(await screen.findByRole("button", {name:"수정"}));
    expect(onReview).toHaveBeenCalledWith(expect.objectContaining({action:"ASSIGN", reason:"EXPIRED"}));
    expect(screen.queryByRole("button", {name:"지정 확정"})).toBeNull();
    fireEvent.click(screen.getByRole("button", {name:"닫기"}));
    expect(onCommit).not.toHaveBeenCalled();
  });
});
