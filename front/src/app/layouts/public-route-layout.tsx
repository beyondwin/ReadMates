import { resetReadmatesNavigationScroll } from "@/src/app/route-continuity";
import { useEffect } from "react";
import { Outlet, useLocation } from "react-router";
import { Link } from "@/src/app/router-link";
import { PublicUrlPolicyHead } from "@/features/public/ui/public-url-policy-head";
import { useQuery } from "@tanstack/react-query";
import { publicClubQuery } from "@/features/public/queries/public-queries";
import { usePublicReader } from "@/features/public/model/public-reader";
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

function RecordClubLabel({ slug }: { slug: string }) {
  const { data } = useQuery({ ...publicClubQuery(slug), enabled: false });
  return <>{data?.clubName ?? "클럽 소개"}</>;
}

export function PublicRouteLayout() {
  const location = useLocation();
  const basePath = publicBasePath(location.pathname);

  const path = location.pathname.slice(basePath.length).replace(/\/$/, "");
  const home = !["/about", "/records"].includes(path) && !path.startsWith("/sessions/");
  const authPage = path === "/login" || path.startsWith("/reset-password/");
  const { appHref, clubSlug, signedIn, status } = usePublicReader(basePath);
  const back = path.startsWith("/sessions/") ? "/records" : path === "/records" ? "/about" : "";
  const app = basePath + "/app";
  const login = basePath ? `/login?returnTo=${encodeURIComponent(app)}` : "/login";

  return (
    <div className="public-shell m-app nr-reader nr-public">
      <PublicUrlPolicyHead path={location.pathname} />
      <header className="nr-header">
        {home ? (
          path ? <Link to="/" aria-label={authPage ? "뒤로" : "공개 홈"}><img src="/assets/reader/logo.svg" alt="ReadMates" /></Link>
            : <img src="/assets/reader/logo.svg" alt="ReadMates" />
        ) : (
          <Link to={basePath + back || "/"} aria-label="뒤로">
            <i aria-hidden="true" className="nr-icon nr-prev" />
            {back === "/records" ? "공개 기록" : back ? <RecordClubLabel slug={clubSlug} /> : "클럽 둘러보기"}
          </Link>
        )}
        {!authPage && (
          <Link to={signedIn ? (basePath && status ? appHref : "/app") : login}>
            {signedIn ? (status === "ACTIVE" ? "멤버 화면" : "내 클럽") : "로그인"}
          </Link>
        )}
      </header>
      <div className="rm-route-stage">
        <RouteOutlet />
      </div>
    </div>
  );
}
