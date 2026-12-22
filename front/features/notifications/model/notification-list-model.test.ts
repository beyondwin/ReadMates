import { describe, expect, it } from "vitest";
import {
  appendNotificationPage,
  markLoadedNotificationsRead,
  markNotificationRead,
  mergeFirstNotificationPage,
} from "./notification-list-model";

const readAt = "2026-12-02T00:00:00Z";
const unread = (id: string) => ({ id, readAt: null as string | null });
const page = (ids: string[], nextCursor: string | null, unreadCount = ids.length) => ({
  items: ids.map(unread),
  nextCursor,
  unreadCount,
});

describe("notification list", () => {
  it("keeps older loaded pages and their cursor when the first page is refreshed", () => {
    const merged = mergeFirstNotificationPage(page(["3", "2", "1", "0"], "after-0"), page(["4", "3", "2"], "after-2", 9));

    expect(merged.items.map((item) => item.id)).toEqual(["4", "3", "2", "1", "0"]);
    expect(merged.nextCursor).toBe("after-0");
    expect(merged.unreadCount).toBe(9);
  });

  it("starts over instead of hiding a gap between the refreshed and loaded pages", () => {
    const fresh = page(["9", "8"], "after-8");

    expect(mergeFirstNotificationPage(page(["3", "2"], "after-2"), fresh)).toBe(fresh);
  });

  it("drops loaded notices that a complete or empty first page no longer contains", () => {
    const loaded = page(["3", "2"], "after-2");
    const complete = page(["3"], null);
    const denied = page([], null);

    expect(mergeFirstNotificationPage(loaded, complete)).toBe(complete);
    expect(mergeFirstNotificationPage(loaded, denied)).toBe(denied);
  });

  it("appends a page only to the cursor that requested it", () => {
    const current = page(["3", "2"], "after-2");
    const next = page(["1"], null, 3);

    expect(appendNotificationPage(current, "after-2", next)).toEqual({ ...page(["3", "2", "1"], null), unreadCount: 3 });
    expect(appendNotificationPage(current, "after-3", next)).toBe(current);
  });

  it("marks one unread notice once", () => {
    const once = markNotificationRead(page(["2", "1"], null), "1", readAt);

    expect(once.items).toEqual([unread("2"), { id: "1", readAt }]);
    expect(once.unreadCount).toBe(1);
    expect(markNotificationRead(once, "1", "2026-12-03T00:00:00Z")).toBe(once);
  });

  it("marks loaded notices without replacing an earlier read time or the server count", () => {
    const loaded = { ...page(["2"], "after-1", 5), items: [unread("2"), { id: "1", readAt }] };

    expect(markLoadedNotificationsRead(loaded, "2026-12-03T00:00:00Z")).toEqual({
      ...loaded,
      items: [{ id: "2", readAt: "2026-12-03T00:00:00Z" }, { id: "1", readAt }],
    });
  });
});
