import { closingNotice } from "../model/closing-notification";
import { ReaderIcon } from "@readmates/design-system";
import { Link } from "react-router";
import type { ReactNode } from "react";
import {
  aiFailureDelta,
  blockerNextAction,
  closingRiskAgeLabel,
  closingRiskBlockerLabel,
  closingRiskFirstDetectedLabel,
  closingRiskLastSeenLabel,
  closingRiskOccurrenceLabel,
  closingRiskOverflowCount,
  closingRiskResolvedAtLabel,
  closingRiskSafeStateCode,
  closingRiskStateLabel,
  closingRiskTrackingLabel,
  notificationFailureDelta,
  type AdminClubClosingRiskItem,
  type AdminClubOperationsSnapshot,
} from "@/features/platform-admin/model/platform-admin-club-operations-model";

type AdminClubOperationsPageProps = {
  snapshot: AdminClubOperationsSnapshot;
  canOpenHost?: boolean;
  canInspectMail?: boolean;
  supportGrantCount: number | null;
  selectedClosing?: { item?: AdminClubClosingRiskItem; loading: boolean; failed: boolean; onRetry: () => void };
  returnLink?: ReactNode;
};

export function AdminClubOperationsPage({ snapshot, supportGrantCount, selectedClosing, returnLink, canInspectMail, canOpenHost = false }: AdminClubOperationsPageProps) {
  const notifDelta = notificationFailureDelta(snapshot);
  const aiDelta = aiFailureDelta(snapshot);
  const clubQuery = "?clubId=" + encodeURIComponent(snapshot.club.clubId);
  const hostUrl = canOpenHost ? snapshot.safeLinks.find(link => link.kind === "HOST_ROUTE")?.href : undefined;
  const notificationsUrl = "/admin/notifications" + clubQuery;
  const supportUrl = "/admin/support" + clubQuery;
  const otherLinks = snapshot.safeLinks.filter(link =>
    link.kind === "ADMIN_ROUTE" && link.href !== notificationsUrl && link.href !== supportUrl,
  );

  return (
    <section className="admin-club-operations" aria-labelledby="admin-club-operations-title">
      <header className="admin-club-operations__header">
        <h2 id="admin-club-operations-title" className="h3 editorial">
          <span className="rm-sr-only">{snapshot.club.name} </span>운영 현황
        </h2>
        <span className="platform-admin-domain-status">{snapshot.readiness.state === "READY" ? "운영 요건 충족" : "운영 요건 확인 필요"}</span>
      </header>

      <div className="admin-club-operations__summary">
        <Metric label="알림 실패 (7일)" value={snapshot.notificationHealth.recentFailed7d} delta={notifDelta} to={notificationsUrl} />
        <Metric label="지원 권한" value={supportGrantCount ?? "확인 필요"} to={supportUrl} />
        <Metric label="열린 모임" value={snapshot.sessionProgress.currentOpenCount} to={hostUrl} />
        <Metric label="호스트" value={snapshot.memberActivity.hostCount} />
      </div>

      <section className="admin-club-operations__group" aria-label="플랫폼 운영">
        {snapshot.readiness.blockingReasons.length > 0 ? (
          <ul className="admin-club-operations__blockers">
            {snapshot.readiness.blockingReasons.map((reason) => {
              const action = blockerNextAction(reason);
              return (
                <li key={reason}>
                  <span>{({ HOST_REQUIRED: "호스트가 필요합니다", DOMAIN_ACTION_REQUIRED: "도메인 연결을 확인하세요", CLUB_NOT_ACTIVE: "운영 중인 클럽이 아닙니다" } as Record<string, string>)[reason] ?? reason}</span>
                  {action ? (
                    <a className="btn btn-ghost btn-sm" href={action.href}>
                      {action.label}
                    </a>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}

        <details className="nr-operation-breakdown">
          <summary>알림 발송과 AI 사용량</summary>
          <div className="admin-club-operations__grid">
            <Panel title="알림 발송 상태">
              <Stat label="최근 7일 실패" value={snapshot.notificationHealth.recentFailed7d} />
              <Stat label="지난 7일 대비" value={formatDelta(notifDelta)} />
              <Stat label="대기" value={snapshot.notificationHealth.pending} />
              <Stat label="실패 누계" value={snapshot.notificationHealth.failed} />
              <Stat label="재시도 중단" value={snapshot.notificationHealth.dead} />
              <Link className="btn btn-ghost btn-sm" to={notificationsUrl}>
                발송 이력 보기
              </Link>
            </Panel>

            <Panel title="AI 사용량">
              <Stat label="진행 중인 작업" value={snapshot.aiUsage.activeJobs} />
              <Stat label="최근 7일 실패" value={snapshot.aiUsage.failedRecentJobs} />
              <Stat label="지난 7일 대비" value={formatDelta(aiDelta)} />
              <Stat label="예상 비용" value={`$${snapshot.aiUsage.costEstimateUsd}`} />
              <Link className="btn btn-ghost btn-sm" to={`/admin/ai-ops?clubId=${snapshot.club.clubId}`}>
                AI 작업
              </Link>
            </Panel>
          </div>
        </details>
      </section>

      <section className="admin-club-operations__group" aria-label="호스트 운영">
        <details className="nr-operation-breakdown">
          <summary>모임 진행과 멤버 활동</summary>
          <div className="admin-club-operations__grid">
            <Panel title="모임 진행">
              <Stat label="예정" value={snapshot.sessionProgress.upcomingCount} />
              <Stat label="닫힘" value={snapshot.sessionProgress.closedCount} />
              <Stat label="공개 기록" value={snapshot.sessionProgress.publishedRecordCount} />
              <Stat label="미완료 기록" value={snapshot.sessionProgress.incompleteRecordCount} />
            </Panel>
            <Panel title="멤버 활동">
              <Stat label="활성" value={snapshot.memberActivity.activeCount} />
              <Stat label="휴면" value={snapshot.memberActivity.dormantCount} />
              <Stat label="대기" value={snapshot.memberActivity.pendingViewerCount} />
            </Panel>
          </div>
        </details>
        <RecordMailFailures snapshot={snapshot} />
        <ClosingRiskPanel canInspectMail={canInspectMail} selectedClosing={selectedClosing} returnLink={returnLink} snapshot={snapshot} canOpenHost={canOpenHost} />
      </section>

      {otherLinks.length > 0 && (
        <div className="admin-club-operations__links">
          {otherLinks.map(link => (
            <Link key={link.href} to={link.href} className="admin-club-operations__link">
              {link.href.split("?")[0] === "/admin/ai-ops" ? "AI 작업" : link.label}
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

function formatDelta(delta: number): string {
  if (delta > 0) return `↑ ${delta} (지난 7일 대비)`;
  if (delta < 0) return `↓ ${Math.abs(delta)} (지난 7일 대비)`;
  return "지난 7일과 동일";
}

function Metric({ label, value, delta, to }: { label: string; value: number | string; delta?: number; to?: string }) {
  const content = (
    <>
      <span>{label}</span>
      <strong>{value}</strong>
      {delta !== undefined && delta !== 0 && <small>{formatDelta(delta)}</small>}
    </>
  );
  return to ? (
    <Link className="admin-club-operations__metric" to={to}>
      {content}
      <ReaderIcon name="next" size={16} />
    </Link>
  ) : (
    <div className="admin-club-operations__metric">{content}</div>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="admin-club-operations__panel" aria-labelledby={`${title.replace(/\s+/g, "-").toLowerCase()}-title`}>
      <h4 id={`${title.replace(/\s+/g, "-").toLowerCase()}-title`} className="h5 editorial">{title}</h4>
      <div className="admin-club-operations__stats">{children}</div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="admin-club-operations__stat">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function RecordMailFailures({ snapshot }: { snapshot: AdminClubOperationsSnapshot }) {
  const failures = snapshot.notificationHealth.recordFailures;
  if (!failures?.length) return null;
  return (
    <section className="nr-record-mail" aria-label="기록 공지 메일 실패">
      <h4 className="h6 editorial">기록 공지 메일 실패</h4>
      <p className="small muted">마감한 회차도 포함해 최근 변경된 요청을 최대 5개까지 보여 드립니다.</p>
      {failures.map(({ eventId, eventType, sessionNumber, failedEmails }) => (
        <Link key={eventId} to={`/admin/notifications?${new URLSearchParams({ clubId: snapshot.club.clubId, eventId })}`}>
          <span>{sessionNumber}회 · {eventType === "SESSION_RECORD_UPDATED" ? "모임 기록 변경" : "피드백 공유"}
            <small>요청 {eventId.slice(0, 8)}</small>
          </span>
          <strong>실패 {failedEmails}건 <span aria-hidden="true">→</span></strong>
        </Link>
      ))}
    </section>
  );
}

function ClosingRiskPanel({
  snapshot, canOpenHost, canInspectMail, selectedClosing, returnLink,
}: Pick<AdminClubOperationsPageProps, "snapshot" | "selectedClosing" | "returnLink" | "canInspectMail"> & { canOpenHost: boolean }) {
  const closingRisks = snapshot.closingRisks;
  const visibleItems = closingRisks?.items ?? [];
  const resolvedItems = closingRisks?.recentlyResolvedItems ?? [];
  const overflowCount = closingRiskOverflowCount(snapshot);
  if (!closingRisks) {
    return (
      <>
        <p id="club-closing" tabIndex={-1} className="admin-club-operations__closing-risk">회차별 마감 현황을 확인할 수 없습니다.</p>
        {returnLink}
      </>
    );
  }

  return (
    <section id="club-closing" tabIndex={-1} className="admin-club-operations__closing-risk" aria-labelledby="admin-club-closing-risk-title">
      <div className="admin-club-operations__closing-risk-header">
        <div>
          <h4 id="admin-club-closing-risk-title" className="h5 editorial">
            {closingRisks.incompleteCount ? "마감 확인 필요" : "회차 마감"}
          </h4>
          <p className="tiny muted">
            미완료 {closingRisks.incompleteCount} · 차단 {closingRisks.blockedCount} · 준비 {closingRisks.readyCount}
          </p>
          {closingRisks?.trackingUnavailable ? (
            <p className="tiny muted">추적 상태 확인 불가</p>
          ) : null}
        </div>
      </div>

      {returnLink}
      {selectedClosing && (
        <section aria-label="선택한 회차">
          <h5 className="h6 editorial">선택한 회차</h5>
          <p className="nr-closing-club">{snapshot.club.name}</p>
          {selectedClosing.item ? (
            <ClosingRiskRow
              mailClub={canInspectMail ? snapshot.club.clubId : undefined}
              item={selectedClosing.item}
              variant={selectedClosing.item.ledgerState === "RESOLVED" ? "resolved" : "active"}
              canOpenHost={canOpenHost && Boolean(selectedClosing.item.hostClosingHref)}
            />
          ) : selectedClosing.loading ? (
            <p role="status">선택한 회차를 확인하고 있어요.</p>
          ) : (
            <p role={selectedClosing.failed ? "alert" : "status"}>
              {selectedClosing.failed ? "선택한 회차를 불러오지 못했어요." : "현재 목록에서 선택한 회차를 확인할 수 없어요."}{" "}
              <button type="button" className="btn btn-quiet" onClick={selectedClosing.onRetry}>다시 확인</button>
            </p>
          )}
        </section>
      )}
      {visibleItems.length > 0 ? (
        <details className="nr-operation-breakdown">
          <summary>회차별 마감 사유 보기</summary>
          <div className="admin-club-operations__closing-risk-list">
            {visibleItems.map((item) => (
              <ClosingRiskRow canOpenHost={canOpenHost}
                mailClub={canInspectMail ? snapshot.club.clubId : undefined}
                key={item.sessionId}
                item={item}
                showUnavailableTracking={!closingRisks?.trackingUnavailable}
              />
            ))}
          </div>
          {overflowCount > 0 && (
            <p className="admin-club-operations__closing-risk-overflow tiny muted">외 {overflowCount}개 회차</p>
          )}
        </details>
      ) : (
        <p className="admin-club-operations__closing-risk-empty muted">
          {closingRisks.incompleteCount ? "회차별 사유를 확인할 수 없습니다." : "확인 필요한 회차 없음"}
        </p>
      )}

      {resolvedItems.length > 0 ? (
        <section className="admin-club-operations__closing-risk-resolved" aria-labelledby="admin-club-closing-risk-resolved-title">
          <h5 id="admin-club-closing-risk-resolved-title" className="h6 editorial">
            최근 해소됨
          </h5>
          <div className="admin-club-operations__closing-risk-list">
            {resolvedItems.map((item) => (
              <ClosingRiskRow canOpenHost={canOpenHost} key={item.sessionId} item={item} variant="resolved" />
            ))}
          </div>
        </section>
      ) : null}
    </section>
  );
}

function ClosingRiskRow({
  mailClub,
  canOpenHost,
  item,
  variant = "active",
  showUnavailableTracking = true,
}: {
  canOpenHost: boolean;
  mailClub?: string;
  item: AdminClubClosingRiskItem;
  variant?: "active" | "resolved";
  showUnavailableTracking?: boolean;
}) {
  const notice = variant === "active" ? closingNotice(item, mailClub ?? "", Boolean(mailClub)) : undefined;
  const ageLabel = variant === "active" ? closingRiskAgeLabel(item) : null;
  const occurrenceLabel = closingRiskOccurrenceLabel(item);
  const trackingLabel = closingRiskTrackingLabel(item);
  const shouldShowTrackingLabel =
    variant === "active" && (trackingLabel !== "추적 상태 확인 불가" || showUnavailableTracking);
  const resolvedAtLabel = variant === "resolved" ? closingRiskResolvedAtLabel(item) : null;
  const firstDetectedLabel = variant === "active" ? closingRiskFirstDetectedLabel(item) : null;
  const lastSeenLabel = variant === "active" ? closingRiskLastSeenLabel(item) : null;

  return (
    <article className="admin-club-operations__closing-risk-row">
      <div className="admin-club-operations__closing-risk-main">
        <strong>
          No.{String(item.sessionNumber).padStart(2, "0")} · {item.bookTitle}
        </strong>
        <span>{resolvedAtLabel ?? item.meetingDate}</span>
      </div>
      <span className="admin-club-operations__closing-risk-badge" data-state={notice ? "NOTICE" : closingRiskSafeStateCode(item.overallState)}>
        {notice?.step ?? closingRiskStateLabel(item.overallState)}
      </span>
      <span className="admin-club-operations__closing-risk-blocker">
        {notice?.label ?? closingRiskBlockerLabel(item.primaryBlocker)}
      </span>
      {notice && <div className="nr-club-notice">
        <p>{notice.advice}</p>
        {notice.evidence && <small className="nr-notice-data">{notice.evidence}</small>}
        {notice.href && <Link className="btn btn-ghost btn-sm" to={notice.href}>{notice.action}</Link>}
      </div>}
      {ageLabel ? <span className="admin-club-operations__closing-risk-age">{ageLabel}</span> : null}
      {firstDetectedLabel ? (
        <span className="admin-club-operations__closing-risk-date">{firstDetectedLabel}</span>
      ) : null}
      {lastSeenLabel ? (
        <span className="admin-club-operations__closing-risk-date">{lastSeenLabel}</span>
      ) : null}
      {occurrenceLabel ? <span className="admin-club-operations__closing-risk-repeat">{occurrenceLabel}</span> : null}
      {shouldShowTrackingLabel ? (
        <span className="admin-club-operations__closing-risk-tracking">{trackingLabel}</span>
      ) : null}
      {canOpenHost && <Link className="btn btn-ghost btn-sm" to={item.hostClosingHref}>
        호스트 전용 마감 화면
      </Link>}
    </article>
  );
}
