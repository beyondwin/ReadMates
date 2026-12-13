import { ReaderIcon } from "@readmates/design-system";

import type { ComponentType, ReactNode } from "react";
import { useLocation } from "react-router";
import {
  READMATES_MOBILE_TAB_LABELS,
  READMATES_PRIMARY_NAV_LABELS,
} from "./readmates-copy";

export type MobileTabBarVariant = "member" | "host";

type AppLinkProps = {
  to: string;
  state?: unknown;
  className?: string;
  children: ReactNode;
  "aria-current"?: "page";
};

export type AppLinkComponent = ComponentType<AppLinkProps>;

type MobileTabBarProps = {
  variant: MobileTabBarVariant;
  currentSessionId?: string | null | undefined;
  currentSessionStatus?: "ready" | "loading" | "error" | "retrying";
  onRetryCurrentSession?: () => void;
  appBasePath?: string;
  LinkComponent?: AppLinkComponent;
};

export type TabIconName =
  | "home"
  | "session"
  | "notes"
  | "archive"
  | "notifications"
  | "me"
  | "host"
  | "edit"
  | "notify"
  | "invite"
  | "approve";

type TabLink = {
  key: string;
  href: string | null;
  label: string;
  pendingLabel?: string;
  pendingAriaLabel?: string;
  retry?: {
    onRetry: () => void;
    pending: boolean;
  };
  icon: TabIconName;
  state?: { readmatesWorkspace: "host" | "member" };
  current: (pathname: string) => boolean;
};

function DefaultLink({ to, state: _state, children, ...props }: AppLinkProps) {
  void _state;

  return (
    <a {...props} href={to}>
      {children}
    </a>
  );
}

const memberTabs: TabLink[] = [
  {
    key: "home",
    href: "/app",
    label: READMATES_PRIMARY_NAV_LABELS.member.today,
    icon: "home",
    current: (pathname) =>
      pathname === "/app",
  },
  {
    key: "current",
    href: "/app/session/current",
    label: READMATES_PRIMARY_NAV_LABELS.member.current,
    icon: "session",
    current: (pathname) => pathname === "/app/session" || pathname.startsWith("/app/session/"),
  },
  {
    key: "notes",
    href: "/app/notes",
    label: READMATES_PRIMARY_NAV_LABELS.member.notes,
    icon: "notes",
    current: (pathname) => pathname === "/app/notes",
  },
  {
    key: "archive",
    href: "/app/archive",
    label: READMATES_PRIMARY_NAV_LABELS.member.records,
    icon: "archive",
    current: (pathname) =>
      pathname.startsWith("/app/archive") || pathname.startsWith("/app/sessions/") || pathname.startsWith("/app/feedback/"),
  },
  {
    key: "me",
    href: "/app/me",
    label: READMATES_PRIMARY_NAV_LABELS.member.mySpace,
    icon: "me",
    current: (pathname) => pathname.startsWith("/app/me") || pathname.startsWith("/app/notifications"),
  },
];

function prefixedAppPath(appBasePath: string, path: string) {
  return appBasePath ? `${appBasePath}${path === "/app" ? "" : path.replace(/^\/app/, "")}` : path;
}

function appPathname(pathname: string) {
  return pathname.replace(/^\/clubs\/[^/]+(?=\/app(?:\/|$))/, "");
}

function scopedTabs(tabs: TabLink[], appBasePath: string): TabLink[] {
  return tabs.map((tab) => ({
    ...tab,
    href: tab.href ? prefixedAppPath(appBasePath, tab.href) : tab.href,
  }));
}

