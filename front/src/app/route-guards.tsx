import { ReaderAccess } from "@/features/auth/ui/reader-access";
import type { ReactNode } from "react";
import { Link, Navigate, useLocation, useParams } from "react-router";
import { LogoutButton } from "@/features/auth/route/logout-button";
import { ReadmatesRouteLoading } from "@/src/pages/readmates-page";
import { loginPathForReturnTo } from "@/shared/auth/login-return";
import { canUseHostApp, canUseMemberApp } from "@/shared/auth/member-app-access";
import { scopedAppPath } from "@/shared/auth/member-app-loader";
import { canUsePlatformAdmin } from "@/shared/auth/platform-admin-access";
import { useAuth, useAuthActions } from "./auth-state";

export function RequireAuth({ children }: { children: ReactNode }) {
  const state = useAuth();
  const loginPath = useLoginPathForCurrentRoute();

  if (state.status === "loading") return <ReadmatesRouteLoading label="로그인 상태를 확인하는 중" variant="auth" />;
  if (state.status === "session_expired") return <Navigate to={loginPath} replace />;
  if (!state.auth.authenticated) return <Navigate to={loginPath} replace />;

  return <>{children}</>;
}

export function RequirePlatformAdmin({ children }: { children: ReactNode }) {
  const state = useAuth();
  const loginPath = useLoginPathForCurrentRoute();

  if (state.status === "loading") return <ReadmatesRouteLoading label="플랫폼 권한을 확인하는 중" variant="auth" />;
  if (state.status === "session_expired") return <Navigate to={loginPath} replace />;
  if (!state.auth.authenticated) return <Navigate to={loginPath} replace />;
  if (!canUsePlatformAdmin(state.auth)) return <BlockedPlatformAdmin />;

  return <>{children}</>;
}

export function RequireMemberApp({ children }: { children: ReactNode }) {
  const state = useAuth();
  const loginPath = useLoginPathForCurrentRoute();

  if (state.status === "loading") return <ReadmatesRouteLoading label="멤버 화면을 확인하는 중" variant="member" />;
  if (state.status === "session_expired") return <Navigate to={loginPath} replace />;
  if (!state.auth.authenticated) return <Navigate to={loginPath} replace />;
  if (!canUseMemberApp(state.auth)) {
    return <BlockedMemberApp />;
  }

  return <>{children}</>;
}

export const RequireActiveMember = RequireMemberApp;

export function RequireScopedMemberApp({
  allowed,
  children,
}: {
  allowed: boolean;
  children: ReactNode;
}) {
  if (!allowed) {
    return <BlockedMemberApp />;
  }

  return <>{children}</>;
}

export function RequireHost({ children }: { children: ReactNode }) {
  const state = useAuth();
  const { clubSlug } = useParams();
  const loginPath = useLoginPathForCurrentRoute();

  if (state.status === "loading") return <ReadmatesRouteLoading label="호스트 권한을 확인하는 중" variant="host" />;
  if (state.status === "session_expired") return <Navigate to={loginPath} replace />;
  if (!state.auth.authenticated) return <Navigate to={loginPath} replace />;
  if (!canUseHostApp(state.auth)) return <Navigate to={scopedAppPath(clubSlug)} replace />;

  return <>{children}</>;
}

function useLoginPathForCurrentRoute() {
  const location = useLocation();

  return loginPathForReturnTo(`${location.pathname}${location.search}${location.hash}`);
}

function BlockedMemberApp() {
  const { markLoggedOut } = useAuthActions();
  const { clubSlug } = useParams();
  const publicHomePath = clubSlug ? `/clubs/${encodeURIComponent(clubSlug)}` : "/";
  const publicAboutPath = clubSlug ? `/clubs/${encodeURIComponent(clubSlug)}/about` : "/about";

  return (
    <ReaderAccess restricted logout={<LogoutButton className="nr-settings-logout" onLoggedOut={markLoggedOut} />}>
      <h1>멤버 공간에 들어갈 수 없습니다.</h1>
      <p>클럽 소개와 공개 기록은 계속 읽을 수 있어요. 참여하려면 호스트에게 초대를 요청해 주세요.</p>
      <Link to={publicHomePath} className="nr-write">
        공개 홈 <i className="nr-icon nr-next" aria-hidden="true" />
      </Link>
      <Link to={publicAboutPath} className="nr-quiet-link">
        클럽 소개 <i className="nr-icon nr-next" aria-hidden="true" />
      </Link>
    </ReaderAccess>
  );
}

function BlockedPlatformAdmin() {
  return (
    <ReaderAccess restricted>
      <h1>플랫폼 관리 권한이 없습니다.</h1>
      <p>플랫폼 운영 계정으로만 열 수 있어요. 독서모임은 내 클럽에서 확인해 주세요.</p>
      <Link to="/app" className="nr-write">
        내 클럽으로 <i className="nr-icon nr-next" aria-hidden="true" />
      </Link>
      <Link to="/" className="nr-quiet-link">
        공개 홈 <i className="nr-icon nr-next" aria-hidden="true" />
      </Link>
    </ReaderAccess>
  );
}
