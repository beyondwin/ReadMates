import { describe, expect, it } from "vitest";
import { getMemberNotificationLinkView } from "./notification-link-model";

describe("getMemberNotificationLinkView", () => {
  it("maps legacy session deep links to member reflection state", () => {
    expect(
      getMemberNotificationLinkView({
        eventType: "FEEDBACK_DOCUMENT_PUBLISHED",
        deepLinkPath: "/sessions/11111111-1111-1111-1111-111111111111",
      }),
    ).toEqual({
      href: "/app/sessions/11111111-1111-1111-1111-111111111111",
      state: {
        readmatesReturnTo: "/app/notifications",
        readmatesReturnLabel: "지난 모임 회고",
      },
    });
  });

  it("keeps club-scoped feedback links and attaches reflection return state", () => {
    expect(
      getMemberNotificationLinkView({
        eventType: "FEEDBACK_DOCUMENT_PUBLISHED",
        deepLinkPath: "/clubs/reading-sai/app/feedback/22222222-2222-2222-2222-222222222222",
      }),
    ).toEqual({
      href: "/clubs/reading-sai/app/feedback/22222222-2222-2222-2222-222222222222",
      state: {
        readmatesReturnTo: "/app/notifications",
        readmatesReturnLabel: "지난 모임 회고",
      },
    });
  });

  it("keeps destinations without reflection state minimal", () => {
    expect(
      getMemberNotificationLinkView({
        eventType: "SESSION_REMINDER_DUE",
        deepLinkPath: "/clubs/reading-sai/app/session/current",
      }),
    ).toEqual({
      href: "/clubs/reading-sai/app/session/current",
    });
  });

  it("normalizes notes paths without reflection state", () => {
    expect(
      getMemberNotificationLinkView({
        eventType: "REVIEW_PUBLISHED",
        deepLinkPath: "/notes?sessionId=11111111-1111-1111-1111-111111111111",
      }),
    ).toEqual({
      href: "/app/notes?sessionId=11111111-1111-1111-1111-111111111111",
    });
  });

  it.each([
    [
      "/clubs/reading-sai/app/sessions/33333333-3333-3333-3333-333333333333",
      "/clubs/reading-sai/app/sessions/33333333-3333-3333-3333-333333333333",
      "/clubs/reading-sai/app/notifications",
    ],
    [
      "/clubs/reading-sai/app/archive/../sessions/record-8?from=notice#summary",
      "/clubs/reading-sai/app/sessions/record-8?from=notice#summary",
      "/clubs/reading-sai/app/notifications",
    ],
    ["/app/sessions/record-8", "/app/sessions/record-8", "/app/notifications"],
    ["/sessions/record-8", "/app/sessions/record-8", "/app/notifications"],
  ])("returns from the updated record %s to its own inbox", (deepLinkPath, href, returnTo) => {
    expect(getMemberNotificationLinkView({ eventType: "SESSION_RECORD_UPDATED", deepLinkPath })).toEqual({
      href,
      state: { readmatesReturnTo: returnTo, readmatesReturnLabel: "알림 목록" },
    });
  });

  it.each([
    ["/clubs/reading-sai/app", "/clubs/reading-sai/app"],
    ["/clubs/reading-sai/app/sessions/", "/clubs/reading-sai/app/sessions/"],
    ["/clubs/reading-sai/app/session/current", "/clubs/reading-sai/app/session/current"],
    ["/clubs/reading-sai/app/host/sessions/record-8/edit", "/clubs/reading-sai/app/host/sessions/record-8/edit"],
    ["/clubs/reading-sai/app/sessions/record-8/edit", "/clubs/reading-sai/app/sessions/record-8/edit"],
    ["/clubs/reading-sai/app/archive?next=/app/sessions/record-8", "/clubs/reading-sai/app/archive?next=/app/sessions/record-8"],
    ["//evil.example.com/app/sessions/record-8", "/app/notifications"],
    ["https://evil.example.com/app/sessions/record-8", "/app/notifications"],
  ])("does not attach record return state to %s", (deepLinkPath, href) => {
    expect(getMemberNotificationLinkView({ eventType: "SESSION_RECORD_UPDATED", deepLinkPath })).toEqual({ href });
  });

  it("leaves other session notices without record return state", () => {
    expect(
      getMemberNotificationLinkView({
        eventType: "NEXT_BOOK_PUBLISHED",
        deepLinkPath: "/clubs/reading-sai/app/sessions/record-8",
      }),
    ).toEqual({ href: "/clubs/reading-sai/app/sessions/record-8" });
  });

  it.each(["/clubs/reading-sai/app", "/app", undefined])("opens a finished AI draft in the host editor from %s", (appPath) => {
    expect(
      getMemberNotificationLinkView({
        eventType: "AI_GENERATION_READY",
        deepLinkPath: "/clubs/reading-sai/app/session/33333333-3333-3333-3333-333333333333",
        appPath,
      }),
    ).toEqual({
      href: "/clubs/reading-sai/app/host/sessions/33333333-3333-3333-3333-333333333333/edit",
      state: {
        readmatesReturnTo: "/clubs/reading-sai/app/notifications",
        readmatesReturnLabel: "알림 목록",
      },
    });
  });

  it.each([
    "/clubs/other-club/app/session/33333333-3333-3333-3333-333333333333",
    "/clubs/Reading--Sai/app/session/33333333-3333-3333-3333-333333333333",
    "/clubs/reading-sai/app/session/current",
    "/clubs/reading-sai/app/session/33333333-3333-3333-3333-333333333333/extra",
    "/clubs/reading-sai/app/session/33333333-3333-3333-3333-333333333333?next=/app",
    "/clubs/other-club/../reading-sai/app/session/33333333-3333-3333-3333-333333333333",
    "/app/session/33333333-3333-3333-3333-333333333333",
    "//evil.example.com/clubs/reading-sai/app/session/33333333-3333-3333-3333-333333333333",
    "https://evil.example.com/clubs/reading-sai/app/session/33333333-3333-3333-3333-333333333333",
    "",
  ])("keeps the unexpected AI draft link %s in the current inbox", (deepLinkPath) => {
    expect(
      getMemberNotificationLinkView({
        eventType: "AI_GENERATION_READY",
        deepLinkPath,
        appPath: "/clubs/reading-sai/app",
      }),
    ).toEqual({ href: "/app/notifications" });
  });

  it("keeps unsafe destinations inside the notification inbox", () => {
    expect(
      getMemberNotificationLinkView({
        eventType: "FEEDBACK_DOCUMENT_PUBLISHED",
        deepLinkPath: "//evil.example.com",
      }),
    ).toEqual({ href: "/app/notifications" });

    expect(
      getMemberNotificationLinkView({
        eventType: "FEEDBACK_DOCUMENT_PUBLISHED",
        deepLinkPath: "https://evil.example.com",
      }),
    ).toEqual({ href: "/app/notifications" });
  });
});
