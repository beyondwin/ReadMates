import { ReaderIcon } from "@readmates/design-system";
import type { JSX } from "react";

export function RecentReadingChevron(
  { className }: { className?: string },
): JSX.Element {
  return <ReaderIcon className={["rm-recent-reading-chevron", className].filter(Boolean).join(" ")} name="next" size={16} />;
}
