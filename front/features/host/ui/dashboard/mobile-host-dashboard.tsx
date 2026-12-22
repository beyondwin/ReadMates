import { SessionTimingIdentity } from "@/shared/ui/session-identity";
import { MeetingHeading } from "./meeting-heading";
import { MeetingActions } from "./meeting-actions";
import type {
  HostDashboardResponse,
  HostNotificationSummary,
  HostSessionListItem,
} from "@/features/host/model/host-view-types";
import {
  getHostDashboardChecklistView,
  nextDraft,
  getHostDashboardLedgerMetrics,
  getHostDashboardParticipation,
  getHostDashboardPriorityItems,
  getHostDashboardSessionMetrics,
  type HostChecklistItem,
  type HostDashboardNextOperationAction as NextOperationAction,
  type HostDashboardSessionPhase as SessionPhase,
  type HostMeetingNextStep,
  type MissingCurrentSessionMembersSummary as MissingCurrentSessionMembers,
} from "@/features/host/model/host-dashboard-model";
import type { ReadmatesReturnState, ReadmatesReturnTarget } from "@/shared/routing/readmates-route-state";
import type { HostPrepPace } from "@/features/host/model/host-prep-pace";
import type { HostSessionAttentionData } from "@/features/host/model/host-session-ledger-model";
import { formatDateOnlyLabel } from "@/shared/ui/readmates-display";
import { ReaderIcon } from "@readmates/design-system";
import { HostSessionAttentionSummary } from "../host-session-ledger";
import { HostNotificationLedger } from "./host-notification-ledger";
import { HostPrepPaceNote } from "./host-prep-pace-note";
import { QuickAction } from "./quick-action";
import { newSessionHref, quickActions, SESSION_REQUIRED_REASON } from "./constants";
import { badgeClass, type CurrentSession } from "./dashboard-helpers";
import { MissingCurrentSessionMembersAlert } from "./shared-sections";
import {
  DraftLead,
  UpcomingActionMessage,
  UpcomingSessionMobileCard,
  UpcomingStartBlockedNotice,
} from "./upcoming-session-row";
import type {
  HostDashboardActions,
  HostDashboardLinkComponent,
  UpcomingActionHandlers,
} from "./types";

function MobileChecklistRow({ item }: { item: HostChecklistItem }) {
  return (
    <li className="rm-host-mobile-flow__step">
      <span className="tiny mono">{item.when}</span>
      <span>
        <strong>{item.title}</strong>
        <small>{item.helper}</small>
      </span>
      <span className={`badge badge-${item.state === "complete" ? "ok" : item.state === "pending" ? "warn" : "default"} badge-dot`}>
        {item.statusLabel}
      </span>
    </li>
  );
}

