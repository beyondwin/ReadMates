import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import { PasswordResetCard } from "@/features/auth/ui/password-reset-card";
import ResetPasswordPage from "@/src/pages/reset-password";

afterEach(() => {
  cleanup();
  document.head.querySelectorAll("[data-readmates-page-head]").forEach((node) => node.remove());
  document.title = "";
});

describe("PasswordResetCard", () => {
  it("sets retired password route metadata for Lighthouse and browser tabs", () => {
    render(
      <MemoryRouter initialEntries={["/reset-password/page-token"]}>
        <Routes>
          <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(document.title).toBe("비밀번호 경로 종료 | ReadMates");
    expect(document.head.querySelector('meta[name="description"]')?.getAttribute("content")).toBe(
      "ReadMates 비밀번호 로그인과 재설정 경로는 종료되었습니다. 기존 멤버는 Google 계정으로 계속 입장합니다.",
    );
  });

  it("shows a Google-only legacy password endpoint is gone 안내 page", () => {
    render(<PasswordResetCard token="reset-token" />);

    expect(screen.getByRole("heading", { name: "계정을 찾고 있나요?" })).toBeInTheDocument();
    expect(screen.getByText("비밀번호 로그인은 종료되었습니다.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "복구 안내 보기" })).toBeVisible();
    expect(screen.getByText(/가입할 때 사용한 Google 계정/)).toBeInTheDocument();
    expect(screen.getByText("Google로 계속하기")).toHaveAttribute(
      "href",
      "/oauth2/authorization/google",
    );
    expect(screen.getByText(/이 링크로는 비밀번호를 재설정할 수 없어요/)).toBeInTheDocument();
    expect(screen.queryByLabelText("새 비밀번호")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("새 비밀번호 확인")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "비밀번호 재설정" })).not.toBeInTheDocument();
  });

  it("renders from the reset password page route", () => {
    render(
      <MemoryRouter initialEntries={["/reset-password/page-token"]}>
        <Routes>
          <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("Google로 계속하기")).toHaveAttribute(
      "href",
      "/oauth2/authorization/google",
    );
  });
});
