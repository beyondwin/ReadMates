import type { QueryClient } from "@tanstack/react-query";
import { matchPath, redirectDocument, type LoaderFunctionArgs } from "react-router";
import type { AdminOperationCaseFilter } from "@/features/platform-admin/api/platform-admin-operations-contracts";
import {
  platformAdminClubsQuery,
  platformAdminSummaryQuery,
} from "@/features/platform-admin/queries/platform-admin-queries";
import { todaySearch } from "../model/platform-admin-operations-model";
import { platformAdminOperationCasePagesQuery } from "@/features/platform-admin/queries/platform-admin-operations-queries";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import { requirePlatformAdminLoaderAuth } from "@/shared/auth/platform-admin-loader";

type AdminRequestReads = {
  auth: Promise<AuthMeResponse>;
  cases?: Promise<void>;
};

const requestReads = new WeakMap<Request, AdminRequestReads>();

/** The account that each cache was filled for. It is set once: another account starts with a new document. */
const cacheAccounts = new WeakMap<QueryClient, string>();

/** Present only while the router that owns the cache is being created. */
const initialAuthReceivers = new WeakMap<QueryClient, (read: Promise<AuthMeResponse>) => void>();

/**
 * Creating a router starts the loaders of the first page synchronously. Returns the account read that an admin page
 * started there, so the app does not request it twice. Later navigations and other routers are never captured.
 */
export function captureInitialAdminAuth<T>(
  queryClient: QueryClient,
  createRouter: () => T,
): { router: T; initialAuth: Promise<AuthMeResponse> | undefined } {
  let initialAuth: Promise<AuthMeResponse> | undefined;
  initialAuthReceivers.set(queryClient, (read) => { initialAuth = read; });
  try {
    const router = createRouter();
    return { router, initialAuth };
  } finally {
    initialAuthReceivers.delete(queryClient);
  }
}

/**
 * Another tab can sign in to a different account. The shell loader does not run again between child pages,
 * so its name, role and cached lists would stay. Opening the same address as a new document replaces them all.
 */
async function checkAccess(queryClient: QueryClient, args: LoaderFunctionArgs): Promise<AuthMeResponse> {
  const auth = await requirePlatformAdminLoaderAuth(args, initialAuthReceivers.get(queryClient));
  // The late answer of an abandoned navigation must not claim or fill the cache.
  args.request.signal.throwIfAborted();
  const account = JSON.stringify([auth.userId, auth.platformAdmin?.role]);
  const cacheAccount = cacheAccounts.get(queryClient);
  if (cacheAccount === undefined) {
    cacheAccounts.set(queryClient, account);
  } else if (cacheAccount !== account) {
    const { pathname, search } = new URL(args.request.url);
    throw redirectDocument(`${pathname}${search}`);
  }
  return auth;
}

function readsFor(queryClient: QueryClient, args: LoaderFunctionArgs): AdminRequestReads {
  const existing = requestReads.get(args.request);
  if (existing) return existing;
  const reads = { auth: checkAccess(queryClient, args) };
  requestReads.set(args.request, reads);
  return reads;
}

/**
 * Shares one access check between the shell and child loaders of a navigation.
 * Every navigation has its own Request, so the result is never reused by a later one.
 * It is kept after it settles because a lazy child can start after the shell check has finished.
 */
export function requireAdminRequestAuth(
  queryClient: QueryClient,
  args?: LoaderFunctionArgs,
): Promise<AuthMeResponse> {
  return args ? readsFor(queryClient, args).auth : requirePlatformAdminLoaderAuth();
}

// matchPath accepts the same trailing slashes as the route table.
export function isAdminIndexPath(pathname: string) {
  return matchPath("/admin", pathname) !== null;
}

export function isAdminTodayPath(pathname: string) {
  return matchPath("/admin/today", pathname) !== null;
}

/** The case list that the shell shares with the page at this location. */
export function adminCaseFilter(pathname: string, searchParams: URLSearchParams): AdminOperationCaseFilter {
  if (isAdminTodayPath(pathname)) return todaySearch(searchParams).filter;
  // The index redirects to today's default list and drops the search.
  if (isAdminIndexPath(pathname)) return todaySearch(new URLSearchParams()).filter;
  return {};
}

/**
 * Prefetches the case list once per Request, only after its access check passes.
 * A lazy child does not repeat a list that has already failed. The component reads it again.
 */
export function prefetchAdminCases(queryClient: QueryClient, args?: LoaderFunctionArgs): Promise<void> {
  if (!args) return queryClient.prefetchInfiniteQuery(platformAdminOperationCasePagesQuery());
  const reads = readsFor(queryClient, args);
  reads.cases ??= reads.auth.then(() => {
    const { pathname, searchParams } = new URL(args.request.url);
    return queryClient.prefetchInfiniteQuery(
      platformAdminOperationCasePagesQuery(adminCaseFilter(pathname, searchParams)),
    );
  });
  return reads.cases;
}

export function adminShellLoaderFactory(queryClient: QueryClient) {
  return async function loadAdminShell(args?: LoaderFunctionArgs) {
    const auth = await requireAdminRequestAuth(queryClient, args);
    // Only the summary is required. A failed prefetch is read again by the component that shows it.
    await Promise.all([
      queryClient.fetchQuery(platformAdminSummaryQuery()),
      queryClient.prefetchQuery(platformAdminClubsQuery()),
      prefetchAdminCases(queryClient, args),
    ]);
    return auth;
  };
}
