export type HostAction = "INVITE" | "ASSIGN" | "RESEND";
export type HostState = "MISSING" | "EXPIRED" | "REVOKED" | "INVITED" | "FAILED" | "ASSIGNED" | "BLOCKED";

export type HostStatus = {
  clubId: string;
  state: HostState;
  delivery: "SENT" | "FAILED" | "SKIPPED" | null;
  expiresAt: string | null;
  checkedAt: string;
  actions: HostAction[];
  version: string;
};

export type HostCommand = {
  version: string;
  reason: HostState;
  action: HostAction;
  email: string;
  name: string;
};

export type HostReview = Pick<HostCommand, "name" | "email" | "action"> & {
  clubId: string;
  clubName: string;
  slug: string;
  confirmation: string;
};

export const hostStateLabels: Record<HostState, string> = {
  EXPIRED: "초대 만료", MISSING: "첫 호스트 미지정", REVOKED: "초대 회수",
  INVITED: "수락 대기", FAILED: "초대 메일 발송 실패", ASSIGNED: "지정 완료", BLOCKED: "복구 대상 아님",
};

export function hostInstruction(status: HostStatus) {
  switch (status.state) {
    case "EXPIRED": return "초대 기한이 지났습니다. 새 초대장을 보내거나 기존 계정을 지정하세요.";
    case "REVOKED": return "이전 초대장을 회수했습니다. 새로 초대할 독자를 확인하세요.";
    case "FAILED": return "초대장은 유효하지만 메일을 보내지 못했습니다. 같은 주소로 다시 보낼 수 있습니다.";
    case "INVITED":
      if (status.delivery === "SKIPPED") return "메일을 발송하지 않았습니다. 발송 설정과 초대장 전달 여부를 확인하세요.";
      if (status.delivery !== "SENT") return "초대장은 유효합니다. 메일 발송 결과를 확인할 수 없습니다.";
      return "메일을 보냈습니다. 첫 호스트가 초대를 수락하면 운영을 시작할 수 있습니다.";
    case "MISSING": return "클럽 운영을 맡을 첫 호스트를 정하세요.";
    case "BLOCKED": return "이 클럽에서는 첫 호스트를 지정할 수 없습니다. 클럽 상태와 감사 기록을 확인하세요.";
    case "ASSIGNED": return "첫 호스트가 지정되었습니다. 클럽 공개 범위는 유지됩니다.";
  }
}
