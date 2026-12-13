import { QuickLineEditor } from "@/features/current-session/route/quick-line-editor";
import { useUpdateCurrentSessionRsvpMutation } from "@/features/current-session/queries/current-session-queries";
import type { ClubAppAccess } from "@/features/guest-browse/route/club-app-audience-loader";
import { SharedLinesPanel } from "@/features/member-home/route/shared-lines-panel";
import { useLoaderData, useParams, useRouteLoaderData, useSearchParams } from "react-router";
import { memberHomeReadViewFromRouteData } from "@/features/member-home/model/member-home-read-view";
import MemberHome from "@/features/member-home/ui/member-home";
import type { MemberHomeRouteData } from "@/features/member-home/route/member-home-data";
import { useAuth } from "@/src/app/auth-state";
import { Link as AppRouterLink } from "@/src/app/router-link";
import { ReadmatesRouteLoading } from "./readmates-page";

export default function AppHomePage() {
  const authState = useAuth();
  const access = useRouteLoaderData("club-app") as ClubAppAccess | undefined;
  const { clubSlug } = useParams();
  const [search] = useSearchParams();
  const respond = useUpdateCurrentSessionRsvpMutation(clubSlug ? { clubSlug } : undefined);
  const data = useLoaderData() as MemberHomeRouteData;

  if (authState.status !== "ready") {
    return <ReadmatesRouteLoading label="계정 상태를 확인하는 중" variant="member" />;
  }

  const view = memberHomeReadViewFromRouteData({
    auth: access?.auth ?? authState.auth,
    current: data.current,
    noteFeedItems: data.noteFeedItems,
    upcomingSessions: data.upcomingSessions,
  });

  const session = view.current.currentSession;
  const { membershipId, userId } = access?.auth ?? authState.auth;
  const board = view.capabilities.canWrite && userId && membershipId && session ? (
    <SharedLinesPanel
      sessionId={session.sessionId}
      membershipId={membershipId}
      sessionNumber={session.sessionNumber}
      clubSlug={clubSlug}
      renderEditor={(mine, refresh) => (
        <QuickLineEditor
          key={JSON.stringify([userId, membershipId, session.sessionId])}
          userId={userId}
          membershipId={membershipId}
          clubSlug={clubSlug}
          sessionId={session.sessionId}
          bookTitle={session.bookTitle}
          initial={mine ?? session.myOneLineReview?.text}
          continueLink={<AppRouterLink to="/app/session/current?panel=after">이번 모임에서 이어 쓰기</AppRouterLink>}
          onSaved={refresh}
        />
      )}
      Link={AppRouterLink}
    />
  ) : null;
  return <MemberHome onRespond={respond.mutateAsync} view={view} LinkComponent={AppRouterLink}
    startOnLines={search.get("panel") === "lines"} linesPanel={board} />;
}