function hostTabs({
  currentSessionId,
  currentSessionStatus,
  onRetryCurrentSession,
}: {
  currentSessionId?: string | null;
  currentSessionStatus: "ready" | "loading" | "error" | "retrying";
  onRetryCurrentSession?: () => void;
}): TabLink[] {
  const editHref =
    currentSessionStatus !== "ready"
      ? null
      : currentSessionId
          ? `/app/host/sessions/${currentSessionId}/edit`
          : "/app/host/sessions/new";
  const retry =
    onRetryCurrentSession && (currentSessionStatus === "error" || currentSessionStatus === "retrying")
      ? {
          onRetry: onRetryCurrentSession,
          pending: currentSessionStatus === "retrying",
        }
      : undefined;

  return [
    {
      key: "host",
      href: "/app/host",
      label: READMATES_MOBILE_TAB_LABELS.hostToday,
      icon: "host",
      current: (pathname) => pathname === "/app/host" || pathname === "/app/host/notifications",
    },
    {
      key: "host-edit",
      href: editHref,
      label: READMATES_MOBILE_TAB_LABELS.hostSession,
      pendingLabel:
        currentSessionStatus === "error"
          ? "다시 확인"
          : currentSessionStatus === "ready"
            ? undefined
            : READMATES_MOBILE_TAB_LABELS.hostSessionPending,
      pendingAriaLabel:
        currentSessionStatus === "error"
          ? "모임 다시 확인"
          : currentSessionStatus === "retrying"
            ? "모임 다시 확인 중"
            : "모임 불러오는 중",
      retry,
      icon: "edit",
      current: (pathname) => pathname === "/app/host/sessions/new" || /^\/app\/host\/sessions\/[^/]+\/edit$/.test(pathname),
    },
    {
      key: "host-members",
      href: "/app/host/members",
      label: READMATES_MOBILE_TAB_LABELS.hostMembers,
      icon: "approve",
      current: (pathname) => pathname === "/app/host/members" || pathname === "/app/host/invitations",
    },
    {
      key: "host-records",
      href: "/app/host/sessions",
      label: READMATES_MOBILE_TAB_LABELS.hostRecords,
      icon: "archive",
      current: (pathname) =>
        pathname === "/app/host/sessions" ||
        /^\/app\/host\/sessions\/[^/]+\/(?:closing|feedback-document)$/.test(pathname),
    },
  ];
}

const tabIcons = {
  home: "talk", session: "book", notes: "underline", archive: "library", notifications: "bell",
  me: "person", host: "calendar", edit: "pen", notify: "letter", invite: "plus", approve: "people",
} as const;

export function TabIcon({ name }: { name: TabIconName }) {
  return <ReaderIcon name={tabIcons[name]} size={24} />;
}

export function MobileTabBar({
  variant,
  currentSessionId,
  currentSessionStatus,
  onRetryCurrentSession,
  appBasePath = "",
  LinkComponent = DefaultLink,
}: MobileTabBarProps) {
  const pathname = useLocation().pathname;
  const appPath = appPathname(pathname);
  const resolvedCurrentSessionStatus =
    currentSessionStatus ?? (currentSessionId === undefined ? "loading" : "ready");
  const tabs = scopedTabs(
    variant === "host"
      ? hostTabs({
          currentSessionId,
          currentSessionStatus: resolvedCurrentSessionStatus,
          onRetryCurrentSession,
        })
      : memberTabs,
    appBasePath,
  );

  return (
    <nav
      className="m-tabbar"
      data-variant={variant}
      aria-label="앱 탭"
      style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
    >
      {tabs.map((tab) =>
        tab.href ? (
          <LinkComponent
            key={tab.key}
            to={tab.href}
            state={tab.state}
            className="m-tab"
            aria-current={tab.current(appPath) ? "page" : undefined}
          >
            <TabIcon name={tab.icon} />
            <span className="m-tab-label">{tab.label}</span>
          </LinkComponent>
        ) : tab.retry ? (
          <button
            key={tab.key}
            type="button"
            className="m-tab is-pending"
            aria-current={tab.current(appPath) ? "page" : undefined}
            aria-label={tab.pendingAriaLabel}
            disabled={tab.retry.pending}
            onClick={tab.retry.onRetry}
          >
            <TabIcon name={tab.icon} />
            <span className="m-tab-label" aria-hidden="true">
              {tab.pendingLabel ?? tab.label}
            </span>
          </button>
        ) : (
          <span
            key={tab.key}
            className="m-tab is-pending"
            aria-disabled="true"
            aria-current={tab.current(appPath) ? "page" : undefined}
            aria-label={tab.pendingAriaLabel ?? `${tab.label} 불러오는 중`}
          >
            <TabIcon name={tab.icon} />
            <span className="m-tab-label" aria-hidden="true">
              {tab.pendingLabel ?? tab.label}
            </span>
            <span className="rm-sr-only">{tab.pendingAriaLabel ?? `${tab.label} 불러오는 중`}</span>
          </span>
        ),
      )}
    </nav>
  );
}
