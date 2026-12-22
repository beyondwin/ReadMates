import type { QueryClient } from "@tanstack/react-query";
import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getCurrentSession,
  saveCurrentSessionCheckin,
  saveCurrentSessionLongReview,
  saveCurrentSessionOneLineReview,
  saveCurrentSessionQuestions,
  updateCurrentSessionRsvp,
} from "@/features/current-session/api/current-session-api";
import type { RsvpStatus } from "@/features/current-session/api/current-session-contracts";
import type { CurrentSessionQuestionPayloadItem } from "@/features/current-session/model/current-session-form-model";
import type { ReadmatesApiContext, ReadmatesRequestPolicy } from "@/shared/api/client";

function scopeKey(context?: ReadmatesApiContext): string | null {
  return context?.clubSlug ?? null;
}

async function requireOk(response: Response): Promise<void> {
  if (!response.ok) {
    throw new Error("Current session save failed");
  }
}

export const currentSessionKeys = {
  all: ["current-session"] as const,
  scope: (context?: ReadmatesApiContext) => [...currentSessionKeys.all, "scope", scopeKey(context)] as const,
  current: (context?: ReadmatesApiContext) => [...currentSessionKeys.scope(context), "current"] as const,
} as const;

export function currentSessionQuery(
  context?: ReadmatesApiContext,
  policy?: ReadmatesRequestPolicy,
) {
  return queryOptions({
    queryKey: currentSessionKeys.current(context),
    queryFn: () => policy ? getCurrentSession(context, policy) : getCurrentSession(context),
  });
}

export function invalidateCurrentSession(client: QueryClient, context?: ReadmatesApiContext) {
  return client.invalidateQueries({ queryKey: currentSessionKeys.scope(context) });
}

// Another reader of the same endpoint saw a meeting open, close or change before this cache went stale.
export async function invalidateChangedCurrentSession(
  client: QueryClient,
  observed: { currentSession: { sessionId: string } | null },
  context?: ReadmatesApiContext,
) {
  const cached = client.getQueryData(currentSessionQuery(context).queryKey);
  if (cached && cached.currentSession?.sessionId !== observed.currentSession?.sessionId) {
    await invalidateCurrentSession(client, context);
  }
}

export function useUpdateCurrentSessionRsvpMutation(context?: ReadmatesApiContext, sessionId?: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (status: Exclude<RsvpStatus, "NO_RESPONSE">) => {
      await requireOk(sessionId
        ? await updateCurrentSessionRsvp(status, context, sessionId)
        : await updateCurrentSessionRsvp(status, context));
    },
    onSuccess: () => invalidateCurrentSession(client, context),
  });
}

export function useSaveCurrentSessionCheckinMutation(context?: ReadmatesApiContext, sessionId?: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (readingProgress: number) => {
      await requireOk(sessionId
        ? await saveCurrentSessionCheckin(readingProgress, context, sessionId)
        : await saveCurrentSessionCheckin(readingProgress, context));
    },
    onSuccess: () => invalidateCurrentSession(client, context),
  });
}

export function useSaveCurrentSessionQuestionsMutation(context?: ReadmatesApiContext, sessionId?: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (questions: CurrentSessionQuestionPayloadItem[]) => {
      await requireOk(sessionId
        ? await saveCurrentSessionQuestions(questions, context, { sessionId })
        : await saveCurrentSessionQuestions(questions, context));
    },
    onSuccess: () => invalidateCurrentSession(client, context),
  });
}

export function useSaveCurrentSessionLongReviewMutation(context?: ReadmatesApiContext, sessionId?: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (body: string) => {
      await requireOk(sessionId
        ? await saveCurrentSessionLongReview(body, context, sessionId)
        : await saveCurrentSessionLongReview(body, context));
    },
    onSuccess: () => invalidateCurrentSession(client, context),
  });
}

export class MeetingChangedError extends Error {}

export function useSaveCurrentSessionOneLineReviewMutation(context?: ReadmatesApiContext, sessionId?: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (text: string) => {
      const response = sessionId
        ? await saveCurrentSessionOneLineReview(text, context, sessionId)
        : await saveCurrentSessionOneLineReview(text, context);
      if (response.status === 409) throw new MeetingChangedError();
      await requireOk(response);
    },
    onSuccess: () => invalidateCurrentSession(client, context),
  });
}
