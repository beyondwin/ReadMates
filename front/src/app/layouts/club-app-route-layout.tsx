import type { ReactNode } from "react";
import { useLoaderData, useParams } from "react-router";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import type { ClubAppAccess } from "@/features/guest-browse/route/club-app-audience-loader";
import { ClubAppAudienceProvider } from "@/features/guest-browse/route/club-app-audience-context";
import { GuestAppHead } from "@/features/guest-browse/ui/guest-app-head";
import { GuestNavigationProvider } from "@/features/guest-browse/ui/guest-navigation-dialog";
import { Link } from "@/src/app/router-link";
import { WorkspaceResumeBoundary } from "@/src/app/workspace-resume-boundary";
import { AppRouteLayout } from "./app-route-layout";

function ClubWorkspaceResume({ auth, children }: { auth: AuthMeResponse; children: ReactNode }) {
  const { clubSlug = "" } = useParams();

  return (
    <WorkspaceResumeBoundary expected={auth} scope={{ kind: "club", clubSlug }}>
      {children}
    </WorkspaceResumeBoundary>
  );
}

export function ClubMemberAppRouteLayout() {
  const access = useLoaderData() as ClubAppAccess;

  const shell = (
    <ClubAppAudienceProvider value={access}>
      <GuestAppHead audience={access.audience} />
      <AppRouteLayout scopedAuth={access.auth} guestClubName={access.club?.clubName} audience={access.audience} />
    </ClubAppAudienceProvider>
  );

  return access.audience === "GUEST"
    ? <GuestNavigationProvider LinkComponent={Link}>{shell}</GuestNavigationProvider>
    : <ClubWorkspaceResume auth={access.auth}>{shell}</ClubWorkspaceResume>;
}

export function ClubHostAppRouteLayout() {
  const auth = useLoaderData() as AuthMeResponse;

  return (
    <ClubWorkspaceResume auth={auth}>
      <GuestAppHead audience="HOST" />
      <AppRouteLayout scopedAuth={auth} />
    </ClubWorkspaceResume>
  );
}
