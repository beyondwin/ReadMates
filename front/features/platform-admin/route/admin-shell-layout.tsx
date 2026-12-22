import { platformRole } from "../model/club-labels";
import { ReaderIcon } from "@readmates/design-system";
import { type KeyboardEvent, type MouseEvent, useRef, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Link, Outlet, useLocation, useNavigate, useSearchParams } from "react-router";
import {
  adminOtherAccountLoginPath,
  adminWorkspaceAccountLabel,
  deriveAdminWorkspaceDestinations,
} from "@/features/platform-admin/model/admin-workspace-switcher-model";
import {
  useCommitPlatformAdminOnboardingMutation,
  platformAdminClubsQuery,
  platformAdminSummaryQuery,
} from "@/features/platform-admin/queries/platform-admin-queries";
import { platformAdminOperationCasePagesQuery } from "@/features/platform-admin/queries/platform-admin-operations-queries";
import { canDo } from "@/features/platform-admin/model/platform-admin-permissions";
import { buildAdminOperationsView, hasSourceIssue } from "@/features/platform-admin/model/platform-admin-operations-model";
import { AdminBreadcrumb } from "@/features/platform-admin/ui/admin-breadcrumb";
import {
  AdminCommandStatus,
  type AdminCommandStatusProps,
} from "@/features/platform-admin/ui/admin-command-status";
import { AdminClubNames, AdminHostClubs, AdminOperationsTime } from "@/features/platform-admin/ui/admin-club-names";
import { AdminLayoutNav } from "@/features/platform-admin/ui/admin-layout-nav";
import { AdminOnboardingModal } from "@/features/platform-admin/ui/admin-onboarding-modal";
import { AdminWorkspaceSwitcher } from "@/features/platform-admin/ui/admin-workspace-switcher";
import { PlatformAdminOnboardingWizard } from "@/features/platform-admin/ui/platform-admin-onboarding-wizard";
import {
  previewPlatformAdminOnboarding,
} from "@/features/platform-admin/api/platform-admin-api";
import type { AdminOperationCasesResponse } from "@/features/platform-admin/api/platform-admin-operations-contracts";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import { logoutCurrentSession } from "@/shared/auth/session-api";
import { AdminBreadcrumbProvider } from "./admin-breadcrumb-context";
import { useAdminBreadcrumbExtra } from "./admin-breadcrumb-hook";
import { adminCaseFilter, isAdminIndexPath, isAdminTodayPath } from "./admin-shell-data";

export function AdminShellLayout({ auth = null }: { auth?: AuthMeResponse | null }) {
  const { pathname } = useLocation();
  // Let the index redirect finish before exposing controls tied to a location key.
  if (isAdminIndexPath(pathname)) return <Outlet />;

  return (
    <AdminBreadcrumbProvider>
      <AdminShellLayoutInner auth={auth} />
    </AdminBreadcrumbProvider>
  );
}

