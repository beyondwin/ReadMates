import { recentHomeRecord } from "../model/member-home-read-view";
import "./guest-visit.css";
import { ReaderAction, ReaderIcon } from "@readmates/design-system";
import { QuestionTable } from "./question-table";
import type { RsvpStatus } from "@/shared/model/current-session-contracts";
import { useState, type CSSProperties, type ReactNode } from "react";
import {
  MemberHomeNextActionPace,
  MobileCurrentSessionCard,
  MobileIcon,
  type MobileIconName,
  MobileTodayActions,
} from "@/features/member-home/ui/member-home-current-session";
import { Link, PlainMemberHomeLink, type MemberHomeLinkComponent } from "@/features/member-home/ui/member-home-link";
import {
  ClubPulse,
  MobileMemberActivity,
  MobileRecentRecordEntry,
  RecentRecordEntry,
  RosterSummary,
} from "@/features/member-home/ui/member-home-records";
import { PrepCard } from "@/features/member-home/ui/prep-card";
import {
  getMemberHomeNextReadingAction,
  type HomeDraftHint,
  getMemberHomeRecentRecordEntry,
} from "@/features/member-home/model/member-home-view-model";
import type {
  MemberHomeReadView,
  MemberHomeRetryHandlers,
  MemberHomeWidgetErrors,
} from "@/features/member-home/model/member-home-read-view";
import type { CurrentSessionReadPageData } from "@/shared/model/current-session-read-view";
import type { NoteFeedItem } from "@/shared/model/notes-feed-model";
import { formatDateLabel, formatMobileTodayLabel, rsvpLabel } from "@/shared/ui/readmates-display";
import { SessionTimingIdentity } from "@/shared/ui/session-identity";

const quickLinks = [
  { label: "피드백 문서", sub: "회차 피드백", href: "/app/archive?view=report", icon: "notes" },
  { label: "안내문", sub: "모임 가이드", href: "/about", icon: "sparkle" },
] satisfies Array<{
  label: string;
  sub: string;
  href: string;
  icon: MobileIconName;
}>;

