import { createContext } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation, useParams } from "react-router";
import type { CurrentSessionQuestion } from "../model/current-session-read-view";

type Question = Pick<CurrentSessionQuestion, "authorName" | "avatarKey" | "text" | "questionId">;
type Position = { questionId: string } | (Omit<Question, "questionId"> & { ambiguous: boolean });

export function questionHref(base: string, sessionId: string | undefined, questionId: string | undefined) {
  if (!questionId || !sessionId) return base;
  const query = new URLSearchParams({ session: sessionId, qid: questionId });
  return base + (base.includes("?") ? "&" : "?") + query;
}

export function requestedQuestion(search: string, sessionId: string): Position | undefined {
  const query = new URLSearchParams(search);
  if (!query.has("qid")) return undefined;
  const exact = query.getAll("session").length === 1 && query.get("session") === sessionId && query.getAll("qid").length === 1;
  return { questionId: exact ? query.get("qid")! : "" };
}

function matches(left: Question, right: Question) {
  return left.text === right.text && left.authorName === right.authorName && left.avatarKey === right.avatarKey;
}

export function positionOf(questions: Question[], index: number): Position {
  const { questionId, authorName, avatarKey, text } = questions[index];
  if (questionId) return { questionId };
  const ambiguous = questions.some((item, i) => i !== index && matches(item, questions[index]));
  return { authorName, avatarKey, text, ambiguous };
}

export function findQuestion(questions: Question[], position: Position) {
  if ("questionId" in position) {
    if (!position.questionId) return -1;
    const index = questions.findIndex(item => item.questionId === position.questionId);
    return index >= 0 && !questions.some((item, i) => i !== index && item.questionId === position.questionId) ? index : -1;
  }
  if (position.ambiguous) return -1;
  const index = questions.findIndex(item => matches(item, position));
  return index >= 0 && !questions.some((item, i) => i !== index && matches(item, position)) ? index : -1;
}

// New links carry only opaque IDs. Legacy entries without IDs can still restore
// an unambiguous selection within the same account, membership and history entry.
export function useQuestionPosition(userId?: string | null, membershipId?: string | null, sessionId?: string) {
  const client = useQueryClient();
  const { clubSlug } = useParams();
  const { key, state, search } = useLocation();
  if (!userId || !membershipId || !sessionId) return null;
  const source = typeof state?.questionSource === "string" ? state.questionSource : null;
  const queryKey = (entry: string) => ["question-position", clubSlug, userId, membershipId, sessionId, entry];
  const requested = requestedQuestion(search, sessionId);
  const saved = client.getQueryData<Position>(queryKey(key))
    ?? requested
    ?? (source ? client.getQueryData<Position>(queryKey(source)) : undefined);
  function remember(position: Position) {
    client.setQueryData(queryKey(key), position);
  }
  return {
    saved,
    requested,
    scrollY: client.getQueryData<number>([...queryKey(key), "scroll"]),
    remember,
    link(position: Position) {
      return {
        state: { questionSource: key },
        onClick(event: React.MouseEvent<HTMLAnchorElement>) {
          if (!event.defaultPrevented && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && event.button === 0) {
            remember(position);
            client.setQueryData([...queryKey(key), "scroll"], window.scrollY);
          }
        },
      };
    },
  };
}

export const QuestionPosition = createContext<ReturnType<typeof useQuestionPosition>>(null);
