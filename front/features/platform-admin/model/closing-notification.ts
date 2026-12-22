import { closingSessionId, type AdminClubClosingRiskItem } from "./platform-admin-club-operations-model";
import { formatObservationTime } from "./platform-admin-operations-model";
import type { ClosingNotificationIssue } from "./platform-admin-domain-types";

type Risk = Pick<AdminClubClosingRiskItem, "primaryBlocker" | "notificationIssue" | "ledgerState">;
export type ClosingNotice = {
  step: string;
  label: string;
  advice: string;
  evidence: string;
  href?: string;
  action?: string;
};

function diagnosis(issue: ClosingNotificationIssue) {
  switch (issue.reason) {
    case "NOT_REQUESTED":
      return { label: "기록 공지 전", advice: "호스트가 출석 명단과 수신 대상을 확인한 뒤 기록을 공지할 차례예요." };
    case "SOURCE_UNAVAILABLE":
      return { label: "공지 원문 확인 필요", advice: "원문이 바뀌었거나 열 수 없어 메일을 생략했어요. 호스트에게 최신 기록과 열람 범위 확인을 요청하세요." };
    case "NO_DELIVERY":
      return { label: "실제 전달 0건", advice: "앱 등록과 메일 수락이 모두 없어요. 호스트에게 출석 명단과 발송 채널 확인을 요청하세요." };
    case "RELAY_PENDING":
      return { label: "공지 중계 중", advice: "아직 전달 결과가 없어요. 같은 공지를 다시 보내지 마세요." };
    case "RELAY_FAILED":
      return { label: "공지 중계 실패", advice: "메일 처리 전 단계예요. 중계 오류와 다음 시도 시각을 확인하세요." };
    case "RELAY_STOPPED":
      return { label: "공지 중계 중단", advice: "운영자가 중계 오류를 확인해야 해요. 메일 재처리로 해결할 수 없어요." };
    case "RETRY_SCHEDULED":
      return { label: "메일 재시도 대기", advice: "자동으로 다시 시도해요. 같은 공지를 새로 보내지 마세요." };
    case "EMAIL_PENDING":
      return { label: "메일 처리 중", advice: "메일 처리 결과를 기다리고 있어요. 같은 공지를 다시 보내지 마세요." };
    case "EMAIL_OVERDUE":
      return { label: `메일 지연 ${issue.overdueEmails}건`, advice: "예정 시각을 5분 이상 넘겼어요. 메일 작업자가 실행 중인지 확인하세요." };
    case "EMAIL_UNKNOWN":
      return { label: `메일 수락 여부 불명 ${issue.unknownEmails}건`, advice: "중복 발송을 막기 위해 보류했어요. 메일 서비스 기록을 확인하기 전에는 다시 보내지 마세요." };
    case "EMAIL_STOPPED":
      return { label: `메일 중단 ${issue.stoppedEmails}건`, advice: "오류를 확인한 뒤 중단된 메일만 복구하세요. 자동 재시도 대기 건은 그대로 둡니다." };
    case "CHECK_DELIVERY":
      return { label: "전달 내역 확인 중", advice: "공지 중계는 끝났지만 전달 수를 확인할 수 없어요. 같은 공지를 다시 보내기 전에 내역을 확인하세요." };
    default:
      return undefined;
  }
}

export function closingNotice(risk: Risk, clubId: string, canInspect: boolean): ClosingNotice | undefined {
  const issue = risk.notificationIssue;
  if (!issue || risk.primaryBlocker !== "MEMBER_NOTIFICATION_REQUIRED" || risk.ledgerState === "RESOLVED") return;
  const message = diagnosis(issue);
  if (!message) return;

  const eventId = closingSessionId(issue.eventId);
  const stopped = issue.reason === "EMAIL_STOPPED" && issue.stoppedEmails > 0;
  const evidence = [];
  if (issue.overdueEmails && issue.oldestOverdueMinutes != null) {
    const extra = stopped ? `지연 ${issue.overdueEmails}건 · ` : "";
    evidence.push(`${extra}최장 ${issue.oldestOverdueMinutes}분 경과`);
  } else if (issue.nextAttemptAt) {
    evidence.push("처리 예정 " + formatObservationTime(issue.nextAttemptAt));
  }
  if (issue.unknownEmails && stopped) evidence.push(`수락 여부 불명 ${issue.unknownEmails}건 별도 보류`);
  if (eventId) evidence.push("요청 " + eventId.slice(0, 8));
  const step = ["RETRY_SCHEDULED", "EMAIL_PENDING", "RELAY_PENDING"].includes(issue.reason) ? "처리 대기"
    : ["NOT_REQUESTED", "SOURCE_UNAVAILABLE", "NO_DELIVERY"].includes(issue.reason) ? "호스트 확인" : "점검 필요";
  const notice = { ...message, step, evidence: evidence.join(" · ") };
  if (!canInspect || !clubId || !eventId || ["SOURCE_UNAVAILABLE", "NO_DELIVERY", "NOT_REQUESTED"].includes(issue.reason)) return notice;
  const params = new URLSearchParams({ clubId, eventId, review: stopped ? "stopped" : "inspect" });
  return { ...notice, href: "/admin/notifications?" + params, action: stopped ? "중단 메일 확인" : "요청 내역 확인" };
}