export default function MemberHome({
  view,
  clubName,
  guestInvitation,
  draftHint,
  readableFeedbackSession,
  linesPanel,
  startOnLines,
  questionNumber,
  onRespond,
  LinkComponent = PlainMemberHomeLink,
  widgetErrors,
  onRetry,
}: {
  view: MemberHomeReadView;
  clubName?: string;
  guestInvitation?: ReactNode;
  draftHint?: HomeDraftHint;
  readableFeedbackSession?: string;
  linesPanel?: ReactNode;
  startOnLines?: boolean;
  questionNumber?: number;
  onRespond?: (status: Exclude<RsvpStatus, "NO_RESPONSE">) => Promise<void>;
  LinkComponent?: MemberHomeLinkComponent;
  widgetErrors?: MemberHomeWidgetErrors;
  onRetry?: MemberHomeRetryHandlers;
}) {
  const { displayName, isHost, noteFeedItems, upcomingSessions, capabilities } = view;
  const [answer, setAnswer] = useState<{ source: MemberHomeReadView["current"]; status: RsvpStatus }>();
  const current =
    view.current.currentSession && answer?.source === view.current
      ? { ...view.current, currentSession: { ...view.current.currentSession, myRsvpStatus: answer.status } }
      : view.current;
  const currentSession = current.currentSession;
  const memberName = displayName ?? "게스트";
  const canWrite = capabilities.canWrite;
  const isViewer = capabilities.canViewPersonalState && !canWrite;
  const feedbackStates = capabilities.canReadFeedback
    ? undefined
    : new Map(noteFeedItems.map((item) => [item.sessionId, "LOCKED" as const]));
  const recentRecordEntry = getMemberHomeRecentRecordEntry(noteFeedItems, { feedbackStates });
  // An unanswered schedule request is not proof that nothing is planned.
  const noMeetingTitle = widgetErrors?.upcoming ? "다음 모임" : "다음 모임을 기다리고 있어요.";

  if (!capabilities.canViewPersonalState || view.viewer || view.suspended) {
    const records = view.recentRecords ?? [];
    return (
      <main className="nr-visit">
        <span className="nr-book-fish" aria-hidden="true" />
        <div>
          <p className="eyebrow">
            {view.suspended ? "멤버십 정지" : view.viewer ? "둘러보기 멤버" : "게스트"}{clubName && <> &nbsp; / &nbsp; {clubName}</>}
          </p>
          {widgetErrors?.current ? (
            <>
              <h1 className="h1">이번 모임</h1>
              <MemberHomeWidgetFailure subject="이번 모임을" error={widgetErrors.current} onRetry={onRetry?.current} />
            </>
          ) : (
            <>
              <h1 className="h1">{currentSession?.bookTitle ?? noMeetingTitle}</h1>
              {currentSession && (
                <p>
                  {currentSession.bookAuthor} · {formatDateLabel(currentSession.date)}
                </p>
              )}
            </>
          )}
          <p role="note">
            {view.suspended ? "멤버십이 일시 정지되어 새 기록을 남길 수 없습니다." : view.viewer
              ? "지금은 읽기 전용이에요. 호스트가 승인하면 참석 여부를 알리고 질문을 쓸 수 있어요."
              : "멤버가 되면 모임에 참석하고 질문을 남길 수 있어요."}
          </p>
          <h2 className="h2">둘러볼 수 있는 기록</h2>
          {widgetErrors?.recentRecords ? (
            <MemberHomeWidgetFailure subject="지난 기록을" error={widgetErrors.recentRecords} onRetry={onRetry?.recentRecords} />
          ) : records.length === 0 && <p>아직 둘러볼 수 있는 모임 기록이 없어요.</p>}
          {records.slice(0, 2).map(({ sessionId: id, bookTitle }) => (
            <LinkComponent className="nr-guest-book" key={id} to={"/app/sessions/" + encodeURIComponent(id)}>
              <strong>{bookTitle}</strong>
              <span>{view.viewer || view.suspended ? "열람 가능" : "게스트 열람 허용"} <ReaderIcon name="next" size={16} /></span>
            </LinkComponent>
          ))}
          <LinkComponent className="nr-all-records" to="/app/archive">
            모임 기록 보기 <ReaderIcon name="book" size={19} />
          </LinkComponent>
          {view.viewer ? (
            <LinkComponent className="nr-write nr-invite" to="/app/pending">
              승인 상태 <ReaderIcon name="next" size={19} />
            </LinkComponent>
          ) : !view.suspended && guestInvitation}
          <nav aria-label="앱 내비게이션">
            {currentSession && <LinkComponent to="/app/session/current">이번 모임 질문</LinkComponent>}
            <LinkComponent to="/app/notes">클럽 노트</LinkComponent>
          </nav>
          {widgetErrors?.upcoming ? (
            <MemberHomeWidgetFailure subject="다음 모임을" error={widgetErrors.upcoming} onRetry={onRetry?.upcoming} />
          ) : upcomingSessions.length > 0 && (
            <details>
              <summary>다음 모임</summary>
              {upcomingSessions.map((item) => (
                <ReaderAction key={item.sessionId} icon="calendar" detail={item.date} end={null}>
                  {item.bookTitle}
                </ReaderAction>
              ))}
            </details>
          )}
        </div>
      </main>
    );
  }

  if (!currentSession && !isViewer) {
    const record = recentHomeRecord(view, widgetErrors);
    const latest = !widgetErrors?.recentNotes && record
      ? noteFeedItems.find(item => item.sessionId === record.sessionId) : undefined;
    const quote =
      latest &&
      (noteFeedItems
        .filter((item) => item.sessionId === latest.sessionId && item.text.length <= 110)
        .sort(
          (a, b) => Number(b.kind === "QUESTION") - Number(a.kind === "QUESTION") || a.text.length - b.text.length,
        )[0] ??
        latest);
    return (
      <main className="nr-between">
        <header>
          <div>
            <p className="eyebrow">{memberName}님의 독서모임</p>
            {widgetErrors?.current ? (
              <>
                <h1 className="h1">이번 모임</h1>
                <MemberHomeWidgetFailure inHeader subject="이번 모임을" error={widgetErrors.current} onRetry={onRetry?.current} />
              </>
            ) : (
              <>
                <h1 className="h1">
                  {upcomingSessions.length ? "다음에 읽을 책" : noMeetingTitle}
                </h1>
                {isHost && (
                  <LinkComponent to="/app/host/sessions/new" className="nr-write">
                    새 모임 만들기 <ReaderIcon name="next" size={18} />
                  </LinkComponent>
                )}
              </>
            )}
            {widgetErrors?.upcoming ? (
              <MemberHomeWidgetFailure inHeader subject="다음 모임을" error={widgetErrors.upcoming} onRetry={onRetry?.upcoming} />
            ) : (
              upcomingSessions.map((item) => (
                <p key={item.sessionId}>
                  <strong>{item.bookTitle}</strong> · {formatDateLabel(item.date)}
                </p>
              ))
            )}
          </div>
          <span className="nr-book-fish" aria-hidden="true" />
        </header>
        {widgetErrors?.recentRecords && (
          <MemberHomeWidgetFailure subject="지난 기록을" error={widgetErrors.recentRecords} onRetry={onRetry?.recentRecords} />
        )}
        {record && (
          <section aria-label="지난 모임 회고">
            <p className="eyebrow">
              지난 모임에서{record.sessionNumber && ` · ${record.sessionNumber}회`}
              {record.date && ` · ${formatDateLabel(record.date)}`}
            </p>
            {quote && quote.text.length <= 110 ? (
              <>
                <h2>{quote.text}</h2>
                <small>
                  {quote.authorName && <span className="rm-sr-only">{quote.authorName} · </span>}
                  {record.bookTitle}
                </small>
              </>
            ) : <h2>{record.bookTitle}</h2>}
            <LinkComponent to={`/app/sessions/${encodeURIComponent(record.sessionId)}`}>
              모임 기록 보기 <ReaderIcon name="next" size={19} />
            </LinkComponent>
            {capabilities.canReadFeedback && (record.feedbackReadable ?? readableFeedbackSession === record.sessionId) && (
              <LinkComponent to={`/app/feedback/${encodeURIComponent(record.sessionId)}`}>
                피드백 문서 보기 <ReaderIcon name="next" size={19} />
              </LinkComponent>
            )}
          </section>
        )}
        {widgetErrors?.recentNotes && (
          <MemberHomeWidgetFailure subject="최근 글을" error={widgetErrors.recentNotes} onRetry={onRetry?.recentNotes} />
        )}
        <LinkComponent to="/app/notes">
          클럽 노트 <ReaderIcon name="next" size={19} />
        </LinkComponent>
        <LinkComponent to="/app/archive">
          모든 모임 기록 <ReaderIcon name="next" size={19} />
        </LinkComponent>
      </main>
    );
  }

  const hasTable = Boolean(canWrite && currentSession && onRespond);
  const previous = view.recentRecords?.find(record => record.sessionId !== currentSession?.sessionId);
  const useArchive = hasTable && (view.recentRecords !== undefined || !!widgetErrors?.recentRecords);
  const More = hasTable ? "details" : "div";
  return (
    <main>
      {canWrite && currentSession && onRespond && (
        <QuestionTable
          key={currentSession.sessionId}
          session={currentSession}
          participating={currentSession.capabilities.canWrite}
          draftHint={draftHint}
          linesPanel={linesPanel}
          startOnLines={startOnLines}
          questionNumber={questionNumber}
          Link={LinkComponent}
          onRespond={async (status) => {
            await onRespond(status);
            setAnswer({ source: view.current, status });
          }}
        />
      )}
      {useArchive && (widgetErrors?.recentRecords || previous) && (
        <section className="nr-previous-record" aria-label="최근 모임 기록">
          {widgetErrors?.recentRecords ? (
            <MemberHomeWidgetFailure subject="지난 기록을" error={widgetErrors.recentRecords} onRetry={onRetry?.recentRecords} />
          ) : previous && (
            <>
              <div>
                <p className="eyebrow">
                  최근 기록{previous.sessionNumber && ` · ${previous.sessionNumber}회`}
                  {previous.date && ` · ${formatDateLabel(previous.date)}`}
                </p>
                <h2>{previous.bookTitle}</h2>
              </div>
              <LinkComponent to={`/app/sessions/${encodeURIComponent(previous.sessionId)}`}>
                모임 기록 보기 <ReaderIcon name="next" size={18} />
              </LinkComponent>
              {capabilities.canReadFeedback && previous.feedbackReadable === true && (
                <LinkComponent to={`/app/feedback/${encodeURIComponent(previous.sessionId)}`}>
                  피드백 문서 보기 <ReaderIcon name="next" size={18} />
                </LinkComponent>
              )}
            </>
          )}
        </section>
      )}
      <More>
        {hasTable && (
          <summary>
            <span>클럽 노트와 다음 모임</span>
            {(widgetErrors?.upcoming || widgetErrors?.recentNotes) && (
              <> <span className="nr-more-failed">일부를 불러오지 못했어요</span></>
            )}
          </summary>
        )}
        <div className="desktop-only rm-member-home-desktop">
          {!hasTable && (
            <section className="page-header-compact">
              <div className="container">
                <div className="row-between" style={{ alignItems: "flex-start", marginBottom: "28px" }}>
                  <div>
                    <p className="eyebrow" style={{ margin: 0 }}>
                      모임 준비
                    </p>
                    <h1 className="h1 editorial" style={{ margin: "8px 0 0" }}>
                      {memberName}님,{" "}
                      {currentSession ? (
                        <>
                          이번 달은 <span style={{ color: "var(--accent)" }}>{currentSession.bookTitle}</span>을 함께
                          읽어요.
                        </>
                      ) : (
                        "다음 모임을 기다리고 있어요."
                      )}
                    </h1>
                    <p className="body" style={{ color: "var(--text-2)", margin: "8px 0 0" }}>
                      {currentSession
                        ? `${currentSession.bookTitle} 준비 화면이 열려 있습니다. 질문은 최대 5개까지 남길 수 있어요.`
                        : "호스트가 새 모임을 등록하면 준비 화면이 열립니다."}
                    </p>
                  </div>
                </div>

                {isViewer ? <ViewerMemberHomeNotice /> : null}

                <HomeAnswerStrip
                  session={currentSession}
                  noteFeedItems={noteFeedItems}
                  isViewer={isViewer}
                  canWrite={canWrite}
                />

                <section aria-label="이번 모임">
                  {widgetErrors?.current ? (
                    <MemberHomeWidgetFailure subject="이번 모임을" error={widgetErrors.current} onRetry={onRetry?.current} />
                  ) : (
                    <PrepCard
                      session={currentSession}
                      isHost={isHost}
                      isViewer={isViewer}
                      canWrite={canWrite}
                      canViewPersonalState={capabilities.canViewPersonalState}
                      LinkComponent={LinkComponent}
                    />
                  )}
                </section>
              </div>
            </section>
          )}

          <section style={{ padding: "40px 0" }}>
            <div className="container">
              <div className="home-grid">
                <div className="stack" style={{ "--stack": "40px" } as CSSProperties}>
                  <section aria-label="최근 기록">
                    {widgetErrors?.recentNotes ? (
                      <MemberHomeWidgetFailure subject="최근 글을" error={widgetErrors.recentNotes} onRetry={onRetry?.recentNotes} />
                    ) : (
                      <>
                        {!useArchive && <RecentRecordEntry entry={recentRecordEntry} LinkComponent={LinkComponent} />}
                        <ClubPulse items={noteFeedItems.slice(0, 3)} LinkComponent={LinkComponent} />
                      </>
                    )}
                  </section>
                </div>
                <div className="stack" style={{ "--stack": "24px" } as CSSProperties}>
                  <RosterSummary current={current} />
                  <section aria-label="예정 모임">
                    {widgetErrors?.upcoming ? (
                      <MemberHomeWidgetFailure subject="다음 모임을" error={widgetErrors.upcoming} onRetry={onRetry?.upcoming} />
                    ) : (
                      <NextBookHint upcomingSessions={upcomingSessions} />
                    )}
                  </section>
                  <QuickLinks LinkComponent={LinkComponent} />
                </div>
              </div>
            </div>
          </section>
        </div>

        <MobileMemberHome
          useArchive={useArchive}
          hasTable={hasTable}
          current={current}
          noteFeedItems={noteFeedItems}
          upcomingSessions={upcomingSessions}
          memberName={memberName}
          isHost={isHost}
          isViewer={isViewer}
          canWrite={canWrite}
          canViewPersonalState={capabilities.canViewPersonalState}
          LinkComponent={LinkComponent}
          widgetErrors={widgetErrors}
          onRetry={onRetry}
        />
      </More>
    </main>
  );
}

