import { infiniteQueryOptions, queryOptions, useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import {
  acknowledgeAdminOperationCase,
  fetchAdminOperationCase,
  fetchAdminOperationCases,
  resolveAdminOperationCase,
  snoozeAdminOperationCase,
} from "@/features/platform-admin/api/platform-admin-operations-api";
import type {
  AdminOperationCaseFilter,
  AdminOperationCaseState,
  AdminOperationSeverity,
  AdminOperationSourceType,
} from "@/features/platform-admin/api/platform-admin-operations-contracts";
import { ReadMatesSessionExpiredError } from "@/shared/api/client";

const OPERATIONS_POLL_INTERVAL_MS = 15_000;

type OperationsPolling = {
  active?: boolean;
};

type VersionedCaseMutation = {
  caseId: string;
  expectedVersion: number;
};

type SnoozeCaseMutation = VersionedCaseMutation & {
  snoozedUntil: string;
};

function normalizedSet<T extends string>(values: readonly T[] | undefined): T[] {
  return [...new Set(values ?? [])].sort() as T[];
}

function normalizeFilter(filter: AdminOperationCaseFilter = {}) {
  return {
    states: normalizedSet<AdminOperationCaseState>(filter.states),
    severities: normalizedSet<AdminOperationSeverity>(filter.severities),
    sources: normalizedSet<AdminOperationSourceType>(filter.sources),
    assignee: filter.assignee ?? null,
    limit: filter.limit ?? null,
    cursor: filter.cursor ?? null,
  };
}

function documentIsVisible() {
  return typeof document === "undefined" || document.visibilityState === "visible";
}

export const adminOperationsKeys = {
  all: ["platform-admin", "operations"] as const,
  cases: () => [...adminOperationsKeys.all, "cases"] as const,
  lists: () => [...adminOperationsKeys.cases(), "list"] as const,
  list: (filter: AdminOperationCaseFilter = {}) =>
    [...adminOperationsKeys.lists(), normalizeFilter(filter)] as const,
  pages: (filter: AdminOperationCaseFilter = {}) =>
    [...adminOperationsKeys.lists(), "pages", normalizeFilter(filter)] as const,
  details: () => [...adminOperationsKeys.cases(), "detail"] as const,
  detail: (caseId: string) => [...adminOperationsKeys.details(), caseId] as const,
} as const;

function isAccessDenied(error: unknown): error is Error {
  // The API client reports a 401 as an expired session without a status.
  return error instanceof ReadMatesSessionExpiredError ||
    (error instanceof Error && "status" in error && (error.status === 401 || error.status === 403));
}

// Keeping only the last error is not enough: a later 503 would show the revoked data as merely stale.
// Requests already in flight are dropped too, because a pending next page still holds the old pages.
function discardCases(client: QueryClient, error: Error) {
  const cache = client.getQueryCache();
  for (const query of cache.findAll({ queryKey: adminOperationsKeys.lists() })) {
    if (query.getObserversCount() === 0) {
      cache.remove(query);
      continue;
    }
    void query.cancel({ silent: true });
    query.setState({
      data: undefined,
      dataUpdatedAt: 0,
      error,
      errorUpdateCount: query.state.errorUpdateCount + 1,
      errorUpdatedAt: Date.now(),
      fetchMeta: null,
      fetchStatus: "idle",
      isInvalidated: true,
      status: "error",
    });
  }
  for (const query of cache.findAll({ queryKey: adminOperationsKeys.details() })) {
    if (query.getObserversCount() === 0) cache.remove(query);
    else query.reset();
  }
}

export function platformAdminOperationCasesQuery(
  filter: AdminOperationCaseFilter = {},
  polling: OperationsPolling = {},
) {
  const active = polling.active ?? false;
  return queryOptions({
    queryKey: adminOperationsKeys.list(filter),
    queryFn: () => fetchAdminOperationCases(filter),
    refetchInterval: () => (active && documentIsVisible() ? OPERATIONS_POLL_INTERVAL_MS : false),
    refetchIntervalInBackground: false,
  });
}

export function platformAdminOperationCasePagesQuery(
  filter: AdminOperationCaseFilter = {},
  polling: OperationsPolling = {},
) {
  const active = polling.active ?? false;
  return infiniteQueryOptions({
    queryKey: adminOperationsKeys.pages(filter),
    queryFn: async ({ client, pageParam }) => {
      try {
        const page = await fetchAdminOperationCases({
          ...filter,
          ...(pageParam ? { cursor: pageParam } : {}),
        });
        // Lists that were discarded with this one can be read again.
        void client.refetchQueries({
          queryKey: adminOperationsKeys.lists(),
          type: "active",
          predicate: ({ state }) => isAccessDenied(state.error),
        });
        return page;
      } catch (error) {
        if (isAccessDenied(error)) discardCases(client, error);
        throw error;
      }
    },
    initialPageParam: filter.cursor ?? null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    refetchInterval: () => (active && documentIsVisible() ? OPERATIONS_POLL_INTERVAL_MS : false),
    refetchIntervalInBackground: false,
  });
}

export function platformAdminOperationCaseQuery(caseId: string) {
  return queryOptions({
    queryKey: adminOperationsKeys.detail(caseId),
    queryFn: () => fetchAdminOperationCase(caseId),
  });
}

export function useAcknowledgeAdminOperationCaseMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ caseId, expectedVersion }: VersionedCaseMutation) =>
      acknowledgeAdminOperationCase(caseId, expectedVersion),
    onSuccess: (_response, variables) =>
      Promise.all([
        client.invalidateQueries({ queryKey: adminOperationsKeys.lists() }),
        client.invalidateQueries({ queryKey: adminOperationsKeys.detail(variables.caseId), exact: true }),
      ]),
  });
}

export function useSnoozeAdminOperationCaseMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ caseId, expectedVersion, snoozedUntil }: SnoozeCaseMutation) =>
      snoozeAdminOperationCase(caseId, expectedVersion, snoozedUntil),
    onSuccess: (_response, variables) =>
      Promise.all([
        client.invalidateQueries({ queryKey: adminOperationsKeys.lists() }),
        client.invalidateQueries({ queryKey: adminOperationsKeys.detail(variables.caseId), exact: true }),
      ]),
  });
}

export function useResolveAdminOperationCaseMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ caseId, expectedVersion }: VersionedCaseMutation) =>
      resolveAdminOperationCase(caseId, expectedVersion),
    onSuccess: (_response, variables) =>
      Promise.all([
        client.invalidateQueries({ queryKey: adminOperationsKeys.lists() }),
        client.invalidateQueries({ queryKey: adminOperationsKeys.detail(variables.caseId), exact: true }),
      ]),
  });
}
