import {
  readmatesFetch,
  RECOVER_READ_SESSION_EXPIRY,
  RECOVER_WRITE_SESSION_EXPIRY,
} from "@/shared/api/client";
import type { ReflectionSheet, ReflectionChange, ReflectionInsight, Pair } from "../model/reflections";

const path = "/api/me/reflections";
export function loadReflections(clubSlug: string | undefined, signal: AbortSignal) {
  return readmatesFetch<ReflectionSheet>(path, { signal }, { clubSlug }, RECOVER_READ_SESSION_EXPIRY);
}

export function changeReflection(clubSlug: string | undefined, change: ReflectionChange) {
  if ("body" in change) {
    return readmatesFetch<ReflectionSheet>(
      path,
      { method: "PUT", body: JSON.stringify(change) },
      { clubSlug },
      RECOVER_WRITE_SESSION_EXPIRY,
    );
  }
  return readmatesFetch<ReflectionSheet>(
    path + "?" + new URLSearchParams(change),
    { method: "DELETE" },
    { clubSlug },
    RECOVER_WRITE_SESSION_EXPIRY,
  );
}

// A one-off interpretation stays out of the query and mutation caches.
export function compareQuotes(clubSlug: string | undefined, { firstId, secondId }: Pair, signal: AbortSignal) {
  return readmatesFetch<ReflectionInsight>(
    path + "/insight",
    { method: "POST", body: JSON.stringify({ firstId, secondId, consent: true }), signal },
    { clubSlug },
    RECOVER_WRITE_SESSION_EXPIRY,
  );
}
