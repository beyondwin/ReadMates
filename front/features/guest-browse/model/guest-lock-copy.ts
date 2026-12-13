export type GuestLockKind = "feedback" | "settings" | "notifications" | "member";

export const lockCopy: Record<GuestLockKind, { title: string; description: string }> = {
  feedback: {
    title: "정식 멤버에게 열립니다",
    description: "이미 멤버라면 로그인해 주세요. 처음이라면 클럽에 가입하고 호스트의 승인을 받은 뒤 피드백을 읽을 수 있어요.",
  },
  settings: {
    title: "정식 멤버에게 열립니다",
    description: "계정 설정은 정식 멤버가 된 뒤 이어서 관리할 수 있습니다.",
  },
  notifications: {
    title: "정식 멤버에게 열립니다",
    description: "알림과 수신 설정은 정식 멤버가 된 뒤 이어서 관리할 수 있습니다.",
  },
  member: {
    title: "정식 멤버에게 열립니다",
    description: "이 공간은 정식 멤버가 된 뒤 이어서 볼 수 있습니다.",
  },
};