function HomeAnswerStrip({
  session,
  noteFeedItems,
  isViewer,
  canWrite,
}: {
  session: CurrentSessionReadPageData["currentSession"];
  noteFeedItems: NoteFeedItem[];
  isViewer: boolean;
  canWrite: boolean;
}) {
  const preservedCount = noteFeedItems.length;
  const preservedKinds = new Set(noteFeedItems.map((item) => item.kind)).size;
  const nextAction = getMemberHomeNextReadingAction({
    session,
    isViewer,
    canWrite,
    noteFeedItems,
  });

  return (
    <section className="rm-home-answer-strip" aria-label="홈 요약">
      <div className="surface-quiet rm-home-answer-strip__item">
        <div className="eyebrow">지금 읽는 책</div>
        <div className="body-lg editorial" style={{ marginTop: "8px" }}>
          {session ? session.bookTitle : "다음 책을 기다리는 중"}
        </div>
        <p className="tiny" style={{ color: "var(--text-3)", margin: "6px 0 0" }}>
          {session
            ? `${session.bookAuthor} · 현재 참석 의사 ${rsvpLabel(session.myRsvpStatus)}`
            : "새 모임이 열리면 이곳에 표시됩니다."}
        </p>
      </div>
      <div className="surface-quiet rm-home-answer-strip__item">
        <div className="eyebrow">다음 할 일</div>
        <p className="body" style={{ color: "var(--text-2)", margin: "8px 0 0" }}>
          {nextAction.message}
        </p>
        <MemberHomeNextActionPace pace={nextAction.pace} />
      </div>
      <div className="surface-quiet rm-home-answer-strip__item">
        <div className="eyebrow">이미 보존된 기록</div>
        <p className="body" style={{ color: "var(--text-2)", margin: "8px 0 0" }}>
          {preservedCount > 0
            ? `최근 기록 ${preservedCount}개, 기록 유형 ${preservedKinds}개를 이어 읽을 수 있어요.`
            : "아직 표시할 클럽 기록이 없습니다."}
        </p>
      </div>
    </section>
  );
}

