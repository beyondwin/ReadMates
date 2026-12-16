import { readerSection } from "@/shared/routing/reader-section";
import { clubEntryPath } from "@/shared/routing/scoped-app-link-target";
import { ReaderClubCadence } from "@/shared/ui/reader-club";
import { READING_SAI_CADENCE } from "@/features/public/model/public-copy";
import { BASELINE_PUBLIC_CLUB_SLUG } from "@/features/public/model/public-url-policy";
import { ReaderIcon } from "@readmates/design-system";
import { purgeAigenDrafts } from "@/features/host/aigen/storage/aigen-draft-storage";
import { HostClubName, HostMembershipId } from "@/features/host/ui/host-club-name";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Outlet, useLocation, useNavigate } from "react-router";
import { logout } from "@/features/auth/api/auth-api";
import { SessionExpiryRecovery } from "@/features/auth/ui/session-expiry-recovery";
import { usableJoinedClubs } from "@/features/club-selection/model/club-entry";
import { AccountMenuController } from "@/features/auth/route/account-menu-controller";
import { GuestNavigationLink } from "@/features/guest-browse/ui/guest-navigation-dialog";
import type { ClubAppAudience } from "@/features/guest-browse/model/club-app-audience";
import { guestNavigationCapability } from "@/features/guest-browse/model/club-app-audience";
import {
  fetchGuestArchive,
  fetchGuestArchiveDetail,
  fetchGuestRecentRecords,
  fetchGuestBrowseShell,
  fetchGuestCurrentSession,
  fetchGuestNoteFeed,
  fetchGuestNoteSessions,
  fetchGuestUpcomingSessions,
  type GuestBrowsePage,
} from "@/features/guest-browse/api/guest-browse-api";
import { hostCurrentSessionQuery } from "@/features/host/queries/host-session-queries";
import { useAuth, useAuthActions } from "@/src/app/auth-state";
import {
  archiveReportReturnTarget,
  archiveSessionsReturnTarget,
  publicRecordsReturnTarget,
  readPublicReadmatesReturnTarget,
  readReadmatesReturnTarget,
  readReadmatesWorkspaceState,
  readmatesReturnState,
  readStoredReadmatesMobileWorkspace,
  rememberReadmatesMobileWorkspace,
  resetReadmatesNavigationScroll,
  type ReadmatesMobileWorkspace,
} from "@/src/app/route-continuity";
import { Link } from "@/src/app/router-link";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import { canUseHostApp } from "@/shared/auth/member-app-access";
import { loginPathForReturnTo } from "@/shared/auth/login-return";
import { MobileHeader } from "@/shared/ui/mobile-header";
import { MobileTabBar } from "@/shared/ui/mobile-tab-bar";

import { TopNav } from "@/shared/ui/top-nav";

const readmatesNavigationContinuity = {
  archiveReportReturnTarget,
  archiveSessionsReturnTarget,
  publicRecordsReturnTarget,
  readPublicReadmatesReturnTarget,
  readReadmatesReturnTarget,
  readmatesReturnState,
};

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

function appPathname(pathname: string) {
  return pathname.replace(/^\/clubs\/[^/]+(?=\/app(?:\/|$))/, "");
}

function appBasePath(pathname: string) {
  const match = /^\/clubs\/([^/]+)\/app(?:\/|$)/.exec(pathname);
  return match ? `/clubs/${encodeURIComponent(match[1])}/app` : "";
}

function appClubSlug(pathname: string) {
  const match = /^\/clubs\/([^/]+)\/app(?:\/|$)/.exec(pathname);
  return match ? decodeURIComponent(match[1]) : null;
}

type GuestContinuationTarget = {
  pathname: string;
  search: string;
  hash: string;
  href: string;
};

function normalizedGuestContinuationTarget(pathname: string, search: string, hash: string): GuestContinuationTarget {
  const url = new URL(`${pathname}${search}${hash}`, "https://readmates.local");
  return {
    pathname: url.pathname,
    search: url.search,
    hash: url.hash,
    href: `${url.pathname}${url.search}${url.hash}`,
  };
}

function guestPageFromSearch(search: string): GuestBrowsePage | undefined {
  const params = new URLSearchParams(search);
  const cursor = params.get("cursor");
  const rawLimit = params.get("limit");
  const limit = rawLimit === null ? undefined : Number(rawLimit);

  return cursor || limit !== undefined ? { cursor, limit } : undefined;
}

