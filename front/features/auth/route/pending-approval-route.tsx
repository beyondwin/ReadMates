import { loginPathForReturnTo } from "@/shared/auth/login-return";
import { scopedPublicLinkTarget } from "@/shared/routing/scoped-app-link-target";
import { LogoutButton } from "./logout-button";
import { Navigate, useLocation } from "react-router";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import { AuthRouteLoading } from "@/features/auth/ui/auth-route-loading";
import { PendingApprovalPage } from "@/features/auth/ui/pending-approval-page";

export type PendingApprovalAuthState =
  | { status: "loading" }
  | { status: "ready"; auth: AuthMeResponse }
  | { status: "session_expired"; lastAuth?: AuthMeResponse };

export function PendingApprovalRoute({ state }: { state: PendingApprovalAuthState }) {
  const { pathname, search } = useLocation();
  if (state.status === "loading") {
    return <AuthRouteLoading label="계정 승인 상태를 확인하는 중" />;
  }
  if (state.status === "session_expired") return <Navigate to={loginPathForReturnTo(pathname + search)} replace />;

  const { auth } = state;
  return (
    <PendingApprovalPage
      auth={auth}
      clubName={auth.joinedClubs?.find((club) => club.membershipId === auth.membershipId)?.clubName}
      publicHome={scopedPublicLinkTarget(pathname, "/")}
      publicRecords={scopedPublicLinkTarget(pathname, "/records")}
      logout={<LogoutButton className="nr-settings-logout" />}
    />
  );
}