function MobileMemberHome({
  useArchive,
  hasTable,
  current,
  noteFeedItems,
  upcomingSessions,
  memberName,
  isHost,
  isViewer,
  canWrite,
  canViewPersonalState,
  LinkComponent,
  widgetErrors,
  onRetry,
}: {
  useArchive: boolean;
  hasTable: boolean;
  current: CurrentSessionReadPageData;
  noteFeedItems: NoteFeedItem[];
  upcomingSessions: MemberHomeReadView["upcomingSessions"];
  memberName: string;
  isHost: boolean;
  isViewer: boolean;
  canWrite: boolean;
  canViewPersonalState: boolean;
  LinkComponent: MemberHomeLinkComponent;
  widgetErrors?: MemberHomeWidgetErrors;
  onRetry?: MemberHomeRetryHandlers;
}) {
  const session = current.currentSession;
  const nextAction = getMemberHomeNextReadingAction({
    session,
    isViewer,
    canWrite,
    noteFeedItems,
  });
  const recentRecordEntry = getMemberHomeRecentRecordEntry(noteFeedItems);

  return (
    <div className="mobile-only rm-member-home-mobile m-body">
      {!hasTable && (
        <>
          <section className="rm-member-home-mobile__hero">
            <div className="tiny mono" style={{ color: "var(--text-3)", letterSpacing: "0.1em" }}>
              {formatMobileTodayLabel()}
            </div>
            <h1 className="h2 editorial" style={{ margin: "8px 0 0" }}>
              {!canViewPersonalState && session ? session.bookTitle : <>안녕하세요, {memberName}님.</>}
            </h1>
            <div className="small" style={{ color: "var(--text-2)", marginTop: 4 }}>
              {!canViewPersonalState && session
                ? session.bookAuthor
                : session
                  ? `다음 모임은 ${session.bookTitle}로 준비 중이에요.`
                  : "다음 모임을 기다리고 있어요."}
            </div>
            {!canViewPersonalState && (
              <p>게스트로 둘러보고 있어요. 멤버가 되면 모임에 참석하고 질문을 남길 수 있어요.</p>
            )}
            {isViewer ? <MobileViewerMemberHomeNotice /> : null}
          </section>

          <section className="m-sec" aria-label="이번 모임">
            <div className="m-eyebrow-row">
              <span className="eyebrow">이번 모임</span>
            </div>
            {widgetErrors?.current ? (
              <MemberHomeWidgetFailure subject="이번 모임을" error={widgetErrors.current} onRetry={onRetry?.current} />
            ) : (
              <MobileCurrentSessionCard
                session={session}
                isHost={isHost}
                isViewer={isViewer}
                canWrite={canWrite}
                canViewPersonalState={canViewPersonalState}
                LinkComponent={LinkComponent}
              />
            )}
          </section>

          <MobileTodayActions
            session={session}
            isViewer={isViewer}
            canWrite={canWrite}
            nextActionMessage={nextAction.message}
            pace={nextAction.pace}
            LinkComponent={LinkComponent}
          />
        </>
      )}
      <section aria-label="예정 모임">
        {widgetErrors?.upcoming ? (
          <MemberHomeWidgetFailure subject="다음 모임을" error={widgetErrors.upcoming} onRetry={onRetry?.upcoming} />
        ) : (
          <MobileUpcomingSessions upcomingSessions={upcomingSessions} />
        )}
      </section>
      <section aria-label="최근 기록">
        {widgetErrors?.recentNotes ? (
          <MemberHomeWidgetFailure subject="최근 글을" error={widgetErrors.recentNotes} onRetry={onRetry?.recentNotes} />
        ) : (
          <>
            {!useArchive && <MobileRecentRecordEntry entry={recentRecordEntry} LinkComponent={LinkComponent} />}
            <MobileMemberActivity items={noteFeedItems.slice(0, 4)} LinkComponent={LinkComponent} />
          </>
        )}
      </section>
      <MobileQuickLinks LinkComponent={LinkComponent} />
    </div>
  );
}

