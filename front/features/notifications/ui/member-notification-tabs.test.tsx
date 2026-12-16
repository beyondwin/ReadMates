import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { MemberNotificationTabs } from "./member-notification-tabs";

describe("MemberNotificationTabs", () => {
  it("links from the inbox to settings in the same club", () => {
    render(
      <MemoryRouter initialEntries={["/clubs/reading-sai/app/notifications"]}>
        <MemberNotificationTabs
          active="inbox"
          basePath="/clubs/reading-sai/app"
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { name: "최근 소식" })).toBeVisible();
    expect(screen.getByRole("link", { name: "알림 설정" })).toHaveAttribute(
      "href",
      "/clubs/reading-sai/app/notifications/settings",
    );
  });

  it("returns from settings to the inbox", () => {
    render(
      <MemoryRouter initialEntries={["/app/notifications/settings"]}>
        <MemberNotificationTabs active="settings" basePath="/app" />
      </MemoryRouter>,
    );

    expect(screen.getByRole("link", { name: "받은 알림" })).toHaveAttribute("href", "/app/notifications");
  });
});
