import { fireEvent, render, screen } from "@testing-library/react";
import { describe, it, vi, expect } from "vitest";
import { StewardshipPanel } from "./stewardship-panel";

const club = { name: "나무", slug: "tree", suspended: false };
describe("운영 권한과 상태", () => {
  it("정지한 클럽에서는 복구만 가능하다", () => {
    render(<StewardshipPanel {...club} suspended review={vi.fn()} commit={vi.fn()} />);
    expect(screen.queryByText("호스트 이관")).toBeNull();
    expect(screen.getByText("클럽 복구")).toBeVisible();
  });
  it("이관 대상이 바뀌면 새로 검토하고 충돌한 확인은 재사용하지 않는다", async () => {
    const review = vi
      .fn()
      .mockImplementation((input) => Promise.resolve({ ...input, ...club, confirmation: "checked" }));
    const commit = vi.fn().mockRejectedValue({ status: 409 });
    render(<StewardshipPanel {...club} review={review} commit={commit} />);
    fireEvent.click(screen.getByText("호스트 이관"));
    fireEvent.change(screen.getByLabelText("현재 호스트 표시 이름"), { target: { value: "민지" } });
    fireEvent.change(screen.getByLabelText("새 호스트로 지정할 멤버 표시 이름"), { target: { value: "하루" } });
    fireEvent.click(screen.getByText("변경 내용 확인"));
    expect(await screen.findByText("민지 → 하루")).toBeVisible();
    fireEvent.click(screen.getByText("수정"));
    fireEvent.change(screen.getByLabelText("새 호스트로 지정할 멤버 표시 이름"), { target: { value: "겨울" } });
    fireEvent.click(screen.getByText("변경 내용 확인"));
    expect(await screen.findByText("민지 → 겨울")).toBeVisible();
    fireEvent.click(screen.getByText("호스트 이관 확정"));
    expect(await screen.findByRole("alert")).toHaveTextContent("다시 확인");
    expect(screen.queryByText("호스트 이관 확정")).toBeNull();
    expect(commit).toHaveBeenCalledWith(expect.objectContaining({ to: "겨울", confirmation: "checked" }));
  });
});