async function verifyGuestReadableRoute(clubSlug: string, target: GuestContinuationTarget) {
  await fetchGuestBrowseShell(clubSlug);
  const path = appPathname(target.pathname);
  const page = guestPageFromSearch(target.search);

  if (path === "/app") {
    await Promise.all([
      fetchGuestCurrentSession(clubSlug),
      fetchGuestUpcomingSessions(clubSlug, page),
      fetchGuestRecentRecords(clubSlug),
    ]);
    return;
  }
  if (path === "/app/session/current") {
    await fetchGuestCurrentSession(clubSlug);
    return;
  }
  if (path === "/app/notes") {
    const sessionId = new URLSearchParams(target.search).get("sessionId");
    await Promise.all([
      fetchGuestNoteSessions(clubSlug, page),
      fetchGuestNoteFeed(clubSlug, { ...page, sessionId }),
      ...(sessionId ? [fetchGuestArchiveDetail(clubSlug, sessionId)] : []),
    ]);
    return;
  }
  if (path === "/app/archive") {
    await fetchGuestArchive(clubSlug, page);
    return;
  }

  const detailMatch = /^\/app\/sessions\/([^/]+)$/.exec(path);
  if (detailMatch) {
    await fetchGuestArchiveDetail(clubSlug, decodeURIComponent(detailMatch[1]));
    return;
  }

  throw new Error("Guest continuation route is not verifiable.");
}

function clubSwitcherTargetPath({
  clubSlug,
  appPath,
  canOpenHostPath,
}: {
  clubSlug: string;
  appPath: string;
  canOpenHostPath: boolean;
}) {
  // Resource IDs, filters and drafts belong to the previous club.
  const reusable = ["/app", "/app/archive", "/app/notes", "/app/me", "/app/session/current", "/app/notifications"];
  const nextAppPath =
    appPath === "/app/host" && canOpenHostPath ? appPath : reusable.includes(appPath) ? appPath : "/app";
  return `/clubs/${encodeURIComponent(clubSlug)}${nextAppPath}`;
}

const wideNavigation = "(min-width: 1160px)";

function subscribeNavigationWidth(notify: () => void, media = wideNavigation) {
  const query = window.matchMedia?.(media);
  query?.addEventListener?.("change", notify);
  return () => query?.removeEventListener?.("change", notify);
}

const mobileNavigation = "(max-width: 768px)";
function subscribeMobile(notify: () => void) {
  return subscribeNavigationWidth(notify, mobileNavigation);
}

function ClubSwitcher({
  auth,
  currentClubSlug,
  appPath,
}: {
  auth: AuthMeResponse | null;
  currentClubSlug: string | null;
  appPath: string;
}) {
  const navigate = useNavigate();
  const clubs = usableJoinedClubs(auth?.joinedClubs ?? []);

  const club = clubs.find((item) => item.clubSlug === currentClubSlug);
  if (clubs.length < 2) {
    return club ? (
      <div className="club-switcher">
        <span>{club.clubName}</span>
      </div>
    ) : null;
  }

  return (
    <div className="club-switcher" aria-live="polite">
      <label className="rm-sr-only" htmlFor="club-switcher-select">
        클럽
      </label>
      <span aria-hidden="true" className="club-switcher__current">{club?.clubName ?? "클럽 선택"}</span>
      <select
        id="club-switcher-select"
        aria-label="클럽 전환"
        className="club-switcher__select"
        value={currentClubSlug ?? ""}
        onChange={(event) => {
          const nextSlug = event.currentTarget.value;
          if (!nextSlug || nextSlug === currentClubSlug) {
            return;
          }
          const nextClub = clubs.find((club) => club.clubSlug === nextSlug);
          if (nextClub?.status === "SUSPENDED") {
            navigate(clubEntryPath(nextSlug, nextClub.status));
            return;
          }
          navigate(
            clubSwitcherTargetPath({
              clubSlug: nextSlug,
              appPath,
              canOpenHostPath: nextClub?.role === "HOST" && nextClub.status === "ACTIVE",
            }),
          );
        }}
      >
        {!currentClubSlug ? <option value="">클럽 선택</option> : null}
        {clubs.map((club) => (
          <option key={club.membershipId} value={club.clubSlug}>
            {club.clubName} ·{" "}
            {club.status === "SUSPENDED"
              ? "활동 정지"
              : club.status === "VIEWER"
                ? "열람"
                : club.role === "HOST"
                  ? "호스트"
                  : "멤버"}
          </option>
        ))}
      </select>
    </div>
  );
}

