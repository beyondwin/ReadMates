import { fireEvent, render, screen } from "@testing-library/react";
import { describe, it, vi, expect } from "vitest";
import { DirectoryPanel } from "./directory-panel";

const props = {
  entry: { name: "새 독서회", slug: "new-club", tagline: "느리게 읽어요." },
  listed: false,
  eligible: true,
  saving: false,
  failed: false,
  saved: false,
};
describe("클럽 소개 동의", () => {
  it("소개와 링크를 확인하기 전에는 변경하지 않고 취소할 수 있다", () => {
    const confirm = vi.fn();
    render(<DirectoryPanel {...props} onConfirm={confirm} />);
    fireEvent.click(screen.getByText("소개 미리 보기"));
    expect(screen.getByText("/clubs/new-club/about")).toBeVisible();
    expect(screen.getByRole("dialog", { name: "클럽 소개 공개" })).toBeVisible();
    fireEvent.click(screen.getByText("돌아가기"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(confirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("소개 미리 보기"));
    fireEvent.click(screen.getByText("목록 공개에 동의"));
    expect(confirm).toHaveBeenCalledTimes(1);
  });
  it("비공개 상태에서는 과거 동의 철회만 가능하다", () => {
    const confirm = vi.fn();
    const { rerender } = render(<DirectoryPanel {...props} eligible={false} onConfirm={confirm} />);
    expect(screen.queryByRole("button")).toBeNull();
    rerender(<DirectoryPanel {...props} eligible={false} listed onConfirm={confirm} />);
    fireEvent.click(screen.getByText("목록에서 내리기"));
    fireEvent.click(screen.getByText("공개 동의 철회"));
    expect(confirm).toHaveBeenCalledTimes(1);
  });
});
