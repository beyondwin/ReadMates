import type { ReactNode } from "react";
import { Link } from "@/features/auth/ui/auth-link";
import { ReaderAccess } from "./reader-access";
import type { AuthMeView } from "@/features/auth/model/auth-model";

function blockedStateBody({ membershipStatus }: AuthMeView) {
  if (membershipStatus === "INVITED") {
    return "초대 메일의 링크를 열고 초대받은 Google 계정으로 수락해 주세요.";
  }
  if (membershipStatus === "LEFT") {
    return "이 클럽에서 탈퇴했어요. 다시 참여하려면 호스트의 새 초대가 필요해요.";
  }
  if (membershipStatus !== "INACTIVE") {
    return "참여할 계정을 확인해 주세요. 초대를 받았다면 메시지에 담긴 링크를 열어 주세요.";
  }
  return "호스트가 이 멤버십을 비활성 상태로 전환했습니다. 공개 기록은 계속 읽을 수 있지만 멤버 앱은 열리지 않습니다.";
}

type ApprovalProps = {
  auth: AuthMeView;
  clubName?: string;
  logout?: ReactNode;
  publicHome: string;
  publicRecords: string;
};

export function PendingApprovalPage({ auth, logout, clubName, publicHome, publicRecords }: ApprovalProps) {
  const { membershipStatus, approvalState } = auth;
  const suspended = approvalState === "SUSPENDED" || membershipStatus === "SUSPENDED";
  const active = approvalState === "ACTIVE" && membershipStatus === "ACTIVE";
  const viewer = approvalState === "VIEWER" || membershipStatus === "VIEWER";
  const arrow = <i className="nr-icon nr-next" aria-hidden="true" />;

  if (suspended) {
    return (
      <ReaderAccess restricted logout={logout}>
        {clubName && <p className="eyebrow">{clubName}</p>}
        <h1>활동이 정지됐어요.</h1>
        <p>자세한 내용은 클럽 호스트에게 문의해 주세요.</p>
        <a href="/app" className="nr-write">내 클럽 {arrow}</a>
      </ReaderAccess>
    );
  }

  if (active) {
    return (
      <ReaderAccess logout={logout}>
        <p className="eyebrow">{clubName && <>{clubName} · </>}승인 완료</p>
        <h1>이미 멤버 공간이 열려 있습니다.</h1>
        <p>이번 모임에 참석 여부를 알리고 질문을 남겨 보세요.</p>
        <Link to="/app" className="nr-write">멤버 홈으로 {arrow}</Link>
        <Link to="/app/session/current" className="nr-quiet-link">이번 모임 보기 {arrow}</Link>
      </ReaderAccess>
    );
  }

  return (
    <ReaderAccess restricted={!viewer} logout={logout}>
      {viewer ? (
        <>
          {clubName && <p className="eyebrow">{clubName}</p>}
          <h1>승인 전에도 둘러볼 수 있어요.</h1>
          <p>모임 기록을 먼저 읽어 보세요. 호스트가 승인하면 직접 글을 남길 수 있어요.</p>
          <Link to="/app" className="nr-write">승인 전 둘러보기 {arrow}</Link>
        </>
      ) : (
        <>
          <p className="eyebrow">{clubName && <>{clubName} · </>}승인 필요</p>
          <h1>이 계정은 멤버 공간에 들어갈 수 없는 상태입니다.</h1>
          <p>{blockedStateBody(auth)}</p>
          <Link to={publicRecords} className="nr-write">공개 기록 보기 {arrow}</Link>
          <Link to={publicHome} className="nr-quiet-link">공개 홈으로 {arrow}</Link>
        </>
      )}
      <div>
        <Link className="nr-check-approval" to="/app/pending" reloadDocument>승인 상태 다시 확인</Link>
      </div>
      <details className="nr-approval-details">
        <summary>계정과 승인 정보</summary>
        <p><span>{auth.email ?? "Google 계정"}</span> · <span>{viewer ? "승인 대기" : "접근 보류"}</span></p>
        {viewer && <p>초대 링크를 받았다면 해당 링크에서 같은 Google 계정으로 수락해 주세요.</p>}
      </details>
    </ReaderAccess>
  );
}
