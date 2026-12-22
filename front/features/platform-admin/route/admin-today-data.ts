import type { QueryClient } from "@tanstack/react-query";
import type { LoaderFunctionArgs } from "react-router";
import { prefetchAdminCases } from "./admin-shell-data";

export function adminTodayLoaderFactory(queryClient: QueryClient) {
  return async function loadAdminToday(args: LoaderFunctionArgs) {
    // Child loaders run in parallel with the shell loader. This waits for the access check that both share.
    await prefetchAdminCases(queryClient, args);
    return null;
  };
}
