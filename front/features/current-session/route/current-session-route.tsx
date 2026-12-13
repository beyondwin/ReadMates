import { preparationKey } from "../queries/preparation-drafts";
import { useMemo } from "react";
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
}: {
  internalLinkComponent?: InternalLinkComponent;
}) {
  const loaderData = useLoaderData() as CurrentSessionRouteData;
  const params = useParams();
  const context = useMemo(() => contextFromClubSlug(params.clubSlug), [params.clubSlug]);
  const currentQuery = useQuery(currentSessionQuery(context, RECOVER_READ_SESSION_EXPIRY));
  const updateRsvpMutation = useUpdateCurrentSessionRsvpMutation(context);
  const saveCheckinMutation = useSaveCurrentSessionCheckinMutation(context);
  const saveQuestionsMutation = useSaveCurrentSessionQuestionsMutation(context);
  const saveLongReviewMutation = useSaveCurrentSessionLongReviewMutation(context);
  const client = useQueryClient();
  const [search] = useSearchParams();
  const currentData = currentQuery.data ?? loaderData.current;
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
  const draftKey = preparationKey(auth.userId, params.clubSlug, auth.membershipId, currentData.currentSession?.sessionId);
  const writable = Boolean(
    auth.userId && auth.membershipId && currentSessionPage.currentSession?.capabilities.canWrite,
  );

  return (
    <CurrentSessionPage
      key={JSON.stringify(draftKey)}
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
  );
}