export function MobileHostDashboard({
  hostName,
  session,
  data,
  notifications,
  sessionEditHref,
  sessionEditState,
  sessionSpecificEditHref,
  checklist,
  missingMembers,
  actions,
  onMissingMemberResolved,
  phase,
  nextAction: _nextAction,
  nextStep,
  prepPace,
  participates,
  hasCurrentSession,
  upcomingSessions,
  recordAttention,
  upcomingActions,
  upcomingMessage,
  hasMoreUpcomingSessions,
  isLoadingMoreHostSessions,
  onLoadMoreHostSessions,
  LinkComponent,
  hostDashboardReturnTarget,
  readmatesReturnState,
}: {
  hostName: string;
  session: CurrentSession | null;
  data: HostDashboardResponse;
  notifications: HostNotificationSummary;
  sessionEditHref: string;
  sessionEditState: ReadmatesReturnState;
  sessionSpecificEditHref: string | null;
  checklist: HostChecklistItem[];
  missingMembers: MissingCurrentSessionMembers | null;
  actions: HostDashboardActions;
  onMissingMemberResolved: (membershipId: string) => void;
  phase: SessionPhase;
  nextAction: NextOperationAction;
  nextStep: HostMeetingNextStep | null;
  prepPace: HostPrepPace;
  participates: boolean;
  hasCurrentSession: boolean;
  upcomingSessions: HostSessionListItem[];
  recordAttention: HostSessionAttentionData | null;
  upcomingActions: UpcomingActionHandlers;
  upcomingMessage: null | { kind: "alert" | "status"; text: string };
  hasMoreUpcomingSessions: boolean;
  isLoadingMoreHostSessions: boolean;
  onLoadMoreHostSessions: () => void;
  LinkComponent: HostDashboardLinkComponent;
  hostDashboardReturnTarget: ReadmatesReturnTarget;
  readmatesReturnState: (target: ReadmatesReturnTarget) => ReadmatesReturnState;
}) {
  const draft = upcomingActions.canOpenSession ? nextDraft(upcomingSessions) : undefined;
  const opened = hasCurrentSession && session === null;

  const priorityItems = getHostDashboardPriorityItems({
    session,
    data,
    missingMembers,
    notifications,
    recordAttention,
  });
  const ledgerMetrics = getHostDashboardLedgerMetrics(data, recordAttention);
  const ledgerTotal = ledgerMetrics.reduce((sum, metric) => sum + metric.value, 0);
  const firstLedgerItem = ledgerMetrics.find((metric) => metric.value > 0);
  const ledgerSummary = firstLedgerItem
    ? `${firstLedgerItem.label} ${firstLedgerItem.value}건 · ${firstLedgerItem.stateLabel}`
    : "확인할 항목 없음";
  const checklistView = getHostDashboardChecklistView(checklist);
  const pending = priorityItems.filter((item) => session || item.id !== "current-session");
  const { participantCount, goingCount, noResponseCount } = getHostDashboardParticipation(session);

  const priorities = (
    <section className="m-sec rm-host-mobile-priority" aria-labelledby="host-mobile-priority-title">
      <div className="m-eyebrow-row">
        <h2 id="host-mobile-priority-title">지금 할 일</h2>
        {pending.length > 1 && <span className="tiny">{pending.length}건</span>}
      </div>
      {session && (
        <div className="rm-host-mobile-priority__state">
          <span className="badge badge-warn badge-dot">{_nextAction.loopLabel}</span>
          <span className="small">{_nextAction.loopBridge}</span>
        </div>
      )}
      <HostPrepPaceNote pace={prepPace} />
      <ol className="rm-host-mobile-priority__list">
        {!pending.length && <li>지금 처리할 다른 일이 없습니다.</li>}
        {pending.map((item, index) => (
          <li key={item.id} data-secondary={index > 0} className={`rm-host-mobile-priority__item rm-host-mobile-priority__item--${item.tone}`}>
            {item.id === "missing-members" && missingMembers ? (
              <MissingCurrentSessionMembersAlert
                alert={missingMembers}
                compact
                mobile
                actions={actions}
                onResolved={onMissingMemberResolved}
                LinkComponent={LinkComponent}
              />
            ) : (
              <>
                <div>
                  <span
                    className={`badge ${item.tone === "ok" ? "badge-ok" : item.tone === "accent" ? "badge-accent" : "badge-warn"} badge-dot`}
                  >
                    {item.count > 0 ? `${item.count}건` : "안정"}
                  </span>
                  <h3>{item.title}</h3>
                  <p>{item.helper}</p>
                </div>
                {item.href && item.actionLabel ? (
                  <LinkComponent
                    to={item.href}
                    state={item.href.includes("/sessions/") ? sessionEditState : undefined}
                    className="btn btn-quiet btn-sm"
                  >
                    {item.actionLabel}
                  </LinkComponent>
                ) : null}
              </>
            )}
          </li>
        ))}
      </ol>
    </section>
  );

  return (
    <main className="mobile-only rm-host-dashboard-mobile m-body">
      <header className="rm-host-dashboard-mobile__hero">
        <MeetingHeading session={session} hostName={hostName} hasDraft={Boolean(draft)} opened={opened} />
      </header>

      <section className="m-sec rm-host-mobile-current" aria-labelledby="host-mobile-current-title">
        <div className="m-eyebrow-row">
          <h2 id="host-mobile-current-title">{session?.locationLabel ? <><span className="rm-sr-only">이번 모임 · </span>{session.locationLabel}</> : "이번 모임"}</h2>
          <span className={badgeClass(phase.tone === "warn" ? 1 : 0, phase.tone)}>{draft ? "초안 · " + draft.timing.statusLabel : phase.status}</span>
        </div>
        <article className="m-card rm-host-dashboard-mobile__session-card" aria-label="이번 모임 요약">
          <div
            className={`rm-host-dashboard-mobile__session-head${
              session ? " rm-host-dashboard-mobile__session-head--with-action" : ""
            }`}
          >
            {session ? (
              <>
                <div className="rm-sr-only"><SessionTimingIdentity sessionNumber={session.sessionNumber} date={session.date} /></div>
                <p className="nr-host-when">
                  {formatDateOnlyLabel(session.date)} · {session.startTime.slice(0,5)}–{session.endTime.slice(0,5)}
                </p>
                <dl className="rm-host-dashboard-mobile__session-metrics">
                  {getHostDashboardSessionMetrics(session).map(([label, value]) => (
                    <div key={label}>
                      <dt className="eyebrow">{label}</dt>
                      <dd className="ledger-number">{value}</dd>
                    </div>
                  ))}
                </dl>
                {noResponseCount > 0 ? (
                  <p className="small rm-host-dashboard-mobile__session-note">
                    참석 의사 미응답 <span className="ledger-number">{noResponseCount}</span>명
                  </p>
                ) : null}
              </>
            ) : draft ? (
              <DraftLead draft={draft} actions={upcomingActions} LinkComponent={LinkComponent} />
            ) : (
              <>
                <h3 className="h4 editorial">{opened ? "모임이 열렸습니다" : "열린 모임 없음"}</h3>
                {!opened && <p className="small">모임을 등록한 뒤 시작하면 참석 응답과 질문 작성이 열립니다.</p>}
              </>
            )}
            {session ? (
              <LinkComponent
                to={sessionEditHref}
                state={sessionEditState}
                className="rm-host-dashboard-mobile__session-cta rm-host-dashboard-mobile__session-cta--icon"
                aria-label="모임 정보 열기"
              >
                <ReaderIcon name="pen" size={18} />
              </LinkComponent>
            ) : null}
          </div>
          {session ? null : (
            <LinkComponent
              to={sessionEditHref}
              state={sessionEditState}
              className={draft ? "nr-draft-create" : "btn btn-primary rm-host-dashboard-mobile__session-cta rm-host-dashboard-mobile__session-cta--create"}
            >
              <span>{opened ? "모임 편집" : "새 모임 만들기"}</span>
              <ReaderIcon name="next" size={16} />
            </LinkComponent>
          )}
        </article>
        {draft && upcomingMessage && <UpcomingActionMessage message={upcomingMessage} mobile />}
        {session && (
            <MeetingActions participates={participates} pendingCount={noResponseCount} nextStep={nextStep} sessionId={session.sessionId} state={sessionEditState} LinkComponent={LinkComponent} />
        )}
        {(session || pending.length > 0) && priorities}
      </section>


      <details className="m-sec rm-host-mobile-disclosure">
        <summary>
          <span>
            <strong>확인할 운영 항목</strong>
            <small>{ledgerSummary}</small>
          </span>
          <span className="badge rm-host-mobile-disclosure__count">{ledgerTotal}건</span>
        </summary>
        <dl className="rm-host-mobile-ledger">
          {ledgerMetrics.map((metric) => (
            <div key={metric.id}>
              <dt className="tiny">{metric.label}</dt>
              <dd>
                <strong className="ledger-number">{metric.value}</strong>
                <span className="tiny">{metric.stateLabel}</span>
              </dd>
            </div>
          ))}
        </dl>
        {recordAttention === null ? (
          <p role="alert">
            기록 상태를 불러오지 못했습니다. <LinkComponent to="/app/host/sessions">모임 기록 열기</LinkComponent>
          </p>
        ) : (
          <>
            <HostSessionAttentionSummary page={recordAttention} LinkComponent={LinkComponent} />
            <LinkComponent to="/app/host/sessions" className="rm-host-attention__all">
              <span>모임 기록 전체 보기</span>
              <ReaderIcon name="next" size={16} />
            </LinkComponent>
          </>
        )}
      </details>

      <section className="m-sec rm-host-mobile-flow" aria-labelledby="host-mobile-flow-title">
        <div className="m-eyebrow-row">
          <h2 id="host-mobile-flow-title">예정 모임</h2>
          {hasCurrentSession && (<LinkComponent to={newSessionHref} className="small rm-host-mobile-flow__create-link">
            새 모임 만들기
          </LinkComponent>)}
        </div>
        {upcomingSessions.length > 0 ? (
          <>
            {!upcomingActions.canOpenSession ? <UpcomingStartBlockedNotice mobile /> : null}
            <div className="rm-host-dashboard-mobile__session-rail">
              {upcomingSessions.map((item) => (
                <UpcomingSessionMobileCard
                  key={item.sessionId}
                  session={item}
                  actions={upcomingActions}
                  LinkComponent={LinkComponent}
                />
              ))}
            </div>
          </>
        ) : (
          <div className="m-card-quiet">아직 등록된 예정 모임이 없습니다.</div>
        )}
        {hasMoreUpcomingSessions ? (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={isLoadingMoreHostSessions}
            onClick={() => onLoadMoreHostSessions()}
          >
            {isLoadingMoreHostSessions ? "예정 모임을 더 불러오는 중" : "더 보기"}
          </button>
        ) : null}
        {!draft && upcomingMessage ? <UpcomingActionMessage message={upcomingMessage} mobile /> : null}
        <details className="rm-host-mobile-flow__details">
          <summary>전체 운영 일정 {checklistView.all.length}단계</summary>
          <ol aria-label="전체 운영 일정">
            {checklistView.all.map((item) => (
              <MobileChecklistRow key={item.id} item={item} />
            ))}
          </ol>
        </details>
      </section>

      <details className="m-sec rm-host-mobile-disclosure rm-host-mobile-tools">
        <summary>
          <span>
            <strong>운영 도구</strong>
            <small>알림 · 멤버 · 초대 · AI 설정</small>
          </span>
        </summary>
        <div className="rm-host-mobile-tools__rows">
          <HostNotificationLedger notifications={notifications} mobile LinkComponent={LinkComponent} />
          <div>
            <span>
              <strong>멤버 관리</strong>
              <small>
                {session
                  ? participantCount === 0
                    ? "참석 현황 준비 중"
                    : `참석 예정 ${goingCount}명 · 미응답 ${noResponseCount}명`
                  : opened ? "참석 현황 준비 중" : "이번 모임 없음"}
              </small>
            </span>
            <LinkComponent to="/app/host/members">멤버 보기</LinkComponent>
          </div>
          <div>
            <span>
              <strong>멤버 초대</strong>
              <small>초대 상태와 링크 관리</small>
            </span>
            <LinkComponent to="/app/host/invitations">초대 관리</LinkComponent>
          </div>
        </div>
        <div className="m-list rm-host-dashboard-mobile__quick-actions">
          {quickActions.map((action, index) => (
            <QuickAction
              key={action.label}
              icon={action.icon}
              label={action.label}
              href={action.target === "session-edit" ? sessionSpecificEditHref : null}
              unavailableReason={action.target === "session-edit" ? SESSION_REQUIRED_REASON : action.unavailableReason}
              disabledStatusLabel={action.target === "session-edit" ? "모임 필요" : action.statusLabel}
              index={index}
              LinkComponent={LinkComponent}
              hostDashboardReturnTarget={hostDashboardReturnTarget}
              readmatesReturnState={readmatesReturnState}
            />
          ))}
        </div>
      </details>
    </main>
  );
}
