import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { PlatformAdminOnboardingWizard } from "./platform-admin-onboarding-wizard";

it("requires a fresh account confirmation when any reviewed value changes", async () => {
  const user = userEvent.setup();
  const commit = vi.fn();
  render(<PlatformAdminOnboardingWizard onCommit={commit} onPreview={async request => ({
    club: {slug: request.club.slug, available: true},
    firstHost: {kind: "EXISTING_USER", existingUserName: "첫 독자", existingUserId: "reader",
      email: request.firstHost.email, requiredConfirmation: "confirmed"},
    domain: null,
  })} />);
  for (const [label, text] of [["클럽 이름","저녁 독서"], ["클럽 주소","reading"], ["한 줄 소개","소설 읽기"],
    ["클럽 소개","매주 만납니다"], ["첫 호스트 이메일","reader@example.com"], ["첫 호스트 이름","첫 독자"]]) {
    await user.type(screen.getByLabelText(label), text);
  }
  await user.click(screen.getByRole("button", {name: "미리 확인"}));
  expect(await screen.findByText(/reader@example.com/)).toBeVisible();
  expect(document.activeElement).toHaveTextContent("사용 가능한 주소");
  await user.click(screen.getByRole("checkbox"));
  expect(screen.getByRole("button", {name: "클럽 생성 및 호스트 지정"})).toBeEnabled();
  await user.type(screen.getByLabelText("클럽 주소"), "-new");
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  expect(screen.getByRole("button", {name: "클럽 생성"})).toBeDisabled();
  expect(commit).not.toHaveBeenCalled();
});
