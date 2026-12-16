import { useRouteLoaderData } from "react-router";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import { HostDashboardRoute } from "@/features/host/route/host-dashboard-route";
import { useAuth } from "@/src/app/auth-state";
import { hostDashboardReturnTarget, readmatesReturnState } from "@/src/app/route-continuity";
import { Link } from "@/src/app/router-link";

export function HostDashboardRouteElement() {
  const authState = useAuth();
  const clubAuth = useRouteLoaderData("club-app-host") as AuthMeResponse | undefined;

  return (
    <HostDashboardRoute
      auth={clubAuth ?? (authState.status === "ready" ? authState.auth : undefined)}
      LinkComponent={Link}
      hostDashboardReturnTarget={hostDashboardReturnTarget}
      readmatesReturnState={readmatesReturnState}
    />
  );
}
