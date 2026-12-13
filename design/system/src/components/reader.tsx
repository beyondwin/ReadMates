import type { CSSProperties, ReactNode } from "react";
import { ink } from "./reader-ink";

export type ReaderIconName = keyof typeof ink | "previous" | "external";
export const readerIconNames: readonly ReaderIconName[] = [...Object.keys(ink) as (keyof typeof ink)[], "previous", "external"];

export function ReaderIcon({name, size = 20, className, style}: {
  name: ReaderIconName;
  size?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const direction = name === "previous" ? "translate(24) scale(-1 1)" : name === "external" ? "rotate(-45 12 12)" : undefined;
  return (
    <svg data-reader-icon={name} className={className} width={size} height={size} style={style}
      viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path fill="currentColor" stroke="none" fillRule="evenodd" transform={direction}
        d={ink[name === "previous" || name === "external" ? "next" : name]} />
    </svg>
  );
}

export function ReaderAction({icon, children, detail, end = "next"}: {
  icon?: ReaderIconName;
  children: ReactNode;
  detail?: ReactNode;
  end?: ReaderIconName | null;
}) {
  return <span className="rm-reader-action">
    {icon && <ReaderIcon name={icon} />}
    <span>{children}</span>
    {detail != null && <small>{detail}</small>}
    {end && <ReaderIcon name={end} size={17} />}
  </span>;
}

// An illustration for this page, never a persistent member identifier.
export function ReaderPortrait({ index, className = "" }: { index: number; className?: string }) {
  return <span className={("rm-reader-portrait " + className).trim()} aria-hidden="true"
    style={{ backgroundPosition: `${(index % 3) * 50}% ${index % 6 < 3 ? "0%" : "100%"}` }} />;
}
