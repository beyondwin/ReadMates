import { useLocation } from "react-router";
import type { GuestCurrentSessionResponse } from "@/features/guest-browse/api/guest-browse-contracts";
import type { GuestCurrentSessionContentProps } from "@/features/guest-browse/route/guest-scoped-app-route";
import { guestCurrentSessionReadPage } from "@/features/current-session/model/current-session-read-view";
import { GuestMeeting } from "@/features/current-session/ui/guest-meeting";
import { scopedAppLinkTarget } from "@/shared/routing/scoped-app-link-target";

export function GuestCurrentSessionContent({ data, LinkComponent }: GuestCurrentSessionContentProps) {
  const { pathname } = useLocation();
  const { currentSession } = guestCurrentSessionReadPage(data as GuestCurrentSessionResponse);
  return (
    <GuestMeeting
      session={currentSession}
      internalLinkComponent={({ href, ...props }) => (
        <LinkComponent to={scopedAppLinkTarget(pathname, href)} {...props} />
      )}
    />
  );
}
