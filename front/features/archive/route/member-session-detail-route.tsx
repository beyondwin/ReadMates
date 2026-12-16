import { requestedQuestion } from "@/shared/routing/question-position";
import { useLoaderData, useLocation, useParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { memberArchiveSessionQuery } from "@/features/archive/queries/archive-queries";
import {
  memberSessionDetailReadView,
  type SessionDetailLongReview,
} from "@/features/archive/model/session-detail-read-view";
import {
  archiveSessionsReturnTarget,
  readReadmatesReturnTarget,
} from "@/features/archive/ui/archive-route-continuity";
import type { MemberSessionDetailRouteData } from "@/features/archive/route/member-session-detail-data";
import MemberSessionDetailPage, {
  MemberSessionDetailUnavailablePage,
} from "@/features/archive/ui/member-session-detail-page";
import { RECOVER_READ_SESSION_EXPIRY } from "@/shared/api/client";
import { readSurfaceCapabilitiesForAuth } from "@/shared/model/read-surface-capabilities";

export function MemberSessionDetailRoute({
  publicLongReviews = [],
}: {
  publicLongReviews?: readonly SessionDetailLongReview[];
}) {
  const loaderData = useLoaderData() as MemberSessionDetailRouteData;
  const { sessionId } = loaderData;
  const { clubSlug } = useParams();
  const sessionQuery = useQuery({
    ...memberArchiveSessionQuery(
      sessionId ?? "",
      { clubSlug },
      RECOVER_READ_SESSION_EXPIRY,
    ),
    enabled: Boolean(sessionId),
  });
  const session = sessionQuery.data
    ? memberSessionDetailReadView(
        sessionQuery.data,
        readSurfaceCapabilitiesForAuth(loaderData.auth),
        publicLongReviews,
      )
    : null;
  const location = useLocation();
  const returnTarget = readReadmatesReturnTarget(location.state, archiveSessionsReturnTarget);

  const request = session && requestedQuestion(location.search, session.sessionId);
  const requestedId = request && "questionId" in request ? request.questionId : undefined;
  return session ? (
    <MemberSessionDetailPage session={session} returnTarget={returnTarget} requestedId={requestedId} />
  ) : (
    <MemberSessionDetailUnavailablePage returnTarget={returnTarget} />
  );
}
