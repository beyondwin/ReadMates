import { useContext } from "react";
import { ReaderClubName } from "@/shared/ui/reader-club";
import { useAuth } from "@/shared/auth/auth-state";
import { InvitationGuide } from "@/shared/ui/invitation-guide";
import type { GuestHomeContentProps } from "@/features/guest-browse/route/guest-scoped-app-route";
import {
  guestMemberHomeReadView,
  type GuestMemberHomeReadSource,
} from "@/features/member-home/model/member-home-read-view";
import MemberHome from "@/features/member-home/ui/member-home";
import type { MemberHomeLinkComponent } from "@/features/member-home/ui/member-home-link";

export function GuestHomeContent({
  data,
  appBasePath,
  LinkComponent,
  onRetry,
}: GuestHomeContentProps) {
  const state = useAuth();
  const signedIn = state.status === "ready" && state.auth.authenticated;
  const clubName = useContext(ReaderClubName);
  const GuestMemberHomeLink: MemberHomeLinkComponent = ({ to, children, ...props }) => {
    const scopedTo = to === "/about"
      ? `${appBasePath.replace(/\/app$/, "")}/about`
      : to === "/app" || to.startsWith("/app/")
        ? `${appBasePath}${to.replace(/^\/app/, "")}`
        : to;

    return <LinkComponent {...props} to={scopedTo}>{children}</LinkComponent>;
  };
  const current: GuestMemberHomeReadSource["current"] = {
    currentSession: data.current.currentSession
      ? { ...data.current.currentSession, bookLink: null }
      : null,
  };

  return (
    <MemberHome
      clubName={clubName}
      guestInvitation={
        <InvitationGuide guest>
          {signedIn ? <LinkComponent to="/app">내 클럽으로</LinkComponent> :
            <LinkComponent to={"/login?returnTo=" + encodeURIComponent(appBasePath)}>기존 멤버 로그인</LinkComponent>}
        </InvitationGuide>
      }
      view={guestMemberHomeReadView({ ...data, current })}
      widgetErrors={data.widgetErrors}
      LinkComponent={GuestMemberHomeLink}
      onRetry={onRetry}
    />
  );
}
