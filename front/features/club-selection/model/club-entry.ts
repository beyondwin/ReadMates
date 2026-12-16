const usableStatuses = new Set(["VIEWER", "ACTIVE", "SUSPENDED"]);

export type ClubEntryAuth = {
  authenticated: boolean;
  recommendedAppEntryUrl?: string | null;
  joinedClubs?: Array<{
    clubSlug: string;
    status: string;
  }>;
};

export function usableJoinedClubs<T extends { status: string }>(joinedClubs: T[] | undefined) {
  return (joinedClubs ?? []).filter((club) => usableStatuses.has(club.status));
}

export function recommendedClubEntryUrl(auth: ClubEntryAuth) {
  if (!auth.authenticated) {
    return "/login";
  }

  const usable = usableJoinedClubs(auth.joinedClubs);
  // "내 클럽" must still open the list when the only membership is suspended.
  if (usable.length === 1 && usable[0].status === "SUSPENDED") return null;

  if (auth.recommendedAppEntryUrl && isSafeRecommendedEntryUrl(auth.recommendedAppEntryUrl)) {
    return auth.recommendedAppEntryUrl;
  }

  if (usable.length === 1) {
    return `/clubs/${encodeURIComponent(usable[0].clubSlug)}/app`;
  }

  return null;
}

function isSafeRecommendedEntryUrl(url: string) {
  return url === "/login" || /^\/clubs\/[^/?#]+\/app(?:[/?#]|$)/.test(url);
}
