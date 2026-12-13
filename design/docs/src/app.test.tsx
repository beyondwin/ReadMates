import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { readerIconNames } from "@readmates/design-system";
import { App } from "./app";

it("presents one component collection with the complete shared icon set", () => {
  render(<App />);
  expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  expect(screen.getByRole("heading", { name: "다음 사람" })).toBeVisible();
  expect(screen.getAllByRole("listitem")).toHaveLength(readerIconNames.length);
  expect(screen.getByText("BookCover")).toBeVisible();
  expect(screen.getByText("ReaderAction")).toBeVisible();
  expect(screen.getByText("승인 대기")).toBeVisible();
});

it("previews real reader components and changes the task with the role", () => {
  render(<App />);
  const section = screen.getByRole("region", { name: "역할별 구성 요소" });
  expect(section.querySelectorAll(".rm-reader-portrait")).toHaveLength(6);
  expect(within(section).getByText(/참여할 계획/)).toBeVisible();
  fireEvent.click(within(section).getByRole("button", { name: "플랫폼 운영자" }));
  fireEvent.click(within(section).getByRole("button", { name: /지원 권한/ }));
  expect(within(section).getByText(/소유자만/)).toBeVisible();
  expect(section.querySelector('[data-reader-icon="lock"]')).toBeInTheDocument();
});

it("lets a reader review a draft locally and clears the review when it changes", () => {
  render(<App />);
  const field = screen.getByRole("textbox", { name: "모임 질문" });
  const review = screen.getByRole("button", { name: "미리 보기" });
  expect(review).toBeDisabled();
  fireEvent.change(field, { target: { value: "가장 오래 남은 장면은?" } });
  fireEvent.click(review);
  expect(screen.getByRole("region", { name: "질문 미리 보기" })).toHaveTextContent("가장 오래 남은 장면은?");
  fireEvent.change(field, { target: { value: "" } });
  expect(screen.queryByRole("region", { name: "질문 미리 보기" })).toBeNull();
});
