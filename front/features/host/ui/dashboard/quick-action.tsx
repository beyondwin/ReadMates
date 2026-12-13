import { ReaderIcon } from "@readmates/design-system";
import type { CSSProperties } from "react";
import type { ReadmatesReturnState, ReadmatesReturnTarget } from "@/shared/routing/readmates-route-state";
import type { HostDashboardLinkComponent, QuickActionIcon } from "./types";

export function QuickAction({
  icon,
  label,
  href,
  unavailableReason,
  disabledStatusLabel,
  index,
  LinkComponent,
  hostDashboardReturnTarget,
  readmatesReturnState,
}: {
  icon: QuickActionIcon;
  label: string;
  href: string | null;
  unavailableReason: string;
  disabledStatusLabel: string;
  index: number;
  LinkComponent: HostDashboardLinkComponent;
  hostDashboardReturnTarget: ReadmatesReturnTarget;
  readmatesReturnState: (target: ReadmatesReturnTarget) => ReadmatesReturnState;
}) {
  const style = {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    width: "100%",
    padding: "12px 14px",
    borderRadius: "6px",
    textAlign: "left" as const,
    borderTop: index > 0 ? "1px solid var(--line-soft)" : "none",
  };

  if (href) {
    return (
      <LinkComponent to={href} state={readmatesReturnState(hostDashboardReturnTarget)} style={style}>
        <Icon name={icon} size={14} style={{ color: "var(--text-3)" }} />
        <span className="small rm-host-quick-action__copy" style={{ flex: 1, color: "var(--text)" }}>
          {label}
        </span>
        <Icon name="arrow-right" size={13} style={{ color: "var(--text-4)" }} />
      </LinkComponent>
    );
  }

  return (
    <button
      type="button"
      disabled
      aria-label={`${label} ${disabledStatusLabel}: ${unavailableReason}`}
      style={{
        ...style,
        color: "var(--text-3)",
        cursor: "not-allowed",
      }}
    >
      <Icon name={icon} size={14} style={{ color: "var(--text-4)" }} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span className="small rm-host-quick-action__copy" style={{ display: "block", color: "var(--text)" }}>
          {label}
        </span>
        <span className="small" style={{ display: "block", marginTop: 2, color: "var(--text-3)" }}>
          {unavailableReason}
        </span>
      </span>
      <span className="badge">{disabledStatusLabel}</span>
    </button>
  );
}

function Icon({
  name,
  size = 16,
  style,
}: {
  name: QuickActionIcon | "arrow-right";
  size?: number;
  style?: CSSProperties;
}) {
  const icons = { "arrow-right": "next", edit: "pen", check: "tick", notes: "list" } as const;
  return <ReaderIcon name={icons[name]} size={size} style={style} />;
}
