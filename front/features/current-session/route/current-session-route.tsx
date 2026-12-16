import { useQuestionDraft } from "./use-question-draft";
import { QuestionPosition, useQuestionPosition } from "@/shared/routing/question-position";
import { preparationKey } from "../queries/preparation-drafts";
import { useMemo, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLoaderData, useParams, useSearchParams } from "react-router";
import {
  currentSessionQuery,
  useSaveCurrentSessionCheckinMutation,
  useSaveCurrentSessionLongReviewMutation,
  useSaveCurrentSessionOneLineReviewMutation,
  useSaveCurrentSessionQuestionsMutation,
  useUpdateCurrentSessionRsvpMutation,
} from "@/features/current-session/queries/current-session-queries";
import { memberCurrentSessionReadPage } from "@/features/current-session/model/current-session-read-view";
import type { CurrentSessionRouteData } from "@/features/current-session/route/current-session-data";
import { CurrentSessionPage, type CurrentSessionSaveActions } from "@/features/current-session/ui/current-session-page";
import type {
  CurrentSessionInternalLinkProps,
  InternalLinkComponent,
} from "@/features/current-session/ui/current-session-types";
import { RECOVER_READ_SESSION_EXPIRY, type ReadmatesApiContext } from "@/shared/api/client";
import { readSurfaceCapabilitiesForAuth } from "@/shared/model/read-surface-capabilities";
export { CurrentSessionRouteError } from "./current-session-route-error";

function contextFromClubSlug(clubSlug?: string): ReadmatesApiContext | undefined {
  return clubSlug ? { clubSlug } : undefined;
}

function AnchorInternalLink({ href, children, ...props }: CurrentSessionInternalLinkProps) {
  return (
    <a {...props} href={href}>
      {children}
    </a>
  );
}

export function CurrentSessionRoute({
  internalLinkComponent = AnchorInternalLink,
  renderRoundLink,
}: {
  internalLinkComponent?: InternalLinkComponent;
  renderRoundLink?: (scope: { userId: string; membershipId: string; sessionId: string; clubSlug?: string }, board: boolean) => ReactNode;
}) {
  const loaderData = useLoaderData() as CurrentSessionRouteData;
  const params = useParams();
  const context = useMemo(() => contextFromClubSlug(params.clubSlug), [params.clubSlug]);
  const currentQuery = useQuery(currentSessionQuery(context, RECOVER_READ_SESSION_EXPIRY));
  const currentData = currentQuery.data ?? loaderData.current;
  const sessionId = currentData.currentSession?.sessionId;
  const updateRsvpMutation = useUpdateCurrentSessionRsvpMutation(context, sessionId);
  const saveCheckinMutation = useSaveCurrentSessionCheckinMutation(context, sessionId);
  const saveQuestionsMutation = useSaveCurrentSessionQuestionsMutation(context, sessionId);
  const saveLongReviewMutation = useSaveCurrentSessionLongReviewMutation(context, sessionId);
  const client = useQueryClient();
  const [search] = useSearchParams();
  const saveOneLineReviewMutation = useSaveCurrentSessionOneLineReviewMutation(context, currentData.currentSession?.sessionId);
  const currentSessionPage = memberCurrentSessionReadPage(
    currentData,
    readSurfaceCapabilitiesForAuth(loaderData.auth),
    loaderData.auth.membershipId,
  );

  const currentSessionSaveActions = useMemo<CurrentSessionSaveActions>(
    () => ({
      updateRsvp: (status) => updateRsvpMutation.mutateAsync(status),
      saveCheckin: (readingProgress) => saveCheckinMutation.mutateAsync(readingProgress),
      saveQuestions: (questions) => saveQuestionsMutation.mutateAsync(questions),
      saveLongReview: (body) => saveLongReviewMutation.mutateAsync(body),
      saveOneLineReview: (text) => saveOneLineReviewMutation.mutateAsync(text),
    }),
    [saveCheckinMutation, saveLongReviewMutation, saveOneLineReviewMutation, saveQuestionsMutation, updateRsvpMutation],
  );

  const { auth } = loaderData;
  const position = useQuestionPosition(auth.userId, auth.membershipId, currentData.currentSession?.sessionId);
  const draftKey = preparationKey(auth.userId, params.clubSlug, auth.membershipId, currentData.currentSession?.sessionId);
  const writable = Boolean(
    auth.userId && auth.membershipId && currentSessionPage.currentSession?.capabilities.canWrite,
  );

  const privateDraft = useQuestionDraft(auth.userId, params.clubSlug, auth.membershipId, sessionId,
    writable && currentData.currentSession?.questionSubmissionVersion !== undefined, search.get("panel") === "write");
  return (
    <QuestionPosition.Provider value={position}>
      {writable && auth.userId && auth.membershipId && sessionId && (auth.role === "HOST" || auth.role === "MEMBER") &&
        (!search.get("panel") || search.get("panel") === "board") &&
        renderRoundLink?.({ userId: auth.userId, membershipId: auth.membershipId, sessionId, clubSlug: params.clubSlug },
          search.get("panel") === "board")}
      <CurrentSessionPage
        key={JSON.stringify(draftKey)}
        privateDraft={privateDraft}
        panel={search.get("panel")}
        questionNumber={Number(search.get("question")) || 1}
        drafts={
          writable
            ? {
                read: (kind) => client.getQueryData<string[]>([...draftKey, kind]),
                write: (kind, values) => client.setQueryData([...draftKey, kind], values),
                clear: (kind) => client.removeQueries({ queryKey: [...draftKey, kind], exact: true }),
              }
            : undefined
        }
        auth={loaderData.auth}
        data={currentSessionPage}
        actions={currentSessionSaveActions}
        internalLinkComponent={internalLinkComponent}
      />
    </QuestionPosition.Provider>
  );
}
