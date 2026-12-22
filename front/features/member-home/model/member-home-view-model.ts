import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import type { CurrentSessionResponse } from "@/shared/model/current-session-contracts";
import type { CurrentSessionReadPageData, CurrentSessionReadView } from "@/shared/model/current-session-read-view";
import type { NoteFeedItem } from "@/shared/model/notes-feed-model";
import {
  READING_LOOP_LABELS,
  deriveReadingLoopState,
  getReadingLoopNextAction,
  type ReadingLoopMissingWork,
  type ReadingLoopState,
} from "@/shared/model/reading-loop";
import { deriveReadingPace, type ReadingPace } from "@/shared/model/reading-pace";

export type MemberHomeAuth = AuthMeResponse;
export type MemberHomeMembershipStatus = "INVITED" | "VIEWER" | "ACTIVE" | "SUSPENDED" | "LEFT" | "INACTIVE";

export type MemberHomeCurrentSessionView = CurrentSessionResponse;

export type MemberHomeNoteFeedItemView = {
  sessionId: string;
  sessionNumber: number;
  bookTitle: string;
  date: string;
  authorName: string | null;
  authorShortName: string | null;
  avatarKey: string;
  kind: "QUESTION" | "ONE_LINE_REVIEW" | "HIGHLIGHT";
  text: string;
};

export type MemberHomeUpcomingSessionView = {
  sessionId: string;
  sessionNumber: number;
  title: string;
  bookTitle: string;
  bookAuthor: string;
  bookImageUrl: string | null;
  date: string;
  startTime: string;
  endTime: string;
  locationLabel: string;
  visibility: "MEMBER" | "PUBLIC";
};

export type HomeRecord = Pick<MemberHomeNoteFeedItemView, "sessionId" | "bookTitle"> & {
  sessionNumber?: number;
  date?: string;
  feedbackReadable?: boolean;
};

export type MemberHomeView = {
  recentRecords?: HomeRecord[];
  auth: MemberHomeAuth;
  current: MemberHomeCurrentSessionView;
  noteFeedItems: MemberHomeNoteFeedItemView[];
  upcomingSessions: MemberHomeUpcomingSessionView[];
};

export type MemberHomeNextReadingAction = {
  state: ReadingLoopState;
  label: string;
  message: string;
  href: string | null;
  ctaLabel: string | null;
  pace: ReadingPace | null;
};

export type MemberHomeNextReadingActionInput = {
  session: CurrentSessionReadPageData["currentSession"];
  isViewer: boolean;
  canWrite: boolean;
  noteFeedItems?: NoteFeedItem[];
  today?: Date;
};

export type MemberHomeFeedbackState = "AVAILABLE" | "LOCKED" | "MISSING" | "UNKNOWN";

export type MemberHomeRecentRecordEntry = {
  sessionId: string;
  sessionNumber: number;
  bookTitle: string;
  date: string;
  kindLabels: string[];
  href: string;
  feedbackHref: string;
  feedbackState: MemberHomeFeedbackState;
  feedbackStatusLabel: string;
  returnStateLabel: string;
  summary: string;
};

export type MemberHomeRecentRecordEntryOptions = {
  feedbackStates?: ReadonlyMap<string, MemberHomeFeedbackState>;
};

const NOTE_KIND_LABELS: Record<NoteFeedItem["kind"], string> = {
  QUESTION: "질문",
  ONE_LINE_REVIEW: "한줄평",
  LONG_REVIEW: "서평",
  HIGHLIGHT: "하이라이트",
};

const MEMBER_HOME_FEEDBACK_STATUS_LABELS: Record<MemberHomeFeedbackState, string> = {
  AVAILABLE: "피드백 문서를 바로 열 수 있습니다.",
  MISSING: "아직 열람 가능한 피드백 문서가 없습니다.",
  LOCKED: "피드백 문서는 정식 멤버에게만 열립니다.",
  UNKNOWN: "피드백 문서는 열람 화면에서 확인합니다.",
};

export function getMemberHomeRecentRecordEntry(
  noteFeedItems: NoteFeedItem[],
  options: MemberHomeRecentRecordEntryOptions = {},
): MemberHomeRecentRecordEntry | null {
  const first = noteFeedItems[0];
  if (!first) {
    return null;
  }

  const sameSessionItems = noteFeedItems.filter((item) => item.sessionId === first.sessionId);
  const kindLabels = Array.from(new Set(sameSessionItems.map((item) => NOTE_KIND_LABELS[item.kind])));
  const feedbackState = options.feedbackStates?.get(first.sessionId) ?? "UNKNOWN";

  return {
    sessionId: first.sessionId,
    sessionNumber: first.sessionNumber,
    bookTitle: first.bookTitle,
    date: first.date,
    kindLabels,
    href: `/app/sessions/${encodeURIComponent(first.sessionId)}`,
    feedbackHref: `/app/feedback/${encodeURIComponent(first.sessionId)}`,
    feedbackState,
    feedbackStatusLabel: MEMBER_HOME_FEEDBACK_STATUS_LABELS[feedbackState],
    returnStateLabel: "지난 모임 회고",
    summary: `${first.bookTitle}의 기록과 피드백을 이어 읽을 수 있어요.`,
  };
}

export function memberHomeViewFromRouteData(view: MemberHomeView): MemberHomeView {
  return view;
}

function missingWorkForMemberHome(
  session: NonNullable<CurrentSessionReadPageData["currentSession"]>,
): ReadingLoopMissingWork {
  if (session.myRsvpStatus === "NO_RESPONSE") {
    return "RSVP";
  }

  if (!session.myCheckin) {
    return "CHECKIN";
  }

  if (session.myQuestions.length < 2) {
    return "QUESTION";
  }

  if (!session.myOneLineReview && !session.myLongReview) {
    return "REFLECTION";
  }

  return "ARCHIVE";
}

