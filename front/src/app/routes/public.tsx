import type { QueryClient } from "@tanstack/react-query";
import type { RouteObject } from "react-router";
import { PublicRouteError } from "@/features/public/route/public-route-state";
import { PublicRouteLayout } from "@/src/app/layouts/public-route-layout";
import { NotFoundRoute, RouteErrorBoundary } from "@/src/app/route-error";
import { ReadmatesRouteLoading } from "@/src/pages/readmates-page";

export function publicRoutes(queryClient: QueryClient): RouteObject {
  return {
    id: "public-catch-all-tree",
    errorElement: <RouteErrorBoundary variant="public" />,
    children: [
      {
        path: "/living-archive-preview",
        caseSensitive: true,
        errorElement: <PublicRouteError />,
        hydrateFallbackElement: <ReadmatesRouteLoading label="Living Archive 프리뷰를 불러오는 중" variant="public" />,
        lazy: async () => {
          const [{ default: LivingArchivePreviewPage }, { publicClubLoaderFactory }] = await Promise.all([
            import("@/src/pages/living-archive-preview"),
            import("@/features/public/route/public-route-data"),
          ]);
          return { Component: LivingArchivePreviewPage, loader: publicClubLoaderFactory(queryClient) };
        },
      },
      {
        element: <PublicRouteLayout />,
        children: [
          {
            path: "/",
            errorElement: <PublicRouteError />,
            hydrateFallbackElement: <ReadmatesRouteLoading label="공개 홈을 불러오는 중" variant="public" />,
            lazy: async () => {
              const [{ default: PublicHomePage }, { publicClubLoaderFactory }] = await Promise.all([
                import("@/src/pages/public-home"),
                import("@/features/public/route/public-route-data"),
              ]);
              return { Component: PublicHomePage, loader: publicClubLoaderFactory(queryClient, "directory") };
            },
          },
          {
            path: "/about",
        errorElement: <PublicRouteError />,
        hydrateFallbackElement: <ReadmatesRouteLoading label="클럽 소개를 불러오는 중" variant="public" />,
        lazy: async () => {
          const [{ default: AboutPage }, { publicClubLoaderFactory }] = await Promise.all([
            import("@/src/pages/about"),
            import("@/features/public/route/public-route-data"),
          ]);
          return { Component: AboutPage, loader: publicClubLoaderFactory(queryClient) };
        },
      },
      {
        path: "/records",
        errorElement: <PublicRouteError />,
        hydrateFallbackElement: <ReadmatesRouteLoading label="공개 기록을 불러오는 중" variant="public" />,
        lazy: async () => {
          const [{ default: PublicRecordsPage }, { publicClubLoaderFactory }] = await Promise.all([
            import("@/src/pages/public-records"),
            import("@/features/public/route/public-route-data"),
          ]);
          return { Component: PublicRecordsPage, loader: publicClubLoaderFactory(queryClient) };
        },
      },
      {
        path: "/sessions/:sessionId",
        errorElement: <PublicRouteError />,
        hydrateFallbackElement: <ReadmatesRouteLoading label="공개 모임 기록을 불러오는 중" variant="public" />,
        lazy: async () => {
          const [{ default: PublicSessionPage }, { publicSessionLoaderFactory }] = await Promise.all([
            import("@/src/pages/public-session"),
            import("@/features/public/route/public-route-data"),
          ]);
          return { Component: PublicSessionPage, loader: publicSessionLoaderFactory(queryClient) };
        },
      },
      {
        path: "/clubs/:clubSlug",
        errorElement: <PublicRouteError />,
        hydrateFallbackElement: <ReadmatesRouteLoading label="공개 홈을 불러오는 중" variant="public" />,
        lazy: async () => {
          const [{ default: PublicHomePage }, { publicClubLoaderFactory }] = await Promise.all([
            import("@/src/pages/public-home"),
            import("@/features/public/route/public-route-data"),
          ]);
          return { Component: PublicHomePage, loader: publicClubLoaderFactory(queryClient, "directory") };
        },
      },
      {
        path: "/clubs/:clubSlug/about",
        errorElement: <PublicRouteError />,
        hydrateFallbackElement: <ReadmatesRouteLoading label="클럽 소개를 불러오는 중" variant="public" />,
        lazy: async () => {
          const [{ default: AboutPage }, { publicClubLoaderFactory }] = await Promise.all([
            import("@/src/pages/about"),
            import("@/features/public/route/public-route-data"),
          ]);
          return { Component: AboutPage, loader: publicClubLoaderFactory(queryClient) };
        },
      },
      {
        path: "/clubs/:clubSlug/records",
        errorElement: <PublicRouteError />,
        hydrateFallbackElement: <ReadmatesRouteLoading label="공개 기록을 불러오는 중" variant="public" />,
        lazy: async () => {
          const [{ default: PublicRecordsPage }, { publicClubLoaderFactory }] = await Promise.all([
            import("@/src/pages/public-records"),
            import("@/features/public/route/public-route-data"),
          ]);
          return { Component: PublicRecordsPage, loader: publicClubLoaderFactory(queryClient) };
        },
      },
      {
        path: "/clubs/:clubSlug/sessions/:sessionId",
        errorElement: <PublicRouteError />,
        hydrateFallbackElement: <ReadmatesRouteLoading label="공개 모임 기록을 불러오는 중" variant="public" />,
        lazy: async () => {
          const [{ default: PublicSessionPage }, { publicSessionLoaderFactory }] = await Promise.all([
            import("@/src/pages/public-session"),
            import("@/features/public/route/public-route-data"),
          ]);
          return { Component: PublicSessionPage, loader: publicSessionLoaderFactory(queryClient) };
        },
      },
      {
        path: "/login",
        hydrateFallbackElement: <ReadmatesRouteLoading label="로그인을 준비하는 중" variant="public" />,
        lazy: async () => {
          const { default: LoginPage } = await import("@/src/pages/login");
          return { Component: LoginPage };
        },
      },
      {
        path: "/clubs/:clubSlug/invite/:token",
        hydrateFallbackElement: <ReadmatesRouteLoading label="초대를 확인하는 중" variant="public" />,
        lazy: async () => {
          const { default: InvitePage } = await import("@/src/pages/invite");
          return { Component: InvitePage };
        },
      },
      {
        path: "/invite/:token",
        hydrateFallbackElement: <ReadmatesRouteLoading label="초대를 확인하는 중" variant="public" />,
        lazy: async () => {
          const { default: InvitePage } = await import("@/src/pages/invite");
          return { Component: InvitePage };
        },
      },
      {
        path: "/reset-password/:token",
        hydrateFallbackElement: <ReadmatesRouteLoading label="로그인 안내를 불러오는 중" variant="public" />,
        lazy: async () => {
          const { default: ResetPasswordPage } = await import("@/src/pages/reset-password");
          return { Component: ResetPasswordPage };
        },
      },
          { path: "*", element: <NotFoundRoute variant="public" /> },
        ],
      },
    ],
  };
}
