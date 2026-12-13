import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { directoryPreference } from "../api/directory-api";

export function useDirectoryPreference(slug: string) {
  const client = useQueryClient();
  const queryKey = ["host", "directory", slug];
  const query = useQuery({
    queryKey,
    queryFn: () => directoryPreference(slug),
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });
  const change = useMutation({
    mutationFn: (input: { listed: boolean; version: string }) => directoryPreference(slug, input),
    retry: false,
    onSuccess: (data) => {
      client.setQueryData(queryKey, data);
      void client.invalidateQueries({ queryKey: ["public", "directory"] });
    },
    onError: () => void client.invalidateQueries({ queryKey }),
  });
  return { query, change };
}
