import { useQuery } from "@tanstack/react-query";
import { useLoaderData, useParams } from "react-router";
import type { CurrentSessionResponse } from "@/shared/model/current-session-contracts";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import { isReadmatesApiError } from "@/shared/api/errors";
import { canEnterRound } from "../model/round";
import type { Scope } from "../api/round-api";
import { roundQuery, useRoundCommand } from "../queries/round-queries";
import { RoundPage, type RoundLink } from "../ui/round-page";

export function RoundRoute({ Link, host }: { Link: RoundLink; host: boolean }) {
  const { clubSlug, sessionId = "" } = useParams();
  const { current, auth } = useLoaderData() as { auth: AuthMeResponse; current: CurrentSessionResponse };
  const { userId, membershipId } = auth;
  if (!host && auth.authenticated && userId && membershipId && auth.membershipStatus === "ACTIVE" &&
      auth.approvalState === "ACTIVE" && (auth.role === "HOST" || auth.role === "MEMBER") &&
      sessionId && current.currentSession?.sessionId !== sessionId) {
    return <main className="nr-round">
      <h1>지금은 이 모임의 질문 진행이 열려 있지 않아요.</h1>
      <p>모임이 끝나면 호스트가 정리한 기록을 지난 모임에서 볼 수 있어요.</p>
      <Link to="/app/archive">지난 모임 보기</Link>
      <Link className="nr-round-more" to="/app/session/current">이번 모임으로</Link>
    </main>;
  }
  if (!userId || !membershipId || !canEnterRound(auth, current.currentSession, sessionId, host)) {
    return <main className="nr-round"><h1>이 모임의 참여자만 볼 수 있어요.</h1>
      <Link to="/app/session/current">이번 모임으로</Link></main>;
  }
  const scope = { clubSlug, sessionId, userId, membershipId, host };
  return <ConnectedRound key={JSON.stringify(scope)} scope={scope} Link={Link} />;
}

function ConnectedRound({ scope, Link }: { scope: Scope; Link: RoundLink }) {
  const command = useRoundCommand(scope);
  const round = useQuery({ ...roundQuery(scope), enabled: !command.isPending });
  const error = round.error ?? command.error;
  const denied = isReadmatesApiError(error) && [401, 403, 404, 410].includes(error.status);
  const conflict = isReadmatesApiError(error) && error.status === 409;

  if (error || round.isPaused || command.isPaused) {
    return <main className="nr-round">
      <h1 role="alert">{denied ? "이 모임의 진행을 볼 수 없어요." : conflict ? "질문 순서가 바뀌었어요."
        : command.error ? "표시가 반영됐는지 확인해 주세요." : "모임에 다시 연결해 주세요."}</h1>
      {!denied && <button className="nr-write" disabled={round.isFetching} onClick={async () => {
        const result = await round.refetch();
        if (result.isSuccess) command.reset();
      }}>{conflict || command.error ? "최신 순서 보기" : "다시 연결"}</button>}
      <Link className="nr-round-more" to={scope.host ? "/app/host" : "/app/session/current"}>
        {scope.host ? "모임 운영" : "이번 모임으로"}
      </Link>
    </main>;
  }
  if (!round.data) return <main className="nr-round" role="status">질문을 불러오는 중…</main>;
  return <RoundPage round={round.data} Link={Link} host={scope.host} pending={command.isPending}
    send={command.mutateAsync} refresh={() => void round.refetch()} />;
}
