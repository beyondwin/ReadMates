import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { changeReflection, loadReflections } from "../api/reflections";
import type { ReflectionChange } from "../model/reflections";

export function useReflections(userId: string, membershipId: string, clubSlug?: string) {
  const client = useQueryClient();
  const queryKey = ["reflections", clubSlug, userId, membershipId];
  const sheet = useQuery({
    queryKey,
    queryFn: ({ signal }) => loadReflections(clubSlug, signal),
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });
  const change = useMutation({
    retry: false,
    gcTime: 0,
    mutationFn: (request: ReflectionChange) => changeReflection(clubSlug, request),
    onSuccess: async (result) => {
      await client.cancelQueries({ queryKey, exact: true });
      client.setQueryData(queryKey, result);
    },
  });
  return { sheet, change };
}
