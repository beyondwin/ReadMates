import type { PrivateDraft } from "../model/question-draft-state";
import { MeetingHeading } from "./meeting-heading";
import { MeetingPaper } from "./meeting-paper";
import { MeetingAttendance, MeetingOverview, ViewerMeetingOverview, type MeetingTarget } from "./meeting-overview";
import { OneLineReviewPanel } from "./one-line-review-panel";
import { type CSSProperties, type KeyboardEvent, useEffect, useState } from "react";
import { MobileCurrentSessionBoard, type MobileSessionTab } from "@/features/current-session/ui/current-session-mobile";
import { QuestionEditor, type QuestionInput } from "@/features/current-session/ui/current-session-question-editor";
import { initialQuestionInputs } from "@/features/current-session/ui/current-session-question-editor-utils";
import {
  BoardLongReviews,
  BoardQuestions,
  CheckinPanel,
  LongReviewPanel,
  MyStatusCard,
  RosterList,
  RsvpPanel,
  SessionMeta,
} from "@/features/current-session/ui/current-session-panels";
import type {
  CurrentSessionAuth,
  CurrentSession,
  CurrentSessionInternalLinkProps,
  CurrentSessionPageData,
  InternalLinkComponent,
  RsvpStatus,
  RsvpUpdateStatus,
  SaveScope,
  SaveState,
} from "@/features/current-session/ui/current-session-types";
import {
  buildQuestionPayload,
  countWrittenQuestions,
  createAddedQuestionInput,
  getAddQuestionValidationMessage,
  type CurrentSessionQuestionPayloadItem,
  getQuestionPayloadValidationMessage,
  getRemoveQuestionValidationMessage,
} from "@/features/current-session/model/current-session-form-model";
import {
  getBlockedWriteValidationMessage,
  getCurrentSessionAccessState,
  getCurrentSessionBoardTabs,
  getCurrentSessionMemberNotice,
  getCurrentSessionReadingLoopSummary,
  type CurrentSessionBoardTab,
} from "@/features/current-session/model/current-session-view-model";
import { ReaderIcon } from "@readmates/design-system";

const emptySaveStatuses: Record<SaveScope, SaveState> = {
  rsvp: "idle",
  checkin: "idle",
  question: "idle",
  longReview: "idle",
  oneLineReview: "idle",
};

export type CurrentSessionSaveActions = {
  updateRsvp: (status: RsvpUpdateStatus) => Promise<void>;
  saveCheckin: (readingProgress: number) => Promise<void>;
  saveQuestions: (questions: CurrentSessionQuestionPayloadItem[]) => Promise<void>;
  saveLongReview: (body: string) => Promise<void>;
  saveOneLineReview: (text: string) => Promise<void>;
};

function AnchorInternalLink({ href, children, ...props }: CurrentSessionInternalLinkProps) {
  return (
    <a {...props} href={href}>
      {children}
    </a>
  );
}

type DraftKind = "question" | "longReview" | "oneLineReview";
type PreparationDrafts = {
  read: (kind: DraftKind) => string[] | undefined;
  write: (kind: DraftKind, values: string[]) => void;
  clear: (kind: DraftKind) => void;
};

type CurrentSessionPageProps = {
  panel?: string | null;
  questionNumber?: number;
  privateDraft?: PrivateDraft;
  drafts?: PreparationDrafts;
  auth?: CurrentSessionAuth;
  data: CurrentSessionPageData;
  actions?: CurrentSessionSaveActions;
  internalLinkComponent: InternalLinkComponent;
  onSaveSuccess?: () => void;
};

export function CurrentSessionPage({
  drafts,
  privateDraft,
  panel,
  questionNumber = 1,
  auth,
  data,
  actions,
  internalLinkComponent,
  onSaveSuccess,
}: CurrentSessionPageProps) {
  if (data.currentSession === null) {
    return <CurrentSessionEmpty auth={auth} internalLinkComponent={internalLinkComponent} />;
  }

  return (
    <CurrentSessionBoard
      key={data.currentSession.sessionId}
      internalLinkComponent={internalLinkComponent}
      privateDraft={privateDraft}
      drafts={drafts}
      panel={panel}
      questionNumber={questionNumber}
      session={data.currentSession}
      auth={auth}
      actions={actions}
      onSaveSuccess={onSaveSuccess}
    />
  );
}

