import { useContext } from "react";
import { HostClubName } from "../host-club-name";

export function MeetingHeading({ session, hostName }: {
  session: {sessionNumber:number; bookTitle:string} | null;
  hostName: string;
}) {
  const club = useContext(HostClubName);
  return <>
    <div className="eyebrow">{club && club + " / "}호스트</div>
    <h1 className="h1 editorial rm-host-dashboard-mobile__title">
      {session ? <><span className="rm-sr-only">모임 운영 · </span>{session.sessionNumber}번째 모임</> : "모임 운영"}
    </h1>
    <p className="small">{session ? session.bookTitle : hostName + "님, 새 모임을 열어 주세요."}</p>
  </>;
}
