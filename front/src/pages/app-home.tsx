import { QuestionPosition, useQuestionPosition } from "@/shared/routing/question-position";
import { useContext, useEffect, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ReaderClubName } from "@/shared/ui/reader-club";
import { useQuestionDraftHint } from "@/features/current-session/queries/question-draft-queries";
import { QuickLineEditor } from "@/features/current-session/route/quick-line-editor";
import {
  invalidateChangedCurrentSession,
  useUpdateCurrentSessionRsvpMutation,
} from "@/features/current-session/queries/current-session-queries";
import type { ClubAppAccess } from "@/features/guest-browse/route/club-app-audience-loader";
import { useRecentFeedbackSession } from "@/features/member-home/queries/recent-feedback";
import { useHomeWidgets } from "@/features/member-home/route/use-home-widgets";
import { SharedLinesPanel } from "@/features/member-home/route/shared-lines-panel";
import { useLoaderData, useParams, useRouteLoaderData, useSearchParams } from "react-router";
import { memberHomeReadViewFromRouteData, recentHomeRecord } from "@/features/member-home/model/member-home-read-view";
import MemberHome from "@/features/member-home/ui/member-home";
import type { MemberHomeRouteData } from "@/features/member-home/route/member-home-data";
import { useAuth } from "@/src/app/auth-state";
import { Link as AppRouterLink } from "@/src/app/router-link";
import { ReadmatesRouteLoading } from "./readmates-page";

export default function AppHomePage() {
  const authState = useAuth();
  const clubName = useContext(ReaderClubName);
  const access = useRouteLoaderData("club-app") as ClubAppAccess | undefined;
  const { clubSlug } = useParams();
  const [search] = useSearchParams();
  const source = useLoaderData() as MemberHomeRouteData;
  const { data, onRetry } = useHomeWidgets(source, clubSlug);
  const client = useQueryClient();
  // A failed widget falls back to an empty meeting, which says nothing about whether one is open.
  const observed = data.widgetErrors?.current ? undefined : data.current;
  useEffect(() => {
    if (observed) void invalidateChangedCurrentSession(client, observed, { clubSlug });
  }, [client, clubSlug, observed]);

  const reader = access?.auth ?? (authState.status === "ready" ? authState.auth : null);
  const current = data.current.currentSession;
  const position = useQuestionPosition(reader?.userId, reader?.membershipId, current?.sessionId);
  const respond = useUpdateCurrentSessionRsvpMutation(clubSlug ? { clubSlug } : undefined, current?.sessionId);
  const view = useMemo(() => reader && memberHomeReadViewFromRouteData({ auth: reader, ...data }), [reader, data]);
  const session = view?.current.currentSession;
  const latestRecord = view && recentHomeRecord(view, data.widgetErrors);
  const readableFeedbackSession = useRecentFeedbackSession(
    clubSlug, reader?.membershipId,
    authState.status === "ready" && view?.capabilities.canReadFeedback && !session && latestRecord?.feedbackReadable === undefined
      ? latestRecord?.sessionId : undefined,
  );
  const draftHint = useQuestionDraftHint(
    reader?.userId, clubSlug, reader?.membershipId, session?.sessionId,
    authState.status === "ready" && Boolean(session?.capabilities.canWrite && session.questionSubmissionVersion !== undefined),
  );

  if (authState.status !== "ready" || !reader || !view) {
    return <ReadmatesRouteLoading label="계정 상태를 확인하는 중" variant="member" />;
  }

  const { membershipId, userId } = reader;
  const board = session?.capabilities.canWrite && userId && membershipId ? (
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
  const questionNumber = search.get("session") === session?.sessionId ? Number(search.get("question")) : 1;
  return (
    <QuestionPosition.Provider value={position}>
      <MemberHome
        key={JSON.stringify([membershipId, session?.sessionId, questionNumber, search.get("panel"), search.get("qid"), search.get("session")])}
        onRespond={respond.mutateAsync}
        view={view}
        draftHint={draftHint}
        readableFeedbackSession={readableFeedbackSession}
        widgetErrors={data.widgetErrors}
        onRetry={onRetry}
        clubName={clubName}
        LinkComponent={AppRouterLink}
        questionNumber={questionNumber}
        startOnLines={search.get("panel") === "lines"}
        linesPanel={board}
      />
    </QuestionPosition.Provider>
  );
}
