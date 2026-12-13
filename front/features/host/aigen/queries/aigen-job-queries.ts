import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  cancelGeneration,
  commitGeneration,
  getAvailableModels,
  getJob,
  getRecentJob,
  regenerateItem,
  startGeneration,
} from "@/features/host/aigen/api/aigen-api";
import type {
  AiGenerationJobResponse,
  CommitGenerationRequest,
  RegenerateRequest,
  StartGenerationRequest,
} from "@/features/host/aigen/api/aigen-contracts";
import { invalidateHostSessionRecordSurfaces } from "@/features/host/queries/host-session-queries";
import type { ReadmatesApiContext } from "@/shared/api/client";

export const aiJobKeys = {
  all: ["host", "aigen", "jobs"] as const,
  session: (sessionId: string, clubSlug?: string) => [...aiJobKeys.all, ...(clubSlug ? ["club", clubSlug] : []), "session", sessionId] as const,
  recent: (sessionId: string, clubSlug?: string) => [...aiJobKeys.session(sessionId, clubSlug), "recent"] as const,
  detail: (sessionId: string, jobId: string, clubSlug?: string) =>
    [...aiJobKeys.session(sessionId, clubSlug), "detail", jobId] as const,
  models: (sessionId: string, clubSlug?: string) => [...aiJobKeys.session(sessionId, clubSlug), "models"] as const,
} as const;

const RECENT_JOB_POLL_INTERVAL_MS = 4000;
const RECENT_JOB_STABLE_STATUSES: ReadonlySet<AiGenerationJobResponse["status"]> = new Set([
  "SUCCEEDED",
  "FAILED",
  "COMMITTED",
  "CANCELLED",
]);

export function recentAiJobQuery(sessionId: string, clubSlug?: string) {
  return queryOptions({
    queryKey: aiJobKeys.recent(sessionId, clubSlug),
    queryFn: () => getRecentJob(sessionId),
    refetchInterval: (query) => {
      const data = query.state.data;
      if (!data) return false;
      return RECENT_JOB_STABLE_STATUSES.has(data.status) ? false : RECENT_JOB_POLL_INTERVAL_MS;
    },
    refetchIntervalInBackground: false,
  });
}

export function aiJobDetailQuery(sessionId: string, jobId: string, clubSlug?: string) {
  return queryOptions({
    queryKey: aiJobKeys.detail(sessionId, jobId, clubSlug),
    queryFn: () => getJob(sessionId, jobId),
  });
}

export function availableAiModelsQuery(sessionId: string, clubSlug?: string) {
  return queryOptions({
    queryKey: aiJobKeys.models(sessionId, clubSlug),
    queryFn: () => getAvailableModels(sessionId),
  });
}

export function useStartAiJobMutation(sessionId: string, clubSlug?: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (request: StartGenerationRequest) => startGeneration(sessionId, request),
    onSuccess: () => client.invalidateQueries({ queryKey: aiJobKeys.session(sessionId, clubSlug) }),
  });
}

export function useCancelAiJobMutation(sessionId: string, clubSlug?: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (jobId: string) => cancelGeneration(sessionId, jobId),
    onSuccess: () => client.invalidateQueries({ queryKey: aiJobKeys.session(sessionId, clubSlug) }),
  });
}

export function useRegenerateAiItemMutation(sessionId: string, jobId: string, clubSlug?: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (request: RegenerateRequest) => regenerateItem(sessionId, jobId, request),
    onSuccess: () => client.invalidateQueries({ queryKey: aiJobKeys.detail(sessionId, jobId, clubSlug) }),
  });
}

export function useCommitAiJobMutation(
  sessionId: string,
  jobId: string,
  context?: ReadmatesApiContext,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (request: CommitGenerationRequest) => commitGeneration(sessionId, jobId, request),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: aiJobKeys.session(sessionId, context?.clubSlug) }),
        invalidateHostSessionRecordSurfaces(client, sessionId, context),
      ]);
    },
  });
}
