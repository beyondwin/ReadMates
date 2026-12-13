import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { OneLineReviewPanel } from "./one-line-review-panel";

afterEach(cleanup);

it("preserves long drafts, counts characters and describes potential public reuse before saving", () => {
  const props = { onChange: vi.fn(), onSave: vi.fn(), saveStatus: "idle" as const };
  const draft = "가".repeat(499) + "📚";
  const { rerender } = render(<OneLineReviewPanel {...props} oneLineReview={draft} />);
  const field = screen.getByRole("textbox", { name: "한줄평 내용" });
  expect(field).toHaveAccessibleDescription(/게스트 앱이나 공개 사이트/);
  expect(field.tagName).toBe("TEXTAREA");
  expect(screen.getByText("500 / 500")).toBeVisible();
  const save = screen.getByRole("button", { name: "한줄평 저장" });
  fireEvent.click(save);
  expect(props.onSave).toHaveBeenCalledOnce();
  rerender(<OneLineReviewPanel {...props} oneLineReview={draft + "글"} />);
  expect(field).toHaveValue(draft + "글");
  expect(save).toBeDisabled();
  expect(screen.getByRole("alert")).toHaveTextContent("1자");
  rerender(<OneLineReviewPanel {...props} oneLineReview="   " />);
  expect(save).toBeDisabled();
});
