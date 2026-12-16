import { ReaderIcon } from "@readmates/design-system";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import type { PlatformAdminClub } from "../model/platform-admin-domain-types";
import { firstHostQuery, useFirstHostActions } from "../queries/first-host-queries";
import { FirstHostPanel } from "../ui/first-host-panel";

export function FirstHostSection({club, owner}: {club: PlatformAdminClub; owner: boolean}) {
  const {clubId, name} = club;
  const assigned = club.firstHostOnboardingState === "ASSIGNED";
  const enabled = club.status === "SETUP_REQUIRED" && !assigned;
  const status = useQuery({...firstHostQuery(clubId), enabled});
  const {review, commit, refresh} = useFirstHostActions(clubId);
  const conflict = commit.error && "status" in commit.error && commit.error.status === 409;
  const notice = commit.isError && <p role="alert">{conflict
    ? "이미 처리되었거나 대상이 바뀌어 변경하지 않았습니다. 최신 상태를 확인하세요."
    : "처리 결과를 최신 상태와 감사 기록에서 확인하세요."}</p>;

  if (!enabled) {
    return <>
      {notice}
      {assigned && commit.variables?.action === "ASSIGN" && (commit.isPending || commit.isSuccess) &&
        <p role="status">첫 호스트를 지정했습니다. 이제 호스트가 첫 모임을 만들 수 있습니다.</p>}
      {!assigned && <p>이 클럽에서는 첫 호스트를 지정할 수 없습니다.</p>}
      <Link className="nr-admin-jump" to={"/admin/audit?clubId=" + encodeURIComponent(clubId)}>
        감사 기록 <ReaderIcon name="next" size={16} />
      </Link>
    </>;
  }
  if (status.isError) {
    return <p role="alert">첫 호스트 상태를 확인하지 못했습니다. {status.data &&
      <>마지막 확인 {new Date(status.data.checkedAt).toLocaleString("ko-KR")}</>}
      <button className="btn" onClick={() => void refresh()}>다시 조회</button></p>;
  }
  if (!status.data || (status.isFetching && !status.isFetchedAfterMount)) {
    return <p role="status">첫 호스트 상태 확인 중…</p>;
  }
  return <>
    {notice}
    <FirstHostPanel key={status.data.version + owner} name={name} status={status.data} owner={owner}
      onReview={review.mutateAsync} onCommit={commit.mutateAsync} onRefresh={() => {commit.reset(); void refresh();}} />
  </>;
}
