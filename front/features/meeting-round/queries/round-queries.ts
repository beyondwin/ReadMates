import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { readRound, sendCommand, type Scope } from "../api/round-api";
import { latestVersion, type Round, type RoundCommand } from "../model/round";

const key = (scope: Scope) => ["meeting-round", scope] as const;

export function roundQuery(scope: Scope) {
  return queryOptions({
    queryKey: key(scope),
    queryFn: ({ signal }) => readRound(scope, signal),
    structuralSharing: (old, next) => latestVersion(old as Round | undefined, next as Round),
    gcTime: 0,
    retry: false,
    refetchInterval: (query) => query.state.error ? false : 3000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: "always",
    refetchOnReconnect: "always",
  });
}

export function useRoundCommand(scope: Scope) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (command: RoundCommand) => sendCommand(scope, command),
    retry: false,
    gcTime: 0,
    networkMode: "always",
    onMutate: () => client.cancelQueries({ queryKey: key(scope) }),
    onSuccess: (next) => {
      if (client.getQueryState(key(scope))) {
        client.setQueryData<Round>(key(scope), (old) => latestVersion(old, next));
      }
    },
    onError: () => client.invalidateQueries({ queryKey: key(scope) }),
  });
}