function AdminShellLayoutInner({ auth }: { auth: AuthMeResponse | null }) {
  const onboard = useCommitPlatformAdminOnboardingMutation();
  const summaryQuery = useQuery(platformAdminSummaryQuery());
  const clubs = useQuery(platformAdminClubsQuery());
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // The queue already polls on the Today route. Share its first page and global counts.
  const operationsQuery = useInfiniteQuery(platformAdminOperationCasePagesQuery(
    adminCaseFilter(location.pathname, searchParams),
    { active: !isAdminTodayPath(location.pathname) },
  ));
  const { extra } = useAdminBreadcrumbExtra();
  const [openPath, setOpenPath] = useState<string | null>(null);
  const menuOpen = openPath === location.key;
  const menuButton = useRef<HTMLButtonElement>(null);

  function handleMenuKey(event: KeyboardEvent<HTMLElement>) {
    if (menuOpen && event.key === "Escape") {
      setOpenPath(null);
      menuButton.current?.focus();
    }
  }

  const [isWizardDirty, setIsWizardDirty] = useState(false);
  const workspaceDestinations = deriveAdminWorkspaceDestinations(auth);
  const workspaceAccountLabel = adminWorkspaceAccountLabel(auth);
  const otherAccountLoginPath = adminOtherAccountLoginPath(location.pathname, location.search, location.hash);

  const summary = summaryQuery.data;
  const role = summary?.platformRole ?? "SUPPORT";
  const commandStatus = deriveCommandStatus(
    operationsQuery.data?.pages[0],
    operationsQuery.isError,
  );

  const routePath = derivePathSegment(location.pathname);
  const onboardingOpen = searchParams.get("onboarding") === "1" && canDo(role, "create_club");

  function closeOnboarding() {
    const next = new URLSearchParams(searchParams);
    next.delete("onboarding");
    navigate(
      { pathname: location.pathname, search: next.toString() ? `?${next.toString()}` : "" },
      { replace: true },
    );
    setIsWizardDirty(false);
  }

  async function otherAccountLogin() {
    const response = await logoutCurrentSession();
    if (response.ok || response.status === 401) {
      window.location.assign(otherAccountLoginPath);
      return true;
    }
    return false;
  }

  return (
    <div className="admin-shell nr-reader nr-admin" data-menu={menuOpen}>
      <a href="#admin-main" className="admin-shell__skip-link" onClick={focusAdminMain}>
        본문으로 건너뛰기
      </a>
      <header className="admin-shell__header" onKeyDown={handleMenuKey}>
        <Link className="admin-shell__wordmark" to="/admin/today">
          <img src="/assets/reader/logo.svg" alt="" width="168" height="32" />
          <span className="rm-sr-only">ReadMates · 운영</span>
        </Link>
        <AdminBreadcrumb routePath={routePath} extra={extra} />
        <div className="admin-shell__header-actions">
          <span className="admin-shell__role-badge">{platformRole[role]}</span>
          <button
            ref={menuButton}
            type="button"
            className="nr-admin-menu"
            aria-expanded={menuOpen}
            aria-controls="admin-tools admin-menu"
            onClick={() => setOpenPath(menuOpen ? null : location.key)}
          >
            <span className="rm-sr-only">{menuOpen ? "닫기" : "메뉴"}</span>
            <ReaderIcon name={menuOpen ? "close" : "menu"} size={22} />
          </button>
          <div className="nr-admin-tools" id="admin-tools">
            {canDo(role, "create_club") ? (
              <Link
                to={{ pathname: location.pathname, search: appendOnboardingQuery(searchParams) }}
                className="btn btn-primary btn-sm"
              >
                새 클럽
              </Link>
            ) : null}
            <AdminWorkspaceSwitcher
              key={location.key}
              accountLabel={workspaceAccountLabel}
              destinations={workspaceDestinations}
              onOtherAccountLogin={otherAccountLogin}
            />
          </div>
        </div>
      </header>
      <AdminCommandStatus {...commandStatus} />
      <div className="admin-shell__body">
        <aside className="admin-shell__nav" id="admin-menu" onKeyDown={handleMenuKey}>
          <AdminLayoutNav role={role} />
        </aside>
        <main id="admin-main" className="admin-shell__main" tabIndex={-1}>
          {clubs.isError && <p role="alert">클럽 목록을 확인하지 못했습니다. <button className="btn" onClick={() => void clubs.refetch()}>다시 시도</button></p>}
          <AdminClubNames.Provider value={new Map(clubs.data?.items.map(club => [club.clubId, club.name]))}>
            <AdminHostClubs.Provider value={new Set(auth?.joinedClubs?.filter(club => club.role === "HOST" && club.status === "ACTIVE").map(club => club.clubSlug))}>
              <AdminOperationsTime.Provider value={operationsQuery.isError ? undefined : operationsQuery.data?.pages[0]?.generatedAt}>
                <Outlet />
              </AdminOperationsTime.Provider>
            </AdminHostClubs.Provider>
          </AdminClubNames.Provider>
        </main>
      </div>
      {onboardingOpen ? (
        <AdminOnboardingModal isDirty={isWizardDirty} onRequestClose={closeOnboarding}>
          <PlatformAdminOnboardingWizard
            onPreview={previewPlatformAdminOnboarding}
            onCommit={onboard.mutateAsync}
            onDirtyChange={setIsWizardDirty}
            onCreated={(result) => {
              setIsWizardDirty(false);
              navigate(`/admin/clubs/${encodeURIComponent(result.club.clubId)}`, {
                replace: true,
                state: { created: result.club.clubId, host: result.hostOnboarding.kind, delivery: result.hostOnboarding.emailDelivery.status },
              });
            }}
          />
        </AdminOnboardingModal>
      ) : null}
    </div>
  );
}

function deriveCommandStatus(
  operations: AdminOperationCasesResponse | undefined,
  isError: boolean,
): AdminCommandStatusProps {
  if (isError) return { state: "unavailable" };
  if (!operations) return { state: "loading" };
  const view = buildAdminOperationsView(operations, null);
  return {
    state: "ready",
    sourceStatusLabel: view.sourceStatusLabel,
    degraded: hasSourceIssue(view.sources),
    openCount: view.countsUnknown ? null : operations.counts.open,
    generatedAtLabel: view.generatedAtLabel,
  };
}

function focusAdminMain(event: MouseEvent<HTMLAnchorElement>) {
  const main = document.getElementById("admin-main");
  if (!main) return;
  event.preventDefault();
  main.focus();
}

function derivePathSegment(pathname: string): string {
  const stripped = pathname.replace(/^\/admin\/?/, "").replace(/\/+$/, "");
  if (!stripped) return "today";
  if (stripped.startsWith("clubs/") && stripped !== "clubs") return "clubs/:clubId";
  return stripped;
}

function appendOnboardingQuery(current: URLSearchParams): string {
  const next = new URLSearchParams(current);
  next.set("onboarding", "1");
  return `?${next.toString()}`;
}
