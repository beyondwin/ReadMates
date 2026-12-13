import type { QueryClient } from "@tanstack/react-query";
import { useLoaderData, type RouteObject } from "react-router";
import { loadMemberAppAuth } from "@/shared/auth/member-app-loader";
import { RequireAuth } from "@/src/app/route-guards";
import { ReadmatesRouteLoading } from "@/src/pages/readmates-page";

export function authRoutes(_queryClient: QueryClient): RouteObject[] {
  void _queryClient;
  return [
    {
      path: "/auth/error",
      hydrateFallbackElement: <ReadmatesRouteLoading label="로그인 안내를 준비하는 중" variant="auth" />,
      lazy: async () => {
        const { default: OAuthErrorPage } = await import("@/src/pages/oauth-error");
        return { Component: OAuthErrorPage };
      },
    },
    {
      path: "/app/pending",
      hydrateFallbackElement: <ReadmatesRouteLoading label="승인 상태를 확인하는 중" variant="member" />,
      lazy: async () => {
        const { default: PendingApprovalPage } = await import("@/src/pages/pending-approval");

        function PendingApprovalRouteElement() {
          return (
            <RequireAuth>
              <PendingApprovalPage />
            </RequireAuth>
          );
        }

        return { Component: PendingApprovalRouteElement };
      },
    },
    {
      path: "/clubs/:clubSlug/app/pending",
      loader: loadMemberAppAuth,
      hydrateFallbackElement: <ReadmatesRouteLoading label="승인 상태를 확인하는 중" variant="member" />,
      lazy: async () => {
        const { PendingApprovalRoute } = await import("@/features/auth/route/pending-approval-route");

        function PendingApprovalRouteElement() {
          const { auth } = useLoaderData<typeof loadMemberAppAuth>();
          return (
            <RequireAuth>
              <PendingApprovalRoute state={{ status: "ready", auth }} />
            </RequireAuth>
          );
        }

        return { Component: PendingApprovalRouteElement };
      },
    },
  ];
}