export function getMemberHomeNextReadingAction({
  session,
  isViewer,
  canWrite,
  noteFeedItems = [],
  today = new Date(),
}: MemberHomeNextReadingActionInput): MemberHomeNextReadingAction {
  const state = deriveReadingLoopState({
    hasCurrentSession: session !== null,
    memberCanWrite: canWrite,
    memberRsvpStatus: session?.myRsvpStatus ?? undefined,
    memberHasCheckin: session ? session.myCheckin !== null : undefined,
    memberQuestionCount: session?.myQuestions.length,
    minimumQuestionCount: 2,
    sessionDate: session?.date,
    today,
    memberHasReflection: session ? !canWrite || session.myOneLineReview !== null || session.myLongReview !== null : undefined,
    archiveItemCount: noteFeedItems.length,
  });

  const pace =
    session && canWrite && (state === "MEMBER_PREP_REQUIRED" || state === "SESSION_READY")
      ? deriveReadingPace({
          readingProgress: session.myCheckin?.readingProgress ?? 0,
          sessionDate: session.date,
          today,
        })
      : null;

  if (!session) {
    return {
      state,
      label: READING_LOOP_LABELS[state],
      message: isViewer ? "다음 모임이 열리면 읽기 전용으로 확인할 수 있어요." : "호스트가 모임을 열면 준비를 시작합니다.",
      href: null,
      ctaLabel: null,
      pace: null,
    };
  }

  if (!canWrite && state !== "ARCHIVE_AVAILABLE") {
    return {
      state,
      label: READING_LOOP_LABELS[state],
      message: "모임을 읽고 함께 읽기를 확인할 수 있어요.",
      href: "/app/session/current",
      ctaLabel: "모임 읽기",
      pace: null,
    };
  }

  if (state === "MEMBER_PREP_REQUIRED") {
    const missing = missingWorkForMemberHome(session);
    const action = getReadingLoopNextAction({ state, missing });

    if (missing === "RSVP") {
      return {
        state,
        label: READING_LOOP_LABELS[state],
        message: "참석 여부를 알려 주세요.",
        href: action.href,
        ctaLabel: action.label,
        pace,
      };
    }

    if (missing === "CHECKIN") {
      return {
        state,
        label: READING_LOOP_LABELS[state],
        message: "읽기 진행률을 남겨 주세요.",
        href: action.href,
        ctaLabel: action.label,
        pace,
      };
    }

    if (missing === "QUESTION") {
      return {
        state,
        label: READING_LOOP_LABELS[state],
        message: `질문 ${2 - session.myQuestions.length}개를 더 준비해 주세요.`,
        href: action.href,
        ctaLabel: action.label,
        pace,
      };
    }
  }

  if (state === "REFLECTION_DUE") {
    const action = getReadingLoopNextAction({ state, missing: "REFLECTION" });

    return {
      state,
      label: READING_LOOP_LABELS[state],
      message: "모임 후 한줄평이나 서평을 남겨 주세요.",
      href: action.href,
      ctaLabel: action.label,
      pace,
    };
  }

  if (state === "ARCHIVE_AVAILABLE") {
    const action = getReadingLoopNextAction({ state, missing: "ARCHIVE" });

    return {
      state,
      label: READING_LOOP_LABELS[state],
      message: "최근 보존된 기록을 이어 읽을 수 있어요.",
      href: action.href,
      ctaLabel: action.label,
      pace,
    };
  }

  const action = getReadingLoopNextAction({ state, missing: "NONE" });

  return {
    state,
    label: READING_LOOP_LABELS[state],
    message: "준비가 정리되었습니다. 모임 전까지 수정할 수 있어요.",
    href: action.href,
    ctaLabel: action.label,
    pace,
  };
}

// Display only. The deadline does not close the editor or change the next action.
export function questionDeadlinePassed(deadline: string | null | undefined, now = new Date()): boolean {
  return Date.parse(deadline ?? "") < now.getTime();
}

export type HomeDraftHint ={ kind: "questions"; needsAttention?: boolean };
type HomePreparation = Pick<CurrentSessionReadView, "myRsvpStatus" | "myQuestions"> &
  Partial<Pick<CurrentSessionReadView, "myCheckin">>;

// Home follows the open meeting's registered work. A calendar date or a private
// draft cannot complete the preparation goal or imply that the meeting closed.
export function homePreparationAction(
  session: HomePreparation,
  draftHint?: HomeDraftHint,
): { label: string; href: string; emphasizeRsvp?: boolean } {
  const write = "/app/session/current?panel=write";
  const board = "/app/session/current?panel=board";
  if (draftHint) {
    return { label: draftHint.needsAttention ? "저장 상태 확인" : "질문 이어 쓰기", href: write };
  }
  if (!session.myRsvpStatus || session.myRsvpStatus === "NO_RESPONSE") {
    return { label: "질문 쓰기", href: write, emphasizeRsvp: true };
  }
  if (session.myRsvpStatus === "DECLINED") return { label: "모임 질문 읽기", href: board };
  if (!session.myCheckin) return { label: "읽은 분량 남기기", href: "/app/session/current?panel=progress" };
  if (!session.myQuestions.length) return { label: "첫 질문 쓰기", href: write };
  if (session.myQuestions.length === 1) {
    const slot = session.myQuestions[0].priority === 1 ? 2 : 1;
    return { label: "한 개 더 쓰기", href: write + "&question=" + slot };
  }
  return { label: "모두의 질문 읽기", href: board };
}
