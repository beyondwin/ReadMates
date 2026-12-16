import { readmatesFetch, RECOVER_READ_SESSION_EXPIRY, RECOVER_WRITE_SESSION_EXPIRY } from "@/shared/api/client";

import type { HostChoices, SpeakerLink, LinkResult, LinkDecision } from "../model/speaker-link";

export function feedbackLinks(sessionId: string, documentVersion: string, clubSlug?: string) {
  const id = encodeURIComponent(sessionId);
  const mine = "/api/me/feedback-links/" + id;
  const host = "/api/host/sessions/" + id + "/feedback-links";
  const context = { clubSlug };
  return {
    read: (signal: AbortSignal) => readmatesFetch<LinkResult>(mine, { signal }, context, RECOVER_READ_SESSION_EXPIRY),
    choices: (signal: AbortSignal) =>
      readmatesFetch<HostChoices>(host, { signal }, context, RECOVER_READ_SESSION_EXPIRY),
    propose: (blockKey: string, membershipId: string, requestId: string) =>
      readmatesFetch<HostChoices>(
        host,
        {
          method: "POST",
          body: JSON.stringify({ documentVersion, blockKey, membershipId, requestId }),
        },
        context,
        RECOVER_WRITE_SESSION_EXPIRY,
      ),
    decide: ({ proposalId, version }: SpeakerLink, decision: LinkDecision) => {
      if (decision === "REMOVE") {
        const query = new URLSearchParams({ documentVersion, proposalId, version: String(version) });
        return readmatesFetch<LinkResult>(
          mine + "?" + query,
          { method: "DELETE" },
          context,
          RECOVER_WRITE_SESSION_EXPIRY,
        );
      }
      return readmatesFetch<LinkResult>(
        mine,
        {
          method: "PUT",
          body: JSON.stringify({ documentVersion, proposalId, version, decision }),
        },
        context,
        RECOVER_WRITE_SESSION_EXPIRY,
      );
    },
  };
}
