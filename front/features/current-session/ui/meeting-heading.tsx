import { type ReactNode, useContext } from "react";
import { ReaderClubName } from "@/shared/ui/reader-club";
import { SessionTimingIdentity } from "@/shared/ui/session-identity";
import { formatDateLabel } from "@/shared/ui/readmates-display";
import type { CurrentSession } from "./current-session-types";
import "./meeting-heading.css";

type Meeting = Pick<CurrentSession, "bookTitle" | "bookAuthor" | "sessionNumber" | "date" | "startTime" | "endTime">;

function meetingDate(date: string) {
  const parsed = new Date(date + "T00:00:00Z");
  return Number.isNaN(parsed.valueOf()) ? formatDateLabel(date) :
    new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "short", timeZone: "UTC" }).format(parsed);
}

export function MeetingHeading({ session, guest = false, children }: { session: Meeting; guest?: boolean; children?: ReactNode }) {
  const club = useContext(ReaderClubName);
  return (
    <header className="nr-occasion">
      <div>
        <h1>{session.bookTitle}</h1>
        <p>{session.bookAuthor}</p>
      </div>
      <span className="nr-book-fish" aria-hidden="true" />
      <div className="nr-datebox">
        <small>{club && <>{club} &nbsp; · &nbsp; </>}{session.sessionNumber}번째 모임{guest && " · 게스트"}</small>
        <strong>
          <time dateTime={session.date}>{meetingDate(session.date)}</time>
          {" · "}{session.startTime.slice(0, 5)}–{session.endTime.slice(0, 5)}
        </strong>
        {children}
        {!guest && (
          <div className="rm-sr-only">
            <SessionTimingIdentity sessionNumber={session.sessionNumber} date={session.date} phaseLabel="이번 모임" />
          </div>
        )}
      </div>
    </header>
  );
}
