import type { PrivateDraft } from "../../model/question-draft-state";
import { MeetingHeading } from "../meeting-heading";
import type { KeyboardEvent, ReactNode } from "react";
import { Icon } from "@/features/current-session/ui/current-session-primitives";
import type { QuestionInput } from "@/features/current-session/ui/current-session-question-editor";
import type { CurrentSession, RsvpStatus, RsvpUpdateStatus, SaveState } from "@/features/current-session/ui/current-session-types";
import type {
  CurrentSessionReadingLoopSummary,
  getCurrentSessionMemberNotice,
} from "@/features/current-session/model/current-session-view-model";
import { safeExternalHttpsUrl } from "@/shared/security/safe-external-url";
import { MobileBoardSegment } from "./mobile-board-segment";
import { MobilePrepSegment } from "./mobile-prep-segment";
import { MobileRecordsSegment } from "./mobile-records-segment";
import type { MobileSessionTab } from "./mobile-session-tabs";

function focusMobileSessionTab(tab: MobileSessionTab) {
  globalThis.setTimeout(() => {
    document.getElementById(`mobile-session-tab-${tab}`)?.focus();
  }, 0);
}

function handleMobileSessionTabKeyDown(
  event: KeyboardEvent<HTMLDivElement>,
  activeTab: MobileSessionTab,
  onMobileTabChange: (tab: MobileSessionTab) => void,
  tabs: Array<{ key: MobileSessionTab; label: string }>,
) {
  const keys = tabs.map((tab) => tab.key);
  const currentIndex = keys.indexOf(activeTab);
  const lastIndex = keys.length - 1;
  const nextIndex =
    event.key === "ArrowRight"
      ? (currentIndex + 1) % keys.length
      : event.key === "ArrowLeft"
        ? (currentIndex - 1 + keys.length) % keys.length
        : event.key === "Home"
          ? 0
          : event.key === "End"
            ? lastIndex
            : -1;

  if (nextIndex < 0) {
    return;
  }

  event.preventDefault();
  const nextTab = keys[nextIndex];
  onMobileTabChange(nextTab);
  focusMobileSessionTab(nextTab);
}

function ReadOnlyFieldset({ disabled, children }: { disabled: boolean; children: ReactNode }) {
  return (
    <fieldset
      disabled={disabled}
      aria-describedby={disabled ? "mobile-current-session-read-only-note" : undefined}
      style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}
    >
      {children}
    </fieldset>
  );
}

function MobileSuspendedMemberNotice({ message }: { message: string }) {
  return (
    <section className="m-sec">
      <div className="m-card-quiet" role="note" style={{ borderColor: "var(--danger)", color: "var(--danger)" }}>
        <p className="small" style={{ margin: 0 }}>
          {message}
        </p>
      </div>
    </section>
  );
}

function MobileReadOnlyNotice({ message }: { message: string }) {
  return (
    <section className="m-sec">
      <div className="m-card-quiet" role="note" id="mobile-current-session-read-only-note">
        <div className="eyebrow">읽기 전용</div>
        <p className="small" style={{ margin: "6px 0 0" }}>
          {message}
        </p>
      </div>
    </section>
  );
}

