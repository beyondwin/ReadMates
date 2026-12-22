import type {
  FeedbackDocumentV2Fields,
  FeedbackParticipantV2Fields,
} from "@/features/feedback/api/feedback-contracts";

export type FeedbackDocumentView = FeedbackDocumentV2Fields & {
  documentVersion?: string;
  sessionId: string;
  sessionNumber: number;
  title: string;
  subtitle: string;
  bookTitle: string;
  date: string;
  fileName: string;
  uploadedAt: string;
  metadata: Array<{
    label: string;
    value: string;
  }>;
  observerNotes: string[];
  participants: Array<FeedbackParticipantV2Fields & {
    blockKey?: string;
    number: number;
    name: string;
    role: string;
    style: string[];
    contributions: string[];
    problems: Array<{
      title: string;
      core: string;
      evidence: string;
      interpretation: string;
    }>;
    actionItems: string[];
    revealingQuote: {
      quote: string;
      context: string;
      note: string;
    };
  }>;
};

export type FeedbackUnavailableReason = "forbidden" | "missing" | "invalid";

export type ReflectionRounds = [number, number];

export function readReflectionRounds(state: unknown): ReflectionRounds | undefined {
  if (!state || typeof state !== "object" || !("reflectionRounds" in state)) return;
  const rounds = state.reflectionRounds;
  if (!Array.isArray(rounds) || rounds.length !== 2 || rounds[0] === rounds[1]) return;
  if (rounds.every((n) => Number.isSafeInteger(n) && n > 0)) return [rounds[0], rounds[1]];
}

export type ReadmatesReturnState = {
  reflectionRounds?: ReflectionRounds;
  readmatesReturnTo: string;
  readmatesReturnLabel: string;
  readmatesReturnState?: ReadmatesReturnState;
};

export type ReadmatesReturnTarget = {
  reflectionRounds?: ReflectionRounds;
  href: string;
  label: string;
  state?: ReadmatesReturnState;
};

export const archiveReportReturnTarget: ReadmatesReturnTarget = {
  href: "/app/archive?view=report",
  label: "모임 기록으로 돌아가기",
};

export function appFeedbackHref(sessionId: string, printMode = false) {
  return `/app/feedback/${encodeURIComponent(sessionId)}${printMode ? "/print" : ""}`;
}

export function readmatesReturnState(target: ReadmatesReturnTarget): ReadmatesReturnState {
  const state: ReadmatesReturnState = {
    readmatesReturnTo: target.href,
    readmatesReturnLabel: target.label,
  };

  if (target.reflectionRounds) state.reflectionRounds = target.reflectionRounds;
  if (target.state) {
    state.readmatesReturnState = target.state;
  }

  return state;
}

export function feedbackUnavailableCopy(reason: FeedbackUnavailableReason) {
  if (reason === "invalid") {
    return {
      eyebrow: "피드백 문서",
      title: "피드백 문서 형식을 확인해야 해요.",
      body: "호스트에게 이 회차의 문서를 확인해 달라고 알려 주세요. 수정 후 다시 열어 볼 수 있어요.",
    };
  }
  return reason === "forbidden"
    ? {
        eyebrow: "열람 제한",
        title: "피드백 문서는 정식 멤버에게만 열립니다.",
        body: "둘러보기 멤버나 제한된 멤버는 모임 기록을 읽을 수 있지만, 회차 피드백 문서는 볼 수 없습니다.",
      }
    : {
        eyebrow: "피드백 문서",
        title: "아직 열람 가능한 피드백 문서가 없습니다.",
        body: "호스트가 피드백 문서를 등록하면 이 화면에서 확인할 수 있습니다.",
      };
}

const trailingTimestampPattern = /\s*\[(\d{1,2}(?::\d{2}){1,2})\]\s*$/;

export function splitTrailingTimestamp(text: string): { text: string; time: string | null } {
  const match = trailingTimestampPattern.exec(text);
  if (!match) {
    return { text, time: null };
  }

  return { text: text.slice(0, match.index).trimEnd(), time: match[1] ?? null };
}

export function hasFeedbackGroupSections(document: FeedbackDocumentV2Fields) {
  return Boolean(
    (document.overview?.length ?? 0) > 0 ||
      (document.highlights?.length ?? 0) > 0 ||
      document.groupFeedback ||
      document.trend ||
      (document.followUpQuestions?.length ?? 0) > 0,
  );
}

export const feedbackSectionIds = {
  summary: "feedback-summary",
  highlights: "feedback-highlights",
  group: "feedback-group",
  trend: "feedback-trend",
};

export function feedbackParticipantAnchor(participant: { number: number }) {
  return `feedback-participant-${participant.number}`;
}
