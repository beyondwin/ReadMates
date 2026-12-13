import type { AdminCapability } from "@/features/platform-admin/model/platform-admin-permissions";

export type AdminRouteGroup = "command" | "operations" | "review";
export type AdminRouteStatus = "ready" | "coming_soon";
export type AdminRouteSlice =
  | "S1" | "S2" | "S3" | "S4" | "S5" | "S6" | "S7" | "S8" | "S9" | "S10";

export type AdminRouteDescriptor = {
  path: string;
  label: string;
  group: AdminRouteGroup;
  groupLabel: string;
  slice: AdminRouteSlice;
  status: AdminRouteStatus;
  requiredCapability: AdminCapability;
  comingSoon?: {
    title: string;
    summary: string;
    bullets: ReadonlyArray<string>;
    docHref: string;
  };
};

export const ADMIN_ROUTES: ReadonlyArray<AdminRouteDescriptor> = [
  {
    path: "today",
    label: "오늘의 운영",
    group: "command",
    groupLabel: "운영 현황",
    slice: "S1",
    status: "ready",
    requiredCapability: "view_today",
  },
  {
    path: "clubs",
    label: "클럽 목록",
    group: "command",
    groupLabel: "운영 현황",
    slice: "S1",
    status: "ready",
    requiredCapability: "view_clubs",
  },
  {
    path: "health",
    label: "서비스 상태",
    group: "operations",
    groupLabel: "문제 처리",
    slice: "S2",
    status: "ready",
    requiredCapability: "view_health",
  },
  {
    path: "notifications",
    label: "알림 발송",
    group: "operations",
    groupLabel: "문제 처리",
    slice: "S5",
    status: "ready",
    requiredCapability: "view_notifications",
  },
  {
    path: "ai-ops",
    label: "AI 작업",
    group: "operations",
    groupLabel: "문제 처리",
    slice: "S1",
    status: "ready",
    requiredCapability: "view_ai_ops",
  },
  {
    path: "support",
    label: "지원 권한",
    group: "operations",
    groupLabel: "문제 처리",
    slice: "S1",
    status: "ready",
    requiredCapability: "view_support",
  },
  {
    path: "audit",
    label: "감사 기록",
    group: "review",
    groupLabel: "이력과 분석",
    slice: "S7",
    status: "ready",
    requiredCapability: "view_audit",
  },
  {
    path: "analytics",
    label: "이용 분석",
    group: "review",
    groupLabel: "이력과 분석",
    slice: "S8",
    status: "ready",
    requiredCapability: "view_analytics",
  },
];

export const ADMIN_CLUB_DETAIL_ROUTE: AdminRouteDescriptor = {
  path: "clubs/:clubId",
  label: "클럽 상세",
  group: "command",
  groupLabel: "운영 현황",
  slice: "S1",
  status: "ready",
  requiredCapability: "view_club_detail",
};