export default CurrentSessionPage;

export function CurrentSessionEmpty({
  auth,
  internalLinkComponent: InternalLink = AnchorInternalLink,
}: {
  auth?: CurrentSessionAuth;
  internalLinkComponent?: InternalLinkComponent;
}) {
  const { canWrite, isHost } = getCurrentSessionAccessState(auth);
  const canCreate = canWrite && isHost;
  const guidance = canCreate
    ? "회차를 등록한 뒤 모임을 시작해야 참여 멤버가 참석 여부와 질문을 남길 수 있어요."
    : canWrite
      ? "호스트가 모임을 시작하면 참여 멤버는 참석 여부와 읽기 진행률, 질문을 남길 수 있어요."
      : "호스트가 모임을 시작하면 이곳에서 읽기 전용으로 볼 수 있어요.";

  return (
    <main className="nr-between">
      <header>
        <div>
          <p className="eyebrow">이번 모임</p>
          <h1 className="h1">아직 열린 모임이 없습니다</h1>
          <p>{guidance}</p>
          {canCreate && (
            <InternalLink href="/app/host/sessions/new" className="nr-write">새 모임 만들기</InternalLink>
          )}
        </div>
        <span className="nr-book-fish" aria-hidden="true" />
      </header>
      <InternalLink href="/app/archive">모임 기록 보기 <ReaderIcon name="next" size={18} /></InternalLink>
      <InternalLink href="/app/notes">클럽 노트 <ReaderIcon name="next" size={18} /></InternalLink>
    </main>
  );
}

