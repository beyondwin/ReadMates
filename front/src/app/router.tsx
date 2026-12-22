import type { QueryClient } from "@tanstack/react-query";
import { createBrowserRouter, type RouteObject } from "react-router";
import { captureInitialAdminAuth } from "@/features/platform-admin/route/admin-shell-data";
import { adminRoutes } from "@/src/app/routes/admin";
import { authRoutes } from "@/src/app/routes/auth";
import { hostRoutes } from "@/src/app/routes/host";
import { memberRoutes } from "@/src/app/routes/member";
import { publicRoutes } from "@/src/app/routes/public";
import { createReadmatesQueryClient } from "@/src/app/query-client";
import { attachRouteObservability, installGlobalRuntimeErrorObservers } from "@/src/app/route-observability";

export function buildRoutes(queryClient: QueryClient): RouteObject[] {
  return [
    ...authRoutes(queryClient),
    ...hostRoutes(queryClient),
    ...memberRoutes(queryClient),
    ...adminRoutes(queryClient),
    publicRoutes(queryClient),
  ];
}

export const routesQueryClient = createReadmatesQueryClient();
export const routes: RouteObject[] = buildRoutes(routesQueryClient);

let runtimeObserversInstalled = false;

export function createReadmatesRouter() {
  const queryClient = createReadmatesQueryClient();
  const { router, initialAuth } = captureInitialAdminAuth(
    queryClient,
    () => createBrowserRouter(buildRoutes(queryClient)),
  );
  let untakenAuth = initialAuth;
  /** Hands the account read of a first admin page to the AuthProvider of this app, once. */
  function takeInitialAuth() {
    const auth = untakenAuth;
    untakenAuth = undefined;
    return auth;
  }
  attachRouteObservability(router);
  if (!runtimeObserversInstalled && typeof globalThis.addEventListener === "function") {
    installGlobalRuntimeErrorObservers();
    runtimeObserversInstalled = true;
  }
  return { router, queryClient, takeInitialAuth };
}
