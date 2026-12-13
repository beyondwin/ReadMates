import type { ReactNode } from "react";
import { ReaderPortrait } from "@readmates/design-system";
import { AvatarChip } from "@/shared/ui/avatar-chip";
import type { MemberHomeLinkComponent } from "./member-home-link";
import "./shared-lines.css";

type SharedLine = { authorName: string; avatarKey: string; mine: boolean; text: string };

export function SharedLines({ sessionNumber, state, reviews, editor, Link, retry }: {
  sessionNumber: number;
  state: "pending" | "refreshing" | "denied" | "error" | "ready";
  reviews: SharedLine[];
  editor: ReactNode;
  Link: MemberHomeLinkComponent;
  retry: () => void;
}) {
  const target = "/app/session/current";
  const ready = state === "ready";
  return <section className="nr-lines" aria-labelledby="lines-title">
    <header>
      <ReaderPortrait index={17} />
      <div>
        <h1 id="lines-title">모두의 한줄평</h1>
        <p>{sessionNumber}번째 모임 &nbsp; / &nbsp; 참여자에게 공개</p>
      </div>
      {(ready || state === "refreshing") && editor}
    </header>
    {(state === "pending" || state === "refreshing") && <p role="status">한줄평을 불러오는 중입니다.</p>}
    {state === "error" && <div role="alert">한줄평을 불러오지 못했어요. <button type="button" onClick={retry}>다시 시도</button></div>}
    {state === "denied" && <p role="status">진행 중인 모임에 참여한 독자만 한줄평을 볼 수 있어요.</p>}
    {ready && (reviews.length === 0
      ? <p role="status">아직 함께 읽을 한줄평이 없어요. 이 책을 한 문장으로 남겨 보세요.</p>
      : <ul aria-label="참여자의 한줄평">
        {reviews.map((line, index) => <li key={index}>
          <AvatarChip avatarKey={line.avatarKey} name={line.authorName} label="" />
          <div><strong>{line.authorName}{line.mine && " · 나"}</strong>{line.text}</div>
        </li>)}
      </ul>)}
    <footer>
      {ready && <Link to={target + "?panel=reviews"}>긴 서평 읽기 <i aria-hidden="true" className="nr-icon nr-next" /></Link>}
      <Link to={target}>이번 모임 <i aria-hidden="true" className="nr-icon nr-next" /></Link>
    </footer>
  </section>;
}
