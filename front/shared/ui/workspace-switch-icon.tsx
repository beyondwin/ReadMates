import { ReaderIcon } from "@readmates/design-system";
export function WorkspaceSwitchIcon({ size = 22, host }: { size?: number; host?: boolean }) {
  return <ReaderIcon name={host ? "book" : "calendar"} size={size} />;
}
