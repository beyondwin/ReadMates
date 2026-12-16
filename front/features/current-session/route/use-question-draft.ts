import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useBlocker } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ReadMatesSessionExpiredError } from "@/shared/api/client";
import { isReadmatesApiError } from "@/shared/api/errors";
import { questionDraftApi } from "../api/question-drafts";
import type { PrivateDraft } from "../model/question-draft-state";
import { currentSessionQuery, invalidateCurrentSession } from "../queries/current-session-queries";
import { preparationKey } from "../queries/preparation-drafts";
import { QuestionWorkspace } from "./question-workspace";

class MeetingUnavailable extends Error {}

export function useQuestionDraft(userId: string | null, clubSlug: string | undefined,
  membershipId: string | null, sessionId: string | undefined, enabled: boolean, writing: boolean): PrivateDraft | undefined {
  const client = useQueryClient();
  const canRead = Boolean(enabled && userId && membershipId && sessionId);
  const workspace = useMemo(() => {
    const context = { clubSlug };
    const api = questionDraftApi(sessionId ?? "", context);
    const key = preparationKey(userId, clubSlug, membershipId, sessionId);
    return new QuestionWorkspace({
      ...api,
      async load() {
        const draft = await client.fetchQuery({
          queryKey: [...key, "private-questions"], queryFn: ({ signal }) => api.read(signal),
          retry: false, staleTime: 0, gcTime: 0, networkMode: "always",
        });
        const query = currentSessionQuery(context);
        let current = client.getQueryData(query.queryKey)?.currentSession;
        if (!current || current.questionSubmissionVersion !== draft.submissionVersion) {
          current = (await client.fetchQuery({ ...query, staleTime: 0 })).currentSession;
        }
        if (!current || current.sessionId !== sessionId) throw new MeetingUnavailable();
        if (current.questionSubmissionVersion !== draft.submissionVersion) throw new Error("Meeting changed");
        return { draft, published: current.myQuestions };
      },
      async submit(versions, questions) {
        const result = await api.submit(versions, questions);
        void invalidateCurrentSession(client, context);
        return result;
      },
      isConflict: error => isReadmatesApiError(error) && error.status === 409,
      isExpired: error => error instanceof ReadMatesSessionExpiredError,
      isDenied: error => error instanceof MeetingUnavailable || error instanceof ReadMatesSessionExpiredError ||
        (isReadmatesApiError(error) && [401, 403, 404, 410].includes(error.status)),
    });
  }, [client, userId, membershipId, sessionId, clubSlug]);
  const state = useSyncExternalStore(workspace.subscribe, workspace.snapshot);
  useEffect(() => {
    if (!canRead) return;
    return workspace.stop;
  }, [workspace, canRead]);
  useEffect(() => {
    if (canRead && writing) void workspace.open();
  }, [workspace, canRead, writing]);

  const guard = canRead && (state.dirty || state.phase === "submitting");
  const blocker = useBlocker(({ currentLocation, nextLocation }) => guard &&
    currentLocation.pathname !== nextLocation.pathname && !nextLocation.pathname.startsWith("/login"));
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    let current = true;
    void workspace.flush().then(() => {
      if (!current) return;
      if (!workspace.snapshot().dirty || window.confirm("저장하지 못한 질문이 있어요. 이대로 나갈까요?")) blocker.proceed();
      else blocker.reset();
    });
    return () => { current = false; };
  }, [blocker, workspace]);
  useEffect(() => {
    if (!guard) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = true; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [guard]);

  if (!canRead) return;
  const loading = state.phase === "loading" || state.phase === "unavailable" || state.phase === "denied";
  return {
    ...state, loading, blocked: loading || state.phase === "discarding" || state.phase === "expired",
    open: workspace.open, edit: workspace.edit, compose: workspace.compose, flush: workspace.flush, submit: workspace.submit,
    discard: workspace.discard, retry: workspace.retry, chooseRemote: workspace.chooseRemote, keepLocal: workspace.keepLocal,
  };
}
