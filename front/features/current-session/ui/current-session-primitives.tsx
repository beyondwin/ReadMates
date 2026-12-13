import { ReaderIcon } from "@readmates/design-system";
import type { CSSProperties } from "react";
import type { SaveScope, SaveState } from "@/features/current-session/ui/current-session-types";
import { getCurrentSessionSaveStatusLabel } from "@/features/current-session/model/current-session-view-model";

export function SaveFeedback({ scope, status }: { scope: SaveScope; status: SaveState }) {
  const label = getCurrentSessionSaveStatusLabel(scope, status);

  return (
    <span
      role="status"
      aria-live="polite"
      className="small"
      style={{
        color: status === "error" ? "var(--danger)" : status === "saved" ? "var(--ok)" : "var(--text-3)",
        minWidth: "88px",
        textAlign: "right",
      }}
    >
      {label}
    </span>
  );
}

export function Icon({
  name,
  size = 14,
  style,
}: {
  name: "arrow-up-right" | "chevron-down" | "mic";
  size?: number;
  style?: CSSProperties;
}) {
  const icons = { "arrow-up-right": "external", "chevron-down": "more", mic: "talk" } as const;
  return <ReaderIcon name={icons[name]} size={size} style={style} />;
}
