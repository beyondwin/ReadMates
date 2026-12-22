import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { MemberNotificationsPage } from "./member-notifications-page";

describe("MemberNotificationsPage", () => {
  it("renders a Korean-only compact reflection row", () => {
    render(
      <MemoryRouter initialEntries={["/app/notifications"]}>
        <MemberNotificationsPage
          unreadCount={1}
          items={[{
            id: "n1",
            eventType: "FEEDBACK_DOCUMENT_PUBLISHED",
            title: "7회차 모임 기록이 준비됐어요",
            body: "지난 모임의 기록과 피드백을 이어 읽을 수 있어요.",
            deepLinkPath: "/sessions/11111111-1111-1111-1111-111111111111",
            readAt: null,
            createdAt: "2026-06-18T10:00:00Z",
        }]}
          onMarkAllRead={vi.fn()}
        />
      </MemoryRouter>,
    );

    const row = screen.getByRole("link", {
      name: "읽지 않음 · 7회차 모임 기록이 준비됐어요 열기",
    });
    expect(row).toHaveClass("rm-member-notifications-list__item");
    expect(row).toHaveAttribute(
      "href",
      "/app/sessions/11111111-1111-1111-1111-111111111111",
    );
    expect(screen.getByText("새 알림 1개")).toBeVisible();
    expect(screen.queryByRole("navigation", { name: "현재 위치" })).toBeNull();
    expect(screen.queryByText("읽는사이 · 알림")).toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "받은 알림" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "최근 소식" })).toBeVisible();
    expect(screen.getByRole("link", { name: "알림 설정" })).toHaveAttribute(
      "href",
      "/app/notifications/settings",
    );
    expect(screen.queryByText("Open")).toBeNull();
    expect(screen.queryByText("View record")).toBeNull();
    expect(screen.queryByText("Past session reflection")).toBeNull();
    expect(screen.queryByRole("button", { name: "읽음" })).toBeNull();
  });

  it("passes reflection route state when an unread notification is opened", () => {
    const onOpenNotification = vi.fn();

    render(
      <MemberNotificationsPage
        unreadCount={1}
        items={[{
          id: "n1",
          eventType: "FEEDBACK_DOCUMENT_PUBLISHED",
          title: "7회차 모임 기록이 준비됐어요",
          body: "지난 모임의 기록과 피드백을 이어 읽을 수 있어요.",
          deepLinkPath: "/sessions/11111111-1111-1111-1111-111111111111",
          readAt: null,
          createdAt: "2026-06-18T10:00:00Z",
          }]}
        onMarkAllRead={vi.fn()}
        onOpenNotification={onOpenNotification}
      />,
    );

    screen.getByRole("link", {
      name: "읽지 않음 · 7회차 모임 기록이 준비됐어요 열기",
    }).click();

    expect(onOpenNotification).toHaveBeenCalledWith(
      "n1",
      "/app/sessions/11111111-1111-1111-1111-111111111111",
      {
        readmatesReturnTo: "/app/notifications",
        readmatesReturnLabel: "지난 모임 회고",
      },
    );
  });
});

it.each([
  ["reading-sai", "/clubs/reading-sai/app/host/sessions/11111111-1111-1111-1111-111111111111/edit"],
  ["other-club", "/clubs/reading-sai/app/notifications"],
])("labels a finished AI draft from %s and keeps it in the current club", (club, href) => {
  render(
    <MemoryRouter initialEntries={["/clubs/reading-sai/app/notifications"]}>
      <MemberNotificationsPage unreadCount={1} onMarkAllRead={vi.fn()} items={[{
        id: "ai", eventType: "AI_GENERATION_READY", title: "초안 준비 완료", body: "결과를 확인해 주세요.",
        deepLinkPath: `/clubs/${club}/app/session/11111111-1111-1111-1111-111111111111`,
        createdAt: "2026-12-01T00:00:00Z", readAt: null,
      }]} />
    </MemoryRouter>,
  );
  expect(screen.getByRole("link", { name: "읽지 않음 · 초안 준비 완료 열기" })).toHaveAttribute("href", href);
  expect(screen.getByText("AI 초안")).toBeVisible();
});

it("announces a changed document on an existing read item without making it unread", () => {
  render(<MemberNotificationsPage unreadCount={0} onMarkAllRead={vi.fn()} items={[{
    id: "notice", eventType: "FEEDBACK_DOCUMENT_PUBLISHED", title: "피드백 공개", body: "모임 기록",
    deepLinkPath: "/app/feedback/one", createdAt: "2026-06-18T10:00:00Z", readAt: "2026-06-18T10:05:00Z", contentChanged: true,
  }]} />);
  const row = screen.getByRole("link", { name: /피드백 공개.*공지 후 피드백 문서가 수정됐어요/ });
  expect(row).toHaveAttribute("data-unread", "false");
  expect(row).toHaveTextContent("공지 후 피드백 문서가 수정됐어요");
});

it("labels repeated notices independently of read state and opens only the chosen item", async () => {
  const open = vi.fn();
  const item = {
    eventType: "FEEDBACK_DOCUMENT_PUBLISHED" as const, title: "문서가 올라왔어요", body: "1회차",
    deepLinkPath: "/app/feedback/one", createdAt: "2026-12-01T00:00:00Z", readAt: null,
  };
  render(<MemberNotificationsPage items={[
    { ...item, id: "new", sequence: "LATEST", readAt: item.createdAt },
    { ...item, id: "old", sequence: "EARLIER" },
  ]} unreadCount={1} onMarkAllRead={vi.fn()} onOpenNotification={open} />);
  expect(screen.getByRole("link", { name: /최신 공지/ })).toHaveAttribute("data-unread", "false");
  await userEvent.setup().click(screen.getByRole("link", { name: /읽지 않음.*이전 공지/ }));
  expect(open).toHaveBeenCalledTimes(1);
  expect(open.mock.calls[0][0]).toBe("old");
});
