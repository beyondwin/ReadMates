export const actionLabels = { SUSPEND: "클럽 정지", RESTORE: "클럽 복구", TRANSFER: "호스트 이관" };
export const reasons = {
  HOST_REQUEST: "호스트 요청",
  POLICY: "운영 정책 위반",
  RESOLVED: "정지 사유 해소",
  SUCCESSION: "기존 호스트의 인계 요청",
};
export type ClubAction = keyof typeof actionLabels;
export type ClubCommand = { action: ClubAction; reason: keyof typeof reasons; from: string; to: string };
export type ClubReview = ClubCommand & { name: string; slug: string; confirmation: string };
export const impact = {
  SUSPEND:
    "멤버와 호스트의 클럽 접근이 중단되고 공개 소개와 기록이 숨겨집니다. 소속과 기록은 보존됩니다. 이미 진행 중인 발송은 취소되지 않습니다.",
  RESTORE:
    "멤버와 호스트가 다시 접근할 수 있습니다. 기존 공개 설정과 소개 동의에 따라 공개 페이지와 목록이 다시 열립니다.",
  TRANSFER:
    "기존 호스트는 멤버가 되고 새 호스트는 초대·승인·기록 공개 권한을 받습니다. 두 사람의 글과 출석 기록은 그대로 유지됩니다.",
};
