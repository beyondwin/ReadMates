import { useContext } from "react";
import { HostClubName } from "../host-club-name";

export function MeetingHeading({ session, hostName, hasDraft }: {
  session: {sessionNumber:number; bookTitle:string} | null;
  hostName: string;
  hasDraft?: boolean;
}) {
  const club = useContext(HostClubName);
  return <>
    <div className="eyebrow">{club && club + " / "}호스트</div>
    <h1 className="h1 editorial rm-host-dashboard-mobile__title">
      {session ? <><span className="rm-sr-only">모임 운영 · </span>{session.sessionNumber}번째 모임</> : "모임 운영"}
    </h1>
    <p className="small">{session ? session.bookTitle : hasDraft ? "시작할 모임의 일정을 확인해 주세요." : hostName + "님, 새 모임을 열어 주세요."}</p>
  </>;
}
