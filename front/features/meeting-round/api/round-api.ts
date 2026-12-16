import { readmatesFetch, RECOVER_READ_SESSION_EXPIRY, RECOVER_WRITE_SESSION_EXPIRY } from "@/shared/api/client";
import type { Round, RoundCommand } from "../model/round";

export type Scope = {
  userId: string;
  membershipId: string;
  sessionId: string;
  clubSlug?: string;
  host: boolean;
};

function path({ sessionId, host }: Scope) {
  return "/api/" + (host ? "host/" : "") + "sessions/" + encodeURIComponent(sessionId) + "/round";
}

export function readRound(scope: Scope, signal: AbortSignal) {
  return readmatesFetch<Round>(path(scope), { signal }, { clubSlug: scope.clubSlug }, RECOVER_READ_SESSION_EXPIRY);
}

export function sendCommand(scope: Scope, command: RoundCommand) {
  return readmatesFetch<Round>(path(scope) + "/commands", { method: "POST", body: JSON.stringify(command) },
    { clubSlug: scope.clubSlug }, RECOVER_WRITE_SESSION_EXPIRY);
}
