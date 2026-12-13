import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { PassageChange } from "../api/personal-reading-contracts";
import { fetchReading, savePassage } from "../api/personal-reading";

export function usePersonalReading(clubSlug: string | undefined, membershipId: string | null) {
  const client = useQueryClient();
  const queryKey = ["personal-reading", clubSlug, membershipId];
  const books = useQuery({
    queryKey,
    enabled: !!membershipId,
    queryFn: () => fetchReading(clubSlug),
    gcTime: 0,
    staleTime: 0,
    retry: false,
  });
  const change = useMutation({
    mutationFn: (input: PassageChange) => savePassage(input, clubSlug),
    retry: false,
    gcTime: 0,
    onSuccess: () => client.invalidateQueries({ queryKey }),
    onError: (error) => {
      if ("status" in error && [401, 403, 409].includes(Number(error.status)))
        return client.invalidateQueries({ queryKey });
    },
  });
  return { books, change };
}