export function CurrentSessionBoard({
  internalLinkComponent: InternalLink = AnchorInternalLink,
  drafts,
  privateDraft,
  panel,
  questionNumber = 1,
  session,
  auth,
  actions,
  onSaveSuccess,
}: {
  session: CurrentSession;
  internalLinkComponent?: InternalLinkComponent;
  panel?: string | null;
  questionNumber?: number;
  privateDraft?: PrivateDraft;
  drafts?: PreparationDrafts;
  auth?: CurrentSessionAuth;
  actions?: CurrentSessionSaveActions;
  onSaveSuccess?: () => void;
}) {
  const [rsvp, setRsvp] = useState<RsvpStatus>(session.myRsvpStatus ?? "NO_RESPONSE");
  const [readingProgress, setReadingProgress] = useState(session.myCheckin?.readingProgress ?? 0);
  const [localInputs, setQuestionInputs] = useState<QuestionInput[]>(
    () =>
      drafts?.read("question")?.map((text, index) => ({ clientId: "draft-" + index, text })) ??
      initialQuestionInputs(session.myQuestions),
  );
  const questionInputs = privateDraft?.inputs ?? localInputs;
  const [questionValidationMessage, setQuestionValidationMessage] = useState("");
  const [longReview, setLongReview] = useState(
    () => drafts?.read("longReview")?.[0] ?? session.myLongReview?.body ?? "",
  );
  const [oneLineReview, setOneLineReview] = useState(
    () => drafts?.read("oneLineReview")?.[0] ?? session.myOneLineReview?.text ?? "",
  );
  const [saveStatuses, setSaveStatuses] = useState<Record<SaveScope, SaveState>>(emptySaveStatuses);
  const [boardTab, setBoardTab] = useState<CurrentSessionBoardTab>(panel === "reviews" ? "longReviews" : "questions");
  const [mobileTab, setMobileTab] = useState<MobileSessionTab>(!session.capabilities.canViewPersonalState || panel === "reviews" ? "board" : panel === "after" || panel === "board" ? panel : "prep");
  useEffect(() => {
    if (!panel) return;
    window.scrollTo({top:0,behavior:"instant"});
    const field = document.querySelector<HTMLTextAreaElement>(".nr-paper textarea");
    field?.focus({preventScroll:true});
  }, [panel, questionNumber]);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;

    // Mobile browsers may resize only the visual viewport when opening the keyboard.
    let frame = 0;
    const revealEditor = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const field = document.activeElement;
        if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) return;
        if (!field.closest(".rm-current-session-mobile, .nr-paper") || viewport.scale !== 1) return;
        const bounds = field.getBoundingClientRect();
        const top = viewport.offsetTop + 80;
        const bottom = viewport.offsetTop + viewport.height - 88;
        if (bounds.top >= top && bounds.bottom <= bottom) return;

        const target = Math.max(top, (top + bottom - bounds.height) / 2);
        window.scrollBy({ top: bounds.top - target, behavior: "instant" });
      });
    };
    viewport.addEventListener("resize", revealEditor);
    return () => {
      cancelAnimationFrame(frame);
      viewport.removeEventListener("resize", revealEditor);
    };
  }, []);
  const writtenQuestionCount = countWrittenQuestions(questionInputs);
  const registeredCount = privateDraft ? session.myQuestions.length : writtenQuestionCount;
  const questionStatus = !privateDraft ? saveStatuses.question
    : privateDraft.phase === "submitting" ? "saving" : privateDraft.phase === "submitted" ? "saved" : "idle";
  const accessState = getCurrentSessionAccessState(auth, session.capabilities);
  const { isViewer, canReadFeedback } = accessState;
  const canWrite = accessState.canWrite && actions !== undefined;
  const memberNotice = getCurrentSessionMemberNotice(accessState);
  const boardTabs = getCurrentSessionBoardTabs(session.board);
  const readingLoopSummary = getCurrentSessionReadingLoopSummary({
    rsvp,
    readingProgress,
    writtenQuestionCount: registeredCount,
    oneLineReview,
    longReview,
    canWrite,
    sessionDate: session.date,
  });

  const setSaveStatus = (scope: SaveScope, status: SaveState) => {
    setSaveStatuses((current) => ({ ...current, [scope]: status }));
  };

  const resetSaveStatus = (scope: SaveScope) => {
    setSaveStatuses((current) => (current[scope] === "idle" ? current : { ...current, [scope]: "idle" }));
  };

  const blockReadOnlyWrite = () => {
    if (canWrite) {
      return false;
    }

    const validationMessage = getBlockedWriteValidationMessage({ isViewer });
    if (validationMessage) {
      setQuestionValidationMessage(validationMessage);
    }

    return true;
  };

  const changeQuestions = (next: QuestionInput[]) => {
    if (privateDraft) return privateDraft.edit(next);
    drafts?.write(
      "question",
      next.map((input) => input.text),
    );
    setQuestionInputs(next);
  };

  const updateQuestionInput = (index: number, value: string) => {
    if (!canWrite) {
      return;
    }

    resetSaveStatus("question");
    setQuestionValidationMessage("");
    changeQuestions(
      questionInputs.map((input, currentIndex) => (currentIndex === index ? { ...input, text: value } : input)),
    );
  };

  const addQuestionInput = () => {
    if (blockReadOnlyWrite()) {
      return;
    }

    resetSaveStatus("question");
    const validationMessage = getAddQuestionValidationMessage(questionInputs);
    if (validationMessage) {
      setQuestionValidationMessage(validationMessage);
      return;
    }

    setQuestionValidationMessage("");
    changeQuestions([...questionInputs, createAddedQuestionInput(questionInputs.length, Date.now())]);
  };

  const removeQuestionInput = (index: number) => {
    if (blockReadOnlyWrite()) {
      return;
    }

    resetSaveStatus("question");
    setQuestionValidationMessage("");
    const validationMessage = getRemoveQuestionValidationMessage(questionInputs);
    if (validationMessage) {
      setQuestionValidationMessage(validationMessage);
      return;
    }

    changeQuestions(questionInputs.filter((_, currentIndex) => currentIndex !== index));
  };

  const handleSaveQuestions = () => {
    if (blockReadOnlyWrite()) {
      return;
    }

    const validQuestionPayload = buildQuestionPayload(questionInputs);
    const validationMessage = getQuestionPayloadValidationMessage(validQuestionPayload);

    if (validationMessage) {
      resetSaveStatus("question");
      setQuestionValidationMessage(validationMessage);
      return;
    }

    setQuestionValidationMessage("");
    if (privateDraft) {
      const removed = privateDraft.published.filter(row => row.questionId &&
        !validQuestionPayload.some(item => item.questionId === row.questionId)).length;
      if (removed && !window.confirm(`등록한 질문 ${removed}개와 그 질문에 담긴 생각이 삭제돼요. 계속할까요?`)) return;
      void privateDraft.submit();
      return;
    }
    void runSave("question", () => actions?.saveQuestions(validQuestionPayload));
  };

  const runSave = async (scope: SaveScope, operation: () => Promise<void> | undefined) => {
    if (saveStatuses[scope] === "saving") return;
    const kind = scope === "question" || scope === "longReview" || scope === "oneLineReview" ? scope : null;
    const submitted = kind && drafts?.read(kind);
    setSaveStatus(scope, "saving");

    try {
      await operation();
      if (kind && drafts) {
        if (drafts.read(kind) !== submitted) {
          resetSaveStatus(scope);
          return;
        }
        drafts.clear(kind);
      }
      setSaveStatus(scope, "saved");
      onSaveSuccess?.();
    } catch {
      setSaveStatus(scope, "error");
    }
  };

  const handleRsvp = (status: RsvpUpdateStatus) => {
    if (blockReadOnlyWrite()) {
      return;
    }

    if (saveStatuses.rsvp === "saving") return;
    const previousRsvp = rsvp;
    setRsvp(status);
    setSaveStatus("rsvp", "saving");
    void (async () => {
      try {
        await actions?.updateRsvp(status);
        setSaveStatus("rsvp", "saved");
        onSaveSuccess?.();
      } catch {
        setRsvp(previousRsvp);
        setSaveStatus("rsvp", "error");
      }
    })();
  };

  const handleBoardTab = (tab: CurrentSessionBoardTab) => {
    setBoardTab(tab);
  };

  const focusBoardTab = (tab: CurrentSessionBoardTab) => {
    globalThis.setTimeout(() => {
      document.getElementById(`current-session-board-tab-${tab}`)?.focus();
    }, 0);
  };

  const handleBoardTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys = boardTabs.map((tab) => tab.key);
    const currentIndex = keys.indexOf(boardTab);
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
    setBoardTab(nextTab);
    focusBoardTab(nextTab);
  };

  const handleMobileTab = (tab: MobileSessionTab) => {
    setMobileTab(tab);
  };

  const handleReadingProgressChange = (value: number) => {
    if (!canWrite) {
      return;
    }

    resetSaveStatus("checkin");
    setReadingProgress(value);
  };

  const handleLongReviewChange = (value: string) => {
    if (!canWrite) {
      return;
    }

    resetSaveStatus("longReview");
    drafts?.write("longReview", [value]);
    setLongReview(value);
  };

  const handleOneLineReviewChange = (value: string) => {
    if (!canWrite) {
      return;
    }

    resetSaveStatus("oneLineReview");
    drafts?.write("oneLineReview", [value]);
    setOneLineReview(value);
  };

  const handleSaveCheckin = () => {
    if (blockReadOnlyWrite()) {
      return;
    }

    void runSave("checkin", () => actions?.saveCheckin(readingProgress));
  };

  const handleSaveLongReview = () => {
    if (blockReadOnlyWrite()) {
      return;
    }

    void runSave("longReview", () => actions?.saveLongReview(longReview));
  };

  const handleSaveOneLineReview = () => {
    if (blockReadOnlyWrite()) {
      return;
    }

    void runSave("oneLineReview", () => actions?.saveOneLineReview(oneLineReview));
  };

  function goToMeetingSection(target: MeetingTarget) {
    setMobileTab("prep");
    const tools = [...document.querySelectorAll<HTMLDetailsElement>(".nr-prep-tools")].find(el => el.offsetWidth);
    if (tools) tools.open = true;
    const selectors = {
      rsvp: ".nr-prep-tools .nr-rsvp button",
      progress: '.nr-prep-tools input[type="range"]',
    };
    requestAnimationFrame(() => {
      const field = Array.from(document.querySelectorAll<HTMLElement>(selectors[target])).find(el => el.offsetWidth);
      field?.focus({ preventScroll: true });
      field?.scrollIntoView({ block: "center" });
    });
  }
  useEffect(() => {
    if (panel !== "progress" || !canWrite) return;
    const frame = requestAnimationFrame(() => goToMeetingSection("progress"));
    return () => cancelAnimationFrame(frame);
  }, [panel, canWrite]);
  const attendance = canWrite && drafts ? (
    <MeetingAttendance session={session} rsvp={rsvp} go={goToMeetingSection} />
  ) : null;
  const overview = isViewer ? (
    <ViewerMeetingOverview session={session} internalLinkComponent={InternalLink} />
  ) : canWrite && drafts ? (
    <MeetingOverview session={session} progress={readingProgress} questions={registeredCount}
      isHost={auth?.role === "HOST"} go={goToMeetingSection} internalLinkComponent={InternalLink} />
  ) : null;
  const passagesLink = canWrite && drafts ? (
    <InternalLink className="nr-current-passages" href={"/app/me/reading?book="+session.sessionId}>
      <ReaderIcon name="underline" size={17} />내 밑줄에서 가져오기
    </InternalLink>
  ) : null;
  const linesLink = canWrite && saveStatuses.oneLineReview === "saved" ? (
    <InternalLink className="nr-back-to-lines" href="/app?panel=lines">모두의 한줄평 보기</InternalLink>
  ) : null;

  if (!canWrite && session.capabilities.canViewPersonalState &&
    (panel === "write" || panel === "review" || panel === "after")) {
    return (
      <main className="nr-paper">
        <InternalLink className="nr-paper-back" href="/app/session/current">← 이번 모임</InternalLink>
        <header>
          <p className="eyebrow">{session.bookTitle}</p>
          <h1>이번 모임은 읽기 전용입니다.</h1>
          <p>{memberNotice?.message ?? "이 모임에 참여한 독자만 글을 남길 수 있어요."}</p>
        </header>
        <InternalLink className="nr-paper-back" href="/app/session/current?panel=board">모임 질문 보기 →</InternalLink>
      </main>
    );
  }
  if (panel === "board" || panel === "reviews" ||
      (canWrite && (panel === "write" || panel === "after" || panel === "review"))) {
    return (
      <MeetingPaper
        key={panel + questionNumber}
        panel={panel}
        session={session}
        link={InternalLink}
        writable={canWrite}
        canOpenQuestion={!isViewer}
        questionNumber={questionNumber}
        passages={passagesLink}
        questions={{
          privateDraft, questionInputs, writtenQuestionCount, validationMessage: questionValidationMessage,
          saveStatus: questionStatus, onChangeQuestion: updateQuestionInput,
          onAddQuestion: addQuestionInput, onRemoveQuestion: removeQuestionInput, onSaveQuestions: handleSaveQuestions,
        }}
        backdrop={<><MeetingHeading session={session}>{session.locationLabel && <p>{session.locationLabel}</p>}{attendance}</MeetingHeading>{overview}</>}
        line={<OneLineReviewPanel bookTitle={session.bookTitle} linesLink={linesLink} oneLineReview={oneLineReview} saveStatus={saveStatuses.oneLineReview}
          onChange={handleOneLineReviewChange} onSave={handleSaveOneLineReview} />}
        review={<LongReviewPanel compact longReview={longReview} saveStatus={saveStatuses.longReview}
          onChange={handleLongReviewChange} onSave={handleSaveLongReview} />}
      />
    );
  }

  return (
    <>
      <MobileCurrentSessionBoard
        attendance={attendance}
        overview={overview}
        linesLink={linesLink}
        passagesLink={passagesLink}
        session={session}
        rsvp={rsvp}
        readingProgress={readingProgress}
        onReadingProgressChange={handleReadingProgressChange}
        questionInputs={questionInputs}
        questionValidationMessage={questionValidationMessage}
        onQuestionChange={updateQuestionInput}
        onAddQuestion={addQuestionInput}
        onRemoveQuestion={removeQuestionInput}
        onSaveQuestions={handleSaveQuestions}
        writtenQuestionCount={writtenQuestionCount}
        longReview={longReview}
        onLongReviewChange={handleLongReviewChange}
        oneLineReview={oneLineReview}
        onOneLineReviewChange={handleOneLineReviewChange}
        checkinSaveStatus={saveStatuses.checkin}
        privateDraft={privateDraft}
        questionSaveStatus={questionStatus}
        longReviewSaveStatus={saveStatuses.longReview}
        oneLineReviewSaveStatus={saveStatuses.oneLineReview}
        rsvpSaveStatus={saveStatuses.rsvp}
        onRsvpChange={handleRsvp}
        mobileTab={mobileTab}
        onMobileTabChange={handleMobileTab}
        onSaveCheckin={handleSaveCheckin}
        onSaveLongReview={handleSaveLongReview}
        onSaveOneLineReview={handleSaveOneLineReview}
        memberNotice={memberNotice}
        canWrite={canWrite}
        canReadFeedback={canReadFeedback}
        isViewer={isViewer}
        readingLoopSummary={readingLoopSummary}
      />

      <main className="desktop-only rm-current-session-desktop" data-guest={!session.capabilities.canViewPersonalState}>
        <MeetingHeading session={session}>
          {session.locationLabel && <p>{session.locationLabel}</p>}
          {attendance}
        </MeetingHeading>
        {overview}
        <details className="nr-prep-tools" open={!overview}
          onToggle={event => { if (event.currentTarget.open) privateDraft?.open(); }}>
          <summary>{isViewer ? "내 기록과 참석자" : "모임 준비와 참석자"}</summary>
        <section className="nr-preparation" aria-labelledby="current-session-prep-heading">
          <div className="container">
            <div className="nr-prepare-head">
              <h2 id="current-session-prep-heading" className="h2">{isViewer ? "내 기록" : "모임 준비"}</h2>
              {!isViewer && session.capabilities.canViewPersonalState && <div role="status">
                {readingLoopSummary.label !== "모임 준비" && <strong>{readingLoopSummary.label}</strong>}
                <span>{readingLoopSummary.body}</span>
              </div>}
            </div>
            <div className="ws-grid">
              <div className="stack" style={{ "--stack": "20px" } as CSSProperties}>
                {!canWrite ? (
                  <ReadOnlyMemberNotice message={memberNotice?.message ?? "이번 모임은 읽기 전용입니다."} />
                ) : null}
                <fieldset
                  className="stack"
                  disabled={!canWrite}
                  aria-describedby={!canWrite ? "current-session-read-only-note" : undefined}
                  style={{ "--stack": "20px", border: 0, margin: 0, padding: 0, minWidth: 0 } as CSSProperties}
                >
                  <section aria-labelledby="attendance-rsvp-heading">
                    <div className="rm-sr-only" id="attendance-rsvp-heading" style={{ marginBottom: "10px" }}>
                      참석 여부
                    </div>
                    <RsvpPanel rsvp={rsvp} saveStatus={saveStatuses.rsvp} onRsvp={handleRsvp} disabled={!canWrite} />
                  </section>

                  <section aria-labelledby="reading-record-heading">
                    <div className="rm-sr-only" id="reading-record-heading" style={{ marginBottom: "10px" }}>
                      읽기 진행률
                    </div>
                    <CheckinPanel
                      readingProgress={readingProgress}
                      sessionDate={session.date}
                      saveStatus={saveStatuses.checkin}
                      onReadingProgressChange={handleReadingProgressChange}
                      onSave={handleSaveCheckin}
                      disabled={!canWrite}
                    />
                  </section>

                  <section aria-labelledby="discussion-questions-heading">
                    <div className="eyebrow" id="discussion-questions-heading" style={{ marginBottom: "10px" }}>
                      토론 질문
                    </div>
                    {drafts && canWrite && !privateDraft && (
                      <p className="nr-draft-note">작성 중인 글은 이 탭에 잠시 보관돼요. 저장을 눌러 제출해 주세요.</p>
                    )}
                    {passagesLink}
                    <QuestionEditor
                      variant="desktop"
                      questionInputs={questionInputs}
                      writtenQuestionCount={writtenQuestionCount}
                      validationMessage={questionValidationMessage}
                      privateDraft={privateDraft}
                      saveStatus={questionStatus}
                      onChangeQuestion={updateQuestionInput}
                      onAddQuestion={addQuestionInput}
                      onRemoveQuestion={removeQuestionInput}
                      onSaveQuestions={handleSaveQuestions}
                      disabled={!canWrite}
                    />
                  </section>

                  <OneLineReviewPanel
                    linesLink={linesLink}
                    oneLineReview={oneLineReview}
                    saveStatus={saveStatuses.oneLineReview}
                    onChange={handleOneLineReviewChange}
                    onSave={handleSaveOneLineReview}
                    disabled={!canWrite}
                  />

                  <LongReviewPanel
                    longReview={longReview}
                    saveStatus={saveStatuses.longReview}
                    onChange={handleLongReviewChange}
                    onSave={handleSaveLongReview}
                    disabled={!canWrite}
                  />
                </fieldset>
              </div>

              <aside className="stack" style={{ "--stack": "20px" } as CSSProperties}>
                <MyStatusCard
                  rsvp={rsvp}
                  readingProgress={readingProgress}
                  writtenQuestionCount={registeredCount}
                  hasOneLineReview={Boolean(oneLineReview.trim())}
                />

                <SessionMeta session={session} />

                <RosterList session={session} />
              </aside>
            </div>
          </div>
        </section>

        <hr className="divider" style={{ margin: "48px 0 0" }} />

        <section className="nr-shared-reading">
          <div className="container">
            <div className="row-between" style={{ alignItems: "flex-start", marginBottom: "18px" }}>
              <div className="row" style={{ gap: "10px", flexWrap: "wrap" }}>
                <ReaderIcon name="talk" />
                <span className="small" style={{ color: "var(--text-3)" }}>
                  함께 읽기 · 다른 멤버의 기록
                </span>
              </div>
              <div
                className="row"
                aria-label="함께 읽기"
                onKeyDown={handleBoardTabKeyDown}
                style={{
                  gap: "4px",
                  background: "var(--bg)",
                  padding: "4px",
                  borderRadius: "999px",
                  border: "1px solid var(--line)",
                  flexWrap: "wrap",
                  justifyContent: "flex-end",
                }}
              >
                {boardTabs.map((tab) => (
                  <button
                    key={tab.key}
                    id={`current-session-board-tab-${tab.key}`}
                    type="button"
                    aria-pressed={boardTab === tab.key}
                    onClick={() => handleBoardTab(tab.key)}
                    style={{
                      minHeight: "44px",
                      padding: "0 14px",
                      fontSize: "var(--type-size-control)",
                      borderRadius: "999px",
                      background: boardTab === tab.key ? "var(--accent-soft)" : "transparent",
                      color: boardTab === tab.key ? "var(--accent)" : "var(--text-2)",
                      fontWeight: boardTab === tab.key ? 720 : 540,
                    }}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {boardTab === "questions" ? <BoardQuestions questions={session.board.questions} /> : null}
            {boardTab === "longReviews" ? <BoardLongReviews longReviews={session.board.longReviews} /> : null}
          </div>
        </section>
        </details>
      </main>
    </>
  );
}

function ReadOnlyMemberNotice({ message }: { message: string }) {
  return (
    <div className="surface-quiet" role="note" id="current-session-read-only-note" style={{ padding: "16px 18px" }}>
      <p className="eyebrow" style={{ margin: 0 }}>
        읽기 전용
      </p>
      <p className="small" style={{ color: "var(--text-2)", margin: "8px 0 0" }}>
        {message}
      </p>
    </div>
  );
}
