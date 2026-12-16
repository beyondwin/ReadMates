import { RECOVER_READ_SESSION_EXPIRY, RECOVER_WRITE_SESSION_EXPIRY, readmatesFetch, type ReadmatesApiContext } from "@/shared/api/client";
import { apiErrorFromResponse } from "@/shared/api/errors";
import { saveCurrentSessionQuestions } from "./current-session-api";

export type QuestionVersions = { draftVersion: number; submissionVersion: number };
export type QuestionDraftMeta = QuestionVersions & {
  updatedAt: string | null;
  baseSubmissionVersion: number | null;
};
export type DraftRow = { questionId?: string | null; text: string };
export type QuestionDraft = QuestionDraftMeta & { questions: DraftRow[] };
export type PublishedRow = { priority: number; questionId?: string; text: string };
export type SubmittedQuestions = QuestionVersions & { questions: PublishedRow[] };

export function questionDraftApi(sessionId: string, context: ReadmatesApiContext) {
  const parent = "/api/sessions/" + encodeURIComponent(sessionId) + "/me/preparation-drafts";
  const path = parent + "/questions";
  return {
    metadata: (signal: AbortSignal) =>
      readmatesFetch<QuestionDraftMeta>(parent, { signal }, context, RECOVER_READ_SESSION_EXPIRY),
    read: (signal: AbortSignal) =>
      readmatesFetch<QuestionDraft>(path, { signal }, context, RECOVER_READ_SESSION_EXPIRY),
    save: (versions: QuestionVersions, questions: DraftRow[]) =>
      readmatesFetch<QuestionDraft>(path, {
        method: "PUT", body: JSON.stringify({ ...versions, questions }),
      }, context, RECOVER_WRITE_SESSION_EXPIRY),
    discard: ({ draftVersion, submissionVersion }: QuestionVersions) =>
      readmatesFetch<QuestionDraftMeta>(
        path + "?draftVersion=" + draftVersion + "&submissionVersion=" + submissionVersion,
        { method: "DELETE" }, context, RECOVER_WRITE_SESSION_EXPIRY,
      ),
    async submit(versions: QuestionVersions, questions: PublishedRow[]): Promise<SubmittedQuestions> {
      const response = await saveCurrentSessionQuestions(questions, context, { sessionId, ...versions });
      if (!response.ok) throw await apiErrorFromResponse(response);
      return response.json();
    },
  };
}
