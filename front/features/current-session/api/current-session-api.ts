import {
  RECOVER_WRITE_SESSION_EXPIRY,
  readmatesFetch,
  readmatesFetchResponse,
  type ReadmatesApiContext,
  type ReadmatesRequestPolicy,
} from "@/shared/api/client";
import {
  parseCurrentSessionResponse,
  type CheckinRequest,
  type CreateQuestionRequest,
  type RsvpStatus,
} from "@/features/current-session/api/current-session-contracts";

type QuestionListItem = Pick<CreateQuestionRequest, "priority" | "text"> & { questionId?: string };

function jsonRequest(init: Omit<RequestInit, "headers" | "body">, body: unknown): RequestInit {
  return {
    ...init,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

export async function getCurrentSession(
  context?: ReadmatesApiContext,
  policy?: ReadmatesRequestPolicy,
) {
  return readmatesFetch<unknown>("/api/sessions/current", undefined, context, policy).then(
    parseCurrentSessionResponse,
  );
}

export async function updateCurrentSessionRsvp(status: RsvpStatus, context?: ReadmatesApiContext, sessionId?: string) {
  return readmatesFetchResponse(
    "/api/sessions/current/rsvp",
    jsonRequest({ method: "PATCH" }, { status, sessionId }),
    context,
    RECOVER_WRITE_SESSION_EXPIRY,
  );
}

export async function saveCurrentSessionCheckin(
  readingProgress: CheckinRequest["readingProgress"],
  context?: ReadmatesApiContext,
  sessionId?: string,
) {
  return readmatesFetchResponse(
    "/api/sessions/current/checkin",
    jsonRequest({ method: "PUT" }, { readingProgress, sessionId }),
    context,
    RECOVER_WRITE_SESSION_EXPIRY,
  );
}

export async function saveCurrentSessionQuestion(
  priority: CreateQuestionRequest["priority"],
  text: CreateQuestionRequest["text"],
  draftThought: NonNullable<CreateQuestionRequest["draftThought"]>,
) {
  return readmatesFetchResponse(
    "/api/sessions/current/questions",
    jsonRequest({ method: "POST" }, { priority, text, draftThought }),
    undefined,
    RECOVER_WRITE_SESSION_EXPIRY,
  );
}

export async function saveCurrentSessionQuestions(questions: QuestionListItem[], context?: ReadmatesApiContext,
  scope?: { sessionId: string; submissionVersion?: number; draftVersion?: number },
) {
  return readmatesFetchResponse(
    "/api/sessions/current/questions",
    jsonRequest({ method: "PUT" }, { questions, ...scope }),
    context,
    RECOVER_WRITE_SESSION_EXPIRY,
  );
}

export async function saveCurrentSessionOneLineReview(text: string, context?: ReadmatesApiContext, sessionId?: string) {
  return readmatesFetchResponse(
    "/api/sessions/current/one-line-reviews",
    jsonRequest({ method: "POST" }, { text, sessionId }),
    context,
    RECOVER_WRITE_SESSION_EXPIRY,
  );
}

export async function saveCurrentSessionLongReview(body: string, context?: ReadmatesApiContext, sessionId?: string) {
  return readmatesFetchResponse(
    "/api/sessions/current/reviews",
    jsonRequest({ method: "POST" }, { body, sessionId }),
    context,
    RECOVER_WRITE_SESSION_EXPIRY,
  );
}
