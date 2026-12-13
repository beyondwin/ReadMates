import type { FirstHostOnboardingState, PlatformAdminClubPublicVisibility, PlatformAdminClubStatus, PlatformAdminRole } from "./platform-admin-domain-types";

export const clubStatus: Record<PlatformAdminClubStatus, string> = {
  ACTIVE: "운영 중", SUSPENDED: "정지", ARCHIVED: "보관", SETUP_REQUIRED: "설정 필요",
};
export const clubVisibility: Record<PlatformAdminClubPublicVisibility, string> = {
  PUBLIC: "공개", PRIVATE: "비공개",
};
export const firstHost: Record<FirstHostOnboardingState, string> = {
  ASSIGNED: "지정 완료", INVITED: "초대 중", MISSING: "지정 필요",
};
export const platformRole: Record<PlatformAdminRole, string> = {
  OWNER: "소유자", OPERATOR: "운영자", SUPPORT: "지원 담당",
};
