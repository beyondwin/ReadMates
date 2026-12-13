export function preparationKey(
  userId: string | null,
  clubSlug: string | undefined,
  membershipId: string | null,
  sessionId?: string,
) {
  return ["preparation", userId, clubSlug, membershipId, sessionId] as const;
}
