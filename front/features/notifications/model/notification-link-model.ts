import type { ReadmatesReturnState } from "@/shared/routing/readmates-route-state";
import { normalizedClubSlug } from "@/shared/security/club-slug";

export type NotificationEventType =
  | "NEXT_BOOK_PUBLISHED"
  | "SESSION_REMINDER_DUE"
  | "FEEDBACK_DOCUMENT_PUBLISHED"
  | "SESSION_RECORD_UPDATED"
  | "REVIEW_PUBLISHED"
  | "AI_GENERATION_READY";

export type MemberNotificationLinkView = {
  href: string;
  state?: ReadmatesReturnState;
};

export type MemberNotificationLinkInput = {
  eventType: NotificationEventType;
  deepLinkPath: string;
  /** App root of the open inbox: `/clubs/{slug}/app`, or `/app` when the URL names no club. */
  appPath?: string;
};

const AI_DRAFT_PATH = /^(\/clubs\/([^/]+)\/app)\/session\/([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/;

const reflectionState: ReadmatesReturnState = {
  readmatesReturnTo: "/app/notifications",
  readmatesReturnLabel: "지난 모임 회고",
};

export function getMemberNotificationLinkView(input: MemberNotificationLinkInput): MemberNotificationLinkView {
  if (input.eventType === "AI_GENERATION_READY") {
    return aiDraftLinkView(input.deepLinkPath, input.appPath);
  }

  const path = normalizeSafePath(input.deepLinkPath);

  if (!path) {
    return fallback();
  }

  if (isFeedbackReflection(input.eventType, path)) {
    return {
      href: normalizeFeedbackPath(path),
      state: reflectionState,
    };
  }

  if (isSessionReflection(input.eventType, path)) {
    return {
      href: normalizeSessionPath(path),
      state: reflectionState,
    };
  }

  if (input.eventType === "SESSION_RECORD_UPDATED") {
    const record = /^(\/clubs\/[^/]+)?(?:\/app)?\/sessions\/[^/?#]+(?:[?#]|$)/.exec(path);
    if (record) {
      return {
        href: normalizeSessionPath(path),
        state: {
          readmatesReturnTo: `${record[1] ?? ""}/app/notifications`,
          readmatesReturnLabel: "알림 목록",
        },
      };
    }
  }

  if (path.startsWith("/sessions/")) {
    return { href: normalizeSessionPath(path) };
  }

  if (path.startsWith("/notes")) {
    return { href: `/app${path}` };
  }

  return { href: path };
}

/** The server stores a member path for AI drafts, but the draft opens in the host editor. */
function aiDraftLinkView(deepLinkPath: string, appPath = "/app"): MemberNotificationLinkView {
  const [, clubAppPath, clubSlug, sessionId] = AI_DRAFT_PATH.exec(deepLinkPath) ?? [];

  if (!clubAppPath || normalizedClubSlug(clubSlug) !== clubSlug || (appPath !== "/app" && appPath !== clubAppPath)) {
    return fallback();
  }

  return {
    href: `${clubAppPath}/host/sessions/${sessionId}/edit`,
    state: {
      readmatesReturnTo: `${clubAppPath}/notifications`,
      readmatesReturnLabel: "알림 목록",
    },
  };
}

function normalizeSafePath(value: string) {
  if (!value.startsWith("/") || value.startsWith("//")) {
    return null;
  }

  try {
    const url = new URL(value, "https://readmates.local");

    if (url.origin !== "https://readmates.local") {
      return null;
    }

    const path = `${url.pathname}${url.search}${url.hash}`;
    const isAllowed =
      path === "/app" ||
      path.startsWith("/app/") ||
      /^\/clubs\/[^/]+\/app(?:\/|$)/.test(path) ||
      path.startsWith("/sessions/") ||
      path.startsWith("/feedback-documents") ||
      path.startsWith("/notes");

    return isAllowed ? path : null;
  } catch {
    return null;
  }
}

function isFeedbackReflection(eventType: NotificationEventType, path: string) {
  return (
    eventType === "FEEDBACK_DOCUMENT_PUBLISHED" &&
    (path.startsWith("/app/feedback/") ||
      /^\/clubs\/[^/]+\/app\/feedback\//.test(path) ||
      path.startsWith("/feedback-documents"))
  );
}

function isSessionReflection(eventType: NotificationEventType, path: string) {
  return (
    eventType === "FEEDBACK_DOCUMENT_PUBLISHED" &&
    (path.startsWith("/sessions/") || path.startsWith("/app/sessions/") || /^\/clubs\/[^/]+\/app\/sessions\//.test(path))
  );
}

function normalizeSessionPath(path: string) {
  return path.startsWith("/sessions/") ? `/app${path}` : path;
}

function normalizeFeedbackPath(path: string) {
  if (path.startsWith("/feedback-documents")) {
    return "/app/archive?view=report";
  }

  return path;
}

function fallback(): MemberNotificationLinkView {
  return { href: "/app/notifications" };
}