function ViewerMemberHomeNotice() {
  return (
    <section className="surface-quiet" role="note" style={{ padding: 18, marginBottom: 18 }}>
      <p className="eyebrow" style={{ margin: 0 }}>
        둘러보기 멤버
      </p>
      <p className="body" style={{ margin: "6px 0 0", color: "var(--text-2)" }}>
        모임 기록은 읽을 수 있어요. 정식 멤버가 되면 참석 의사, 읽기 진행률, 질문 작성 기능이 열립니다.
      </p>
    </section>
  );
}

function MobileViewerMemberHomeNotice() {
  return (
    <div className="m-card-quiet" role="note" style={{ marginTop: 14 }}>
      <p className="eyebrow" style={{ margin: 0 }}>
        둘러보기 멤버
      </p>
      <p className="small" style={{ margin: "6px 0 0", color: "var(--text-2)" }}>
        모임 기록은 읽을 수 있어요. 정식 멤버가 되면 참석 의사, 읽기 진행률, 질문 작성 기능이 열립니다.
      </p>
    </div>
  );
}

function MobileQuickLinks({ LinkComponent }: { LinkComponent: MemberHomeLinkComponent }) {
  return (
    <section className="m-sec">
      <div className="eyebrow" style={{ marginBottom: 12 }}>
        바로가기
      </div>
      <div className="rm-mobile-shortcuts">
        {quickLinks.map((item) => (
          <Link key={item.label} to={item.href} className="m-card-quiet" LinkComponent={LinkComponent}>
            <span className="rm-mobile-shortcuts__icon" aria-hidden>
              <MobileIcon name={item.icon} size={22} />
            </span>
            <span className="small" style={{ display: "block", color: "var(--text)", fontWeight: 500 }}>
              {item.label}
            </span>
            <span className="tiny" style={{ color: "var(--text-3)" }}>
              {item.sub}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function MobileUpcomingSessions({ upcomingSessions }: { upcomingSessions: MemberHomeReadView["upcomingSessions"] }) {
  if (upcomingSessions.length === 0) {
    return null;
  }

  return (
    <section className="m-sec">
      <div className="eyebrow" style={{ marginBottom: 12 }}>
        예정 모임
      </div>
      <div className="rm-mobile-shortcuts">
        {upcomingSessions.slice(0, 4).map((session) => (
          <div key={session.sessionId} className="m-card-quiet">
            <SessionTimingIdentity sessionNumber={session.sessionNumber} date={session.date} tone="muted" />
            <span className="body editorial" style={{ display: "block", marginTop: 6 }}>
              {session.bookTitle}
            </span>
            <span className="tiny" style={{ color: "var(--text-3)" }}>
              {session.date}
              {session.locationLabel ? ` · ${session.locationLabel}` : ""}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

function NextBookHint({ upcomingSessions }: { upcomingSessions: MemberHomeReadView["upcomingSessions"] }) {
  return (
    <section>
      <div className="eyebrow" style={{ marginBottom: "10px" }}>
        다음 달 선정
      </div>
      <div className="surface-quiet" style={{ padding: "20px" }}>
        {upcomingSessions.length > 0 ? (
          <div className="stack" style={{ "--stack": "14px" } as CSSProperties}>
            {upcomingSessions.slice(0, 3).map((session) => (
              <div key={session.sessionId}>
                <SessionTimingIdentity sessionNumber={session.sessionNumber} date={session.date} tone="muted" />
                <div className="body editorial" style={{ marginTop: 4 }}>
                  {session.bookTitle}
                </div>
                <div className="tiny" style={{ marginTop: 3 }}>
                  {session.bookAuthor} · {session.date}
                  {session.locationLabel ? ` · ${session.locationLabel}` : ""}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="small" style={{ color: "var(--text)" }}>
            아직 등록된 다음 달 후보가 없습니다.
          </div>
        )}
      </div>
    </section>
  );
}

function MemberHomeWidgetFailure({
  subject,
  inHeader = false,
  error,
  onRetry,
}: {
  subject: string;
  inHeader?: boolean;
  error: { status?: number; retryAfterSeconds?: number };
  onRetry?: () => Promise<void>;
}) {
  const [pending, setPending] = useState(false);
  const [retryFailed, setRetryFailed] = useState(false);
  const wait =
    error.status !== 429
      ? null
      : error.retryAfterSeconds !== undefined
        ? `${error.retryAfterSeconds}초 뒤에 다시 시도해 주세요.`
        : "요청이 많습니다. 잠시 뒤에 다시 시도해 주세요.";

  return (
    <div
      className={inHeader ? undefined : "surface-quiet"}
      role="status"
      style={inHeader ? { marginTop: 12 } : { padding: 18, color: "var(--text-2)" }}
    >
      <p style={{ margin: 0 }}>{`${subject} 불러오지 못했어요.`}</p>
      {wait && <p style={{ margin: "4px 0 0" }}>{wait}</p>}
      {retryFailed ? (
        <p className="small" style={{ margin: "8px 0 0" }}>
          다시 불러오지 못했습니다. 재시도해 주세요.
        </p>
      ) : null}
      {onRetry ? (
        <button
          type="button"
          className={inHeader ? "nr-write" : "btn btn-quiet"}
          disabled={pending}
          aria-busy={pending}
          style={{ marginTop: 14, minHeight: 44 }}
          onClick={() => {
            if (pending) return;
            setPending(true);
            setRetryFailed(false);
            void onRetry()
              .catch(() => setRetryFailed(true))
              .finally(() => setPending(false));
          }}
        >
          {pending ? "불러오는 중" : "다시 시도"}
        </button>
      ) : null}
    </div>
  );
}

function QuickLinks({ LinkComponent }: { LinkComponent: MemberHomeLinkComponent }) {
  return (
    <section>
      <div className="eyebrow" style={{ marginBottom: "10px" }}>
        바로가기
      </div>
      <div className="surface rm-member-home-shortcuts">
        {quickLinks.map((item) => (
          <Link
            key={item.label}
            to={item.href}
            className="rm-member-home-shortcuts__link"
            LinkComponent={LinkComponent}
          >
            <span style={{ flex: 1 }}>
              <span className="body" style={{ display: "block", fontWeight: 500 }}>
                {item.label}
              </span>
              <span className="tiny">{item.sub}</span>
            </span>
            <span className="rm-recent-record__destination-chevron" aria-hidden>
              <ReaderIcon name="next" size={17} />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
