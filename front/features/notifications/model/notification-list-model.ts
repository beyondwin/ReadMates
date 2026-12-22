type ListedNotification = { id: string; readAt: string | null };

type NotificationPage<T extends ListedNotification> = {
  items: T[];
  unreadCount: number;
  nextCursor: string | null;
};

/** Keeps older loaded pages only while they directly follow the refreshed first page. */
export function mergeFirstNotificationPage<T extends ListedNotification>(
  loaded: NotificationPage<T>,
  fresh: NotificationPage<T>,
): NotificationPage<T> {
  const last = fresh.items[fresh.items.length - 1];
  // Without a next cursor the response is the whole inbox, including a denied one.
  if (!last || !fresh.nextCursor) return fresh;

  const boundary = loaded.items.findIndex((item) => item.id === last.id);
  const older = boundary < 0 ? [] : loaded.items.slice(boundary + 1);
  return older.length === 0
    ? fresh
    : { ...fresh, items: [...fresh.items, ...older], nextCursor: loaded.nextCursor };
}

export function appendNotificationPage<T extends ListedNotification>(
  current: NotificationPage<T>,
  requestedCursor: string,
  next: NotificationPage<T>,
): NotificationPage<T> {
  if (current.nextCursor !== requestedCursor) return current;
  return { ...next, items: [...current.items, ...next.items] };
}

export function markNotificationRead<T extends ListedNotification>(
  page: NotificationPage<T>,
  id: string,
  readAt: string,
): NotificationPage<T> {
  if (!page.items.some((item) => item.id === id && item.readAt === null)) return page;
  return {
    ...page,
    items: page.items.map((item) => (item.id === id ? { ...item, readAt } : item)),
    unreadCount: Math.max(0, page.unreadCount - 1),
  };
}

/** The unread count also covers notices that are not loaded, so it stays with the server. */
export function markLoadedNotificationsRead<T extends ListedNotification>(
  page: NotificationPage<T>,
  readAt: string,
): NotificationPage<T> {
  return { ...page, items: page.items.map((item) => (item.readAt === null ? { ...item, readAt } : item)) };
}