export function MobileCurrentSessionBoard({
  attendance,
  overview,
  session,
  rsvp,
  readingProgress,
  onReadingProgressChange,
  privateDraft,
  questionInputs,
  questionValidationMessage,
  onQuestionChange,
  onAddQuestion,
  onRemoveQuestion,
  onSaveQuestions,
  writtenQuestionCount,
  longReview,
  onLongReviewChange,
  oneLineReview,
  onOneLineReviewChange,
  checkinSaveStatus,
  questionSaveStatus,
  longReviewSaveStatus,
  linesLink,
  passagesLink,
  oneLineReviewSaveStatus,
  rsvpSaveStatus,
  onRsvpChange,
  mobileTab,
  onMobileTabChange,
  onSaveCheckin,
  onSaveLongReview,
  onSaveOneLineReview,
  memberNotice,
  canWrite,
  canReadFeedback,
  isViewer,
  readingLoopSummary,
}: {
  attendance?: ReactNode;
  overview?: ReactNode;
  session: CurrentSession;
  rsvp: RsvpStatus;
  readingProgress: number;
  onReadingProgressChange: (value: number) => void;
  privateDraft?: PrivateDraft;
  questionInputs: QuestionInput[];
  questionValidationMessage: string;
  onQuestionChange: (index: number, value: string) => void;
  onAddQuestion: () => void;
  onRemoveQuestion: (index: number) => void;
  onSaveQuestions: () => void;
  writtenQuestionCount: number;
  longReview: string;
  onLongReviewChange: (value: string) => void;
  oneLineReview: string;
  onOneLineReviewChange: (value: string) => void;
  checkinSaveStatus: SaveState;
  questionSaveStatus: SaveState;
  longReviewSaveStatus: SaveState;
  linesLink?: ReactNode;
  passagesLink?: ReactNode;
  oneLineReviewSaveStatus: SaveState;
  rsvpSaveStatus: SaveState;
  onRsvpChange: (status: RsvpUpdateStatus) => void;
  mobileTab: MobileSessionTab;
  onMobileTabChange: (tab: MobileSessionTab) => void;
  onSaveCheckin: () => void;
  onSaveLongReview: () => void;
  onSaveOneLineReview: () => void;
  memberNotice: ReturnType<typeof getCurrentSessionMemberNotice>;
  canWrite: boolean;
  canReadFeedback: boolean;
  isViewer: boolean;
  readingLoopSummary: CurrentSessionReadingLoopSummary;
}) {
  const tabs: Array<{ key: MobileSessionTab; label: string }> = [
    { key: "prep", label: "내 준비" },
    { key: "after", label: "내 기록" },
    { key: "board", label: "함께 읽기" },
  ];
  const meetingUrl = safeExternalHttpsUrl(session.meetingUrl);
  const isSuspended = memberNotice?.kind === "suspended";

  return (
    <main className="mobile-only rm-current-session-mobile m-body" data-testid="current-session-mobile">
      <section className="rm-current-session-mobile__hero">
        <MeetingHeading session={session}>
          {session.locationLabel && <p>{session.locationLabel}</p>}
          {attendance}
        </MeetingHeading>
        {meetingUrl && (!overview || isViewer) ? (
          <a className="rm-current-session-mobile__meeting" href={meetingUrl} target="_blank" rel="noreferrer">
            <span className="m-row" style={{ gap: 6 }}>
              <Icon name="arrow-up-right" size={14} />
              모임 링크 열기
            </span>
            {session.meetingPasscode ? (
              <span className="tiny mono" style={{ color: "var(--text-3)" }}>
                입장 번호 {session.meetingPasscode}
              </span>
            ) : null}
          </a>
        ) : null}
      </section>

      {overview}
      <details className="nr-prep-tools" open={!overview}
          onToggle={event => { if (event.currentTarget.open) privateDraft?.open(); }}>
        <summary>{isViewer ? "내 기록과 참석자" : "모임 준비와 참석자"}</summary>
      {!isViewer && session.capabilities.canViewPersonalState && <section className="m-sec" role="status">
        <div className="m-card-quiet">
          <div className="eyebrow">{readingLoopSummary.label}</div>
          <p className="small" style={{ color: "var(--text-2)", margin: "6px 0 0" }}>
            {readingLoopSummary.body}
          </p>
        </div>
      </section>}

      <div className="rm-current-session-mobile__seg-wrap">
        <div
          className="m-seg"
          role="group"
          aria-label="모임 보기"
          onKeyDown={(event) => handleMobileSessionTabKeyDown(event, mobileTab, onMobileTabChange, tabs)}
        >
          {tabs.map((tab) => (
            <button
              key={tab.key}
              id={`mobile-session-tab-${tab.key}`}
              type="button"
              className="m-seg-btn"
              aria-pressed={mobileTab === tab.key}
              onClick={() => onMobileTabChange(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {memberNotice?.kind === "suspended" ? <MobileSuspendedMemberNotice message={memberNotice.message} /> : null}
      {!canWrite ? <MobileReadOnlyNotice message={memberNotice?.message ?? "이번 모임은 읽기 전용입니다."} /> : null}

      {mobileTab === "prep" ? (
        <ReadOnlyFieldset disabled={!canWrite}>
          <MobilePrepSegment
            passagesLink={passagesLink}
            session={session}
            rsvp={rsvp}
            readingProgress={readingProgress}
            onReadingProgressChange={onReadingProgressChange}
            privateDraft={privateDraft}
            questionInputs={questionInputs}
            questionValidationMessage={questionValidationMessage}
            onQuestionChange={onQuestionChange}
            onAddQuestion={onAddQuestion}
            onRemoveQuestion={onRemoveQuestion}
            onSaveQuestions={onSaveQuestions}
            writtenQuestionCount={writtenQuestionCount}
            checkinSaveStatus={checkinSaveStatus}
            questionSaveStatus={questionSaveStatus}
            rsvpSaveStatus={rsvpSaveStatus}
            onRsvpChange={onRsvpChange}
            onSaveCheckin={onSaveCheckin}
            canWrite={canWrite}
          />
        </ReadOnlyFieldset>
      ) : null}
      {mobileTab === "board" ? <MobileBoardSegment session={session} /> : null}
      {mobileTab === "after" ? (
        <ReadOnlyFieldset disabled={!canWrite}>
          <MobileRecordsSegment
            linesLink={linesLink}
            longReview={longReview}
            onLongReviewChange={onLongReviewChange}
            oneLineReview={oneLineReview}
            onOneLineReviewChange={onOneLineReviewChange}
            longReviewSaveStatus={longReviewSaveStatus}
            oneLineReviewSaveStatus={oneLineReviewSaveStatus}
            onSaveLongReview={onSaveLongReview}
            onSaveOneLineReview={onSaveOneLineReview}
            isViewer={isViewer}
            isSuspended={isSuspended}
            canWrite={canWrite}
            canReadFeedback={canReadFeedback}
          />
        </ReadOnlyFieldset>
      ) : null}
      </details>
    </main>
  );
}
