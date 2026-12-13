import { formatDateLabel } from "./readmates-display";

export function meetingDate(date: string) {
  const parsed = new Date(date + "T00:00:00Z");
  return Number.isNaN(parsed.valueOf()) ? formatDateLabel(date) :
    new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "short", timeZone: "UTC" }).format(parsed);
}
