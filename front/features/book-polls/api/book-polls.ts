import { readmatesFetch, RECOVER_READ_SESSION_EXPIRY, RECOVER_WRITE_SESSION_EXPIRY } from "@/shared/api/client";
import type { Poll, PollAction } from "../model/ballot";

type Ballot = { poll: Poll | null };

export function readPoll(clubSlug: string | undefined, signal: AbortSignal) {
  return readmatesFetch<Ballot>("/api/book-polls/current", { signal }, { clubSlug }, RECOVER_READ_SESSION_EXPIRY);
}

export function changePoll(action: PollAction, clubSlug?: string) {
  const host = "/api/host/book-polls";
  const send = (path: string, method: string, body?: object) =>
    readmatesFetch<Ballot>(path, { method, body: JSON.stringify(body) }, { clubSlug }, RECOVER_WRITE_SESSION_EXPIRY);
  if (action.type === "create") {
    const { books, deadline, readingDate } = action;
    return send(host, "POST", { books, deadline, readingDate });
  }
  const id = encodeURIComponent(action.id);
  if (action.type === "suggest") return send("/api/book-polls/" + id + "/candidates", "POST", action.book);
  if (action.type === "vote") {
    const path = "/api/book-polls/" + id + "/my-vote";
    return action.position === null ? send(path, "DELETE") : send(path, "PUT", { position: action.position });
  }
  if (action.type === "close") return send(host + "/" + id + "/close", "POST");
  return send(host + "/" + id + "/select", "POST", { position: action.position, reason: action.reason });
}