export function AppRouteLayout({
  scopedAuth,
  guestClubName,
  audience,
}: {
  scopedAuth?: AuthMeResponse;
  guestClubName?: string;
  audience?: ClubAppAudience;
} = {}) {
  const state = useAuth();
  const { markLoggedOut } = useAuthActions();
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const pathname = location.pathname;
  const appPath = appPathname(pathname);
  const guestTarget = useMemo(
    () => normalizedGuestContinuationTarget(location.pathname, location.search, location.hash),
    [location.hash, location.pathname, location.search],
  );
  const returnTo = guestTarget.href;
  const basePath = appBasePath(pathname);
  const clubSlug = appClubSlug(pathname);
  const cadence = clubSlug === BASELINE_PUBLIC_CLUB_SLUG ? READING_SAI_CADENCE : undefined;
  const auth = clubSlug ? (scopedAuth ?? null) : state.status === "ready" ? state.auth : null;
  const clubName = guestClubName ?? auth?.joinedClubs?.find((club) => club.clubSlug === clubSlug)?.clubName;
  const isGuestAudience = audience === "GUEST";
  useEffect(() => {
    if (auth?.authenticated && auth.userId) {
      if (auth.joinedClubs) {
        const hosts = auth.joinedClubs.filter((club) => club.status === "ACTIVE" && club.role === "HOST");
        purgeAigenDrafts(undefined, new Set(hosts.map((club) => club.membershipId)));
      }
      const available = new Set(
        auth.joinedClubs?.filter((club) => club.status === "ACTIVE").map((club) => club.clubSlug),
      );
      queryClient.removeQueries({
        queryKey: ["preparation"],
        predicate: (query) =>
          query.queryKey[1] !== auth.userId ||
          (auth.joinedClubs !== undefined && !available.has(String(query.queryKey[2]))) ||
          (query.queryKey[2] === clubSlug && auth.membershipStatus !== "ACTIVE"),
      });
    } else if (isGuestAudience) {
      queryClient.removeQueries({ queryKey: ["preparation"] });
    }
  }, [auth, clubSlug, isGuestAudience, queryClient]);
  const AppLinkComponent = isGuestAudience ? GuestNavigationLink : Link;
  const isHostWorkspace = appPath.startsWith("/app/host");
  const section = readerSection(appPath);
  const isHostRecordRoute =
    section.startsWith("/app/archive") || section.startsWith("/app/sessions/") || section.startsWith("/app/feedback/");
  const isActiveHost = !isGuestAudience && auth ? canUseHostApp(auth) : false;
  const desktopVariant = isHostWorkspace ? "host" : "member";
  const explicitWorkspace = readReadmatesWorkspaceState(location.state);
  const storedWorkspace = readStoredReadmatesMobileWorkspace();
  const mobileWorkspace: ReadmatesMobileWorkspace =
    isActiveHost && isHostWorkspace
      ? "host"
      : isActiveHost && isHostRecordRoute
        ? (explicitWorkspace ?? storedWorkspace ?? "host")
        : "member";
  const mobileVariant = mobileWorkspace;
  const showHostEntry = Boolean(isActiveHost && !isHostWorkspace);
  const memberName = auth?.displayName ?? null;
  const memberAvatarKey = auth?.currentMembership?.avatarKey ?? auth?.avatarKey ?? null;
  const activeHostKey = isActiveHost && auth && mobileWorkspace === "host" ? auth.membershipId : null;
  const currentSessionQuery = useQuery({
    ...hostCurrentSessionQuery(clubSlug ? { clubSlug } : undefined),
    enabled: activeHostKey !== null,
  });
  const [isRetryingCurrentSession, setIsRetryingCurrentSession] = useState(false);
  const [guestVerification, setGuestVerification] = useState<{
    key: string | null;
    status: "not-applicable" | "pending" | "available" | "unavailable";
  }>({ key: null, status: "not-applicable" });
  const latestGuestContinuationKey = useRef<string | null>(null);
  const currentSessionStatus =
    activeHostKey === null
      ? "ready"
      : currentSessionQuery.isFetching
        ? isRetryingCurrentSession
          ? "retrying"
          : "loading"
        : currentSessionQuery.isError
          ? "error"
          : "ready";
  const currentSessionId =
    activeHostKey === null
      ? null
      : currentSessionStatus === "ready"
        ? (currentSessionQuery.data?.currentSession?.sessionId ?? null)
        : undefined;
  const retryCurrentSession = () => {
    setIsRetryingCurrentSession(true);
    void currentSessionQuery.refetch().finally(() => {
      setIsRetryingCurrentSession(false);
    });
  };

  useEffect(() => {
    if (!isActiveHost) {
      return;
    }

    rememberReadmatesMobileWorkspace(mobileWorkspace);
  }, [isActiveHost, mobileWorkspace]);

  const sessionExpiry =
    !isGuestAudience && state.status === "session_expired" && state.cause ? { ...state, cause: state.cause } : null;
  const guestReadableExpiry = Boolean(
    sessionExpiry?.cause === "read" && clubSlug && guestNavigationCapability(pathname) === "OPEN",
  );
  const guestContinuationKey =
    guestReadableExpiry && clubSlug && sessionExpiry?.episode
      ? JSON.stringify({
          episode: sessionExpiry.episode,
          clubSlug,
          target: guestTarget.href,
          resource: appPath,
        })
      : null;
  const guestContinuationStatus = !guestContinuationKey
    ? "not-applicable"
    : guestVerification.key === guestContinuationKey
      ? guestVerification.status
      : "pending";
  const guestContinuationAvailable = guestContinuationStatus === "available";

  useEffect(() => {
    latestGuestContinuationKey.current = guestContinuationKey;
  }, [guestContinuationKey]);

  useEffect(() => {
    let cancelled = false;

    if (!guestContinuationKey || !clubSlug) {
      return () => {
        cancelled = true;
      };
    }

    void verifyGuestReadableRoute(clubSlug, guestTarget).then(
      () => {
        if (!cancelled && latestGuestContinuationKey.current === guestContinuationKey) {
          setGuestVerification({ key: guestContinuationKey, status: "available" });
        }
      },
      () => {
        if (!cancelled && latestGuestContinuationKey.current === guestContinuationKey) {
          setGuestVerification({ key: guestContinuationKey, status: "unavailable" });
        }
      },
    );

    return () => {
      cancelled = true;
    };
  }, [clubSlug, guestContinuationKey, guestTarget]);

  const continueAsGuest = async () => {
    const continuationKey = guestContinuationKey;
    if (!continuationKey || !clubSlug || guestContinuationStatus !== "available") {
      throw new Error("Guest continuation is no longer available.");
    }

    try {
      await verifyGuestReadableRoute(clubSlug, guestTarget);
    } catch (error) {
      if (latestGuestContinuationKey.current === continuationKey) {
        setGuestVerification({ key: continuationKey, status: "unavailable" });
      }
      throw error;
    }
    if (latestGuestContinuationKey.current !== continuationKey) {
      throw new Error("Guest continuation route changed during verification.");
    }

    const response = await logout();
    if (!response.ok && response.status !== 401) {
      throw new Error(`Guest continuation logout failed: ${response.status}`);
    }

    await queryClient.cancelQueries();
    queryClient.clear();
    markLoggedOut();
    await navigate(returnTo, { replace: true });
    navigate(0);
  };

  const wide = useSyncExternalStore(
    subscribeNavigationWidth,
    () => window.matchMedia?.(wideNavigation)?.matches ?? false,
    () => false,
  );
  const mobile = useSyncExternalStore(
    subscribeMobile,
    () => window.matchMedia?.(mobileNavigation)?.matches ?? false,
    () => false,
  );
  const singleClub = usableJoinedClubs(auth?.joinedClubs ?? []).length === 1;
  const inlineTools = wide || (!mobile && singleClub && !isHostWorkspace && !isGuestAudience);
  const accountControl = auth?.authenticated ? (
    <AccountMenuController
      auth={auth}
      mobileLabel={audience === "VIEWER" ? "승인 전" : isGuestAudience ? "내 계정" : singleClub ? clubName : undefined}
      appBasePath={basePath}
      LinkComponent={Link}
      onLoggedOut={() => {
        queryClient.clear();
        markLoggedOut();
      }}
    />
  ) : null;
  const guestHome = appPath.replace(/\/$/, "") === "/app";
  const guestPreview = guestNavigationCapability(appPath) !== "OPEN" ||
    (appPath === "/app/archive" && new URLSearchParams(location.search).get("view") === "report");
  if (isGuestAudience && (guestHome || guestPreview || appPath === "/app/session/current" || appPath.startsWith("/app/sessions/"))) {
    return (
      <div className="nr-reader nr-guest-shell" data-audience={audience}>
        <header className="nr-header">
          <Link to={guestHome ? basePath.replace(/\/app$/, "") + "/about" : basePath}>
            <ReaderIcon name="previous" size={18} />
            {guestHome ? clubName || "클럽 소개" : "둘러보기"}
          </Link>
          {accountControl ?? <Link to={loginPathForReturnTo(returnTo)}>로그인</Link>}
        </header>
        <ReaderClubCadence.Provider value={cadence}><HostClubName.Provider value={clubName}><RouteOutlet /></HostClubName.Provider></ReaderClubCadence.Provider>
      </div>
    );
  }
  const guestEntry = isGuestAudience && !auth?.authenticated ? (
    <div className="nr-guest-entry">
      <Link to={basePath.replace(/\/app$/, "") + "/about"}>클럽 소개</Link>
      <Link to={loginPathForReturnTo(returnTo)}>로그인</Link>
    </div>
  ) : null;
  const clubTools = (
    <div className="nr-club-tools">
      {auth?.authenticated && !isHostWorkspace && !isGuestAudience && !showHostEntry && (
        <Link className="nr-inbox nr-calendar" to={basePath + "/session/current"} aria-label="이번 모임 일정">
          <ReaderIcon name="calendar" size={22} />
        </Link>
      )}
      {auth?.authenticated && !isHostWorkspace && !isGuestAudience && (
        <Link className="nr-inbox" to="/app/notifications" aria-label="받은 알림 열기">
          <ReaderIcon name="bell" size={22} />
        </Link>
      )}
      <ClubSwitcher
        auth={auth}
        currentClubSlug={clubSlug ?? auth?.currentMembership?.clubSlug ?? null}
        appPath={appPath}
      />
    </div>
  );

  return (
    <div className={`app-shell nr-reader ${isHostWorkspace ? "nr-host" : "nr-member"}`} data-audience={audience}>
      <div className="desktop-only">
        <TopNav
          browseOnly={audience === "VIEWER"}
          variant={desktopVariant}
          memberName={memberName}
          memberAvatarKey={memberAvatarKey}
          showHostEntry={showHostEntry}
          appBasePath={basePath}
          currentSessionId={desktopVariant === "host" ? currentSessionId : null}
          currentSessionStatus={desktopVariant === "host" ? currentSessionStatus : "ready"}
          onRetryCurrentSession={desktopVariant === "host" ? retryCurrentSession : undefined}
          LinkComponent={AppLinkComponent}
          accountControl={
            inlineTools && accountControl ? (
              <>
                {clubTools}
                {accountControl}
              </>
            ) : (
              accountControl ?? (!mobile && guestEntry)
            )
          }
        />
      </div>
      <div className="mobile-only">
        <MobileHeader
          clubName={clubName}
          variant={mobileVariant}
          showHostEntry={showHostEntry}
          appBasePath={basePath}
          LinkComponent={AppLinkComponent}
          navigationContinuity={readmatesNavigationContinuity}
          accountControl={
            mobile && accountControl ? (
              <>
                {clubTools}
                {accountControl}
              </>
            ) : (
              accountControl ?? (mobile && guestEntry)
            )
          }
        />
      </div>
      <div className="app-content">
        {sessionExpiry ? (
          <SessionExpiryRecovery
            cause={sessionExpiry.cause}
            loginHref={loginPathForReturnTo(returnTo)}
            guestContinuationStatus={guestContinuationStatus}
            canContinueAsGuest={guestContinuationAvailable}
            onContinueAsGuest={continueAsGuest}
          />
        ) : null}
        {!inlineTools && !mobile && clubTools}
        <ReaderClubCadence.Provider value={cadence}><HostClubName.Provider value={clubName}>
          <HostMembershipId.Provider value={auth?.membershipId ?? null}>
            <RouteOutlet />
          </HostMembershipId.Provider>
        </HostClubName.Provider></ReaderClubCadence.Provider>
      </div>
      <div className="mobile-only">
        <MobileTabBar
          browseOnly={audience === "VIEWER"}
          variant={mobileVariant}
          currentSessionId={currentSessionId}
          currentSessionStatus={currentSessionStatus}
          onRetryCurrentSession={retryCurrentSession}
          appBasePath={basePath}
          LinkComponent={AppLinkComponent}
        />
      </div>
    </div>
  );
}
