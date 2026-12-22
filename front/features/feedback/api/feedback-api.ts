import { readmatesFetchResponse, type ReadmatesApiContext } from "@/shared/api/client";
import { apiErrorFromResponse } from "@/shared/api/errors";
import type {
  FeedbackDocumentListPage,
  FeedbackDocumentResponse,
} from "@/features/feedback/api/feedback-contracts";
import { pagingSearchParams, type PageRequest } from "@/shared/model/paging";

export type FeedbackLoadResult =
  | { status: "ready"; document: FeedbackDocumentResponse }
  | { status: "unavailable"; reason: "forbidden" | "missing" | "invalid" };

export async function fetchFeedbackDocumentList(context?: ReadmatesApiContext, page?: PageRequest): Promise<FeedbackDocumentListPage> {
  const response = await readmatesFetchResponse(`/api/feedback-documents/me${pagingSearchParams(page)}`, undefined, context);

  if (!response.ok) {
    throw await apiErrorFromResponse(response);
  }

  return response.json() as Promise<FeedbackDocumentListPage>;
}

export async function fetchFeedbackDocument(sessionId: string, context?: ReadmatesApiContext): Promise<FeedbackLoadResult> {
  const response = await readmatesFetchResponse(
    `/api/sessions/${encodeURIComponent(sessionId)}/feedback-document`,
    undefined,
    context,
  );

  return feedbackLoadResult(response);
}

export async function fetchHostFeedbackDocumentPreview(
  sessionId: string,
  context?: ReadmatesApiContext,
): Promise<FeedbackLoadResult> {
  const response = await readmatesFetchResponse(
    `/api/host/sessions/${encodeURIComponent(sessionId)}/feedback-document/preview`,
    undefined,
    context,
  );

  return feedbackLoadResult(response);
}

async function feedbackLoadResult(response: Response): Promise<FeedbackLoadResult> {
  if (response.status === 403) {
    return { status: "unavailable", reason: "forbidden" };
  }

  if (response.status === 422) {
    return { status: "unavailable", reason: "invalid" };
  }

  if (response.status === 404) {
    return { status: "unavailable", reason: "missing" };
  }

  if (!response.ok) {
    throw await apiErrorFromResponse(response);
  }

  return { status: "ready", document: (await response.json()) as FeedbackDocumentResponse };
}
