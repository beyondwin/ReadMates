import { resetReadmatesNavigationScroll } from "@/src/app/route-continuity";
import { useEffect } from "react";
import { Outlet, useLocation } from "react-router";
import { Link } from "@/src/app/router-link";
import { PublicUrlPolicyHead } from "@/features/public/ui/public-url-policy-head";
import { useAuth } from "@/src/app/auth-state";
function RouteOutlet() {
  const location = useLocation();

  useEffect(() => {
    resetReadmatesNavigationScroll();
  }, [location.pathname, location.search]);

  return (
    <div key={location.pathname} className="rm-route-reveal">
      <Outlet />
    </div>
  );
}

function publicBasePath(pathname: string) {
  const match = /^\/clubs\/([^/]+)/.exec(pathname);
  return match ? `/clubs/${encodeURIComponent(match[1])}` : "";
}

export function PublicRouteLayout() {
  const state = useAuth();
  const location = useLocation();
  const authenticated = state.status === "ready" ? state.auth.authenticated : undefined;
  const basePath = publicBasePath(location.pathname);

  const path = location.pathname.slice(basePath.length).replace(/\/$/, "");
  const home = !path;
  const authPage = path === "/login" || /^\/(invite|reset-password)\//.test(path);
  const back = path.startsWith("/sessions/") ? "/records" : path === "/records" ? "/about" : "";
  const app = basePath + "/app";
  const login = basePath ? `/login?returnTo=${encodeURIComponent(app)}` : "/login";

  return (
    <div className="public-shell m-app nr-reader nr-public">
      <PublicUrlPolicyHead path={location.pathname} />
      <header className="nr-header">
        {home ? (
          <img src="/assets/reader/logo.svg" alt="ReadMates" />
        ) : (
          <Link to={basePath + back || "/"} aria-label="뒤로">
            <i aria-hidden="true" className="nr-icon nr-prev" />
            {back === "/records" ? "공개 기록" : back ? "클럽 소개" : authPage ? "홈" : "클럽 둘러보기"}
          </Link>
        )}
        {authPage ? (
          <img src="/assets/reader/logo.svg" alt="ReadMates" />
        ) : (
          <Link to={authenticated ? app : login}>{authenticated ? "멤버 화면" : "로그인"}</Link>
        )}
      </header>
      <div className="rm-route-stage">
        <RouteOutlet />
      </div>
    </div>
  );
}
