import { redirect } from "react-router";
import { readmatesFetch } from "@/shared/api/client";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import { recommendedClubEntryUrl } from "@/features/club-selection/model/club-entry";

export async function clubSelectionLoader() {
  const auth = await readmatesFetch<AuthMeResponse>("/api/auth/me?view=club-selection", undefined, { clubSlug: undefined });
  const entryUrl = recommendedClubEntryUrl(auth);

  if (entryUrl) {
    throw redirect(entryUrl);
  }

  return auth;
}
