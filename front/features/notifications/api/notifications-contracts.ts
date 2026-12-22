import type { PagedResponse } from "@/shared/model/paging";

export type NotificationEventType =
  | "NEXT_BOOK_PUBLISHED"
  | "SESSION_REMINDER_DUE"
  | "FEEDBACK_DOCUMENT_PUBLISHED"
  | "SESSION_RECORD_UPDATED"
  | "REVIEW_PUBLISHED"
  | "AI_GENERATION_READY";

export interface MemberNotification {
  id: string;
  eventType: NotificationEventType;
  title: string;
  body: string;
  deepLinkPath: string;
  contentChanged?: boolean;
  sequence?: "LATEST" | "EARLIER" | null;
  readAt: string | null;
  createdAt: string;
}

export interface MemberNotificationListResponse extends PagedResponse<MemberNotification> {
  unreadCount: number;
}
