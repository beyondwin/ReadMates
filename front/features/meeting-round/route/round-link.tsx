import { useQuery } from "@tanstack/react-query";
import { ReaderIcon } from "@readmates/design-system";
import type { RoundLink as LinkType } from "../ui/round-page";
import type { Scope } from "../api/round-api";
import { roundQuery } from "../queries/round-queries";
import "../ui/round.css";

export function RoundLink({ scope, board, Link }: { scope: Scope; board: boolean; Link: LinkType }) {
  const status = useQuery(roundQuery(scope));
  if (status.isError || status.isPaused || status.data?.phase !== "LIVE") return null;
  return <Link className="nr-join-round" to={"/app/sessions/" + encodeURIComponent(scope.sessionId) + "/round"}>
    {board ? "지금 질문으로" : "지금 나누는 질문"} <ReaderIcon name="next" size={18} />
  </Link>;
}
