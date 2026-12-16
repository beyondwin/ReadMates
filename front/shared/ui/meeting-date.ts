import { formatDateLabel } from "./readmates-display";

export function meetingDate(date: string) {
  const parsed = new Date(date + "T00:00:00Z");
  return Number.isNaN(parsed.valueOf()) ? formatDateLabel(date) :
    new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "short", timeZone: "UTC" }).format(parsed);
}

export function meetingHour(time: string) {
  const hour = Number(time.slice(0, 2));
  const minute = Number(time.slice(3, 5));
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) return time;
  const period = hour < 12 ? "오전" : hour < 18 ? "오후" : "저녁";
  return period + " " + (hour % 12 || 12) + "시" + (minute ? " " + minute + "분" : "");
}

export function meetingDeadline(value: string | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  const format = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul", month: "long", day: "numeric", hour: "numeric", minute: "numeric", hour12: true,
  });
  return format.format(date).replace(/:(\d{2})$/, (_, minutes) => "시" + (Number(minutes) ? " " + Number(minutes) + "분" : ""));
}
