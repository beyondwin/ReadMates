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
  supportGrantCount: number | null;
};

export function AdminClubOperationsPage({ snapshot, supportGrantCount, canOpenHost = false }: AdminClubOperationsPageProps) {
  const notifDelta = notificationFailureDelta(snapshot);
  const aiDelta = aiFailureDelta(snapshot);

  return (
    <section className="admin-club-operations" aria-labelledby="admin-club-operations-title">
      <header className="admin-club-operations__header">
        <div>
          <p className="eyebrow">운영 현황</p>
          <h2 id="admin-club-operations-title" className="h3 editorial">
            {snapshot.club.name} 운영 현황
          </h2>
        </div>
        <span className="platform-admin-domain-status">{snapshot.readiness.state === "READY" ? "운영 가능" : "확인 필요"}</span>
      </header>

      <div className="admin-club-operations__summary">
        <Metric label="활성 멤버" value={snapshot.memberActivity.activeCount} />
        <Metric label="호스트" value={snapshot.memberActivity.hostCount} />
        <Metric label="지원 권한" value={supportGrantCount ?? "확인 필요"} />
        <Metric label="열린 모임" value={snapshot.sessionProgress.currentOpenCount} />
        <Metric label="알림 실패 (7일)" value={snapshot.notificationHealth.recentFailed7d} delta={notifDelta} />
      </div>

      <section className="admin-club-operations__group" aria-label="플랫폼 운영">
        <h3 className="h4 editorial">플랫폼 운영</h3>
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
        ) : (
          <p className="muted">차단 신호 없음</p>
        )}

        <div className="admin-club-operations__grid">
          <Panel title="알림 발송 상태">
            <Stat label="최근 7일 실패" value={snapshot.notificationHealth.recentFailed7d} />
            <Stat label="지난 7일 대비" value={formatDelta(notifDelta)} />
            <Stat label="대기" value={snapshot.notificationHealth.pending} />
            <Stat label="실패 누계" value={snapshot.notificationHealth.failed} />
            <Stat label="재시도 중단" value={snapshot.notificationHealth.dead} />
            <Link className="btn btn-ghost btn-sm" to={`/admin/notifications?clubId=${snapshot.club.clubId}`}>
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
      </section>

      <section className="admin-club-operations__group" aria-label="호스트 운영">
        <h3 className="h4 editorial">호스트 운영</h3>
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
        <ClosingRiskPanel snapshot={snapshot} canOpenHost={canOpenHost} />
      </section>

      <div className="admin-club-operations__links">
        {snapshot.safeLinks.filter(link => link.kind !== "HOST_ROUTE" || canOpenHost).map((link) => (
          <Link key={`${link.kind}-${link.href}`} to={link.href} className="admin-club-operations__link">
            {link.label}
          </Link>
        ))}
      </div>
    </section>
  );
}

function formatDelta(delta: number): string {
  if (delta > 0) return `↑ ${delta} (지난 7일 대비)`;
  if (delta < 0) return `↓ ${Math.abs(delta)} (지난 7일 대비)`;
  return `→ 0 (지난 7일 대비)`;
}

function Metric({ label, value, delta }: { label: string; value: number | string; delta?: number }) {
  return (
    <article className="surface admin-club-operations__metric">
      <p className="tiny muted">{label}</p>
      <strong className="editorial">{value}</strong>
      {delta !== undefined ? <p className="tiny muted">{formatDelta(delta)}</p> : null}
    </article>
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

function ClosingRiskPanel({ snapshot, canOpenHost }: { snapshot: AdminClubOperationsSnapshot; canOpenHost: boolean }) {
  const closingRisks = snapshot.closingRisks;
  const visibleItems = closingRisks?.items ?? [];
  const resolvedItems = closingRisks?.recentlyResolvedItems ?? [];
  const overflowCount = closingRiskOverflowCount(snapshot);

  return (
    <section id="club-closing" className="admin-club-operations__closing-risk" aria-labelledby="admin-club-closing-risk-title">
      <div className="admin-club-operations__closing-risk-header">
        <div>
          <h4 id="admin-club-closing-risk-title" className="h5 editorial">
            마감 확인 필요
          </h4>
          <p className="tiny muted">
            미완료 {closingRisks?.incompleteCount ?? 0} · 차단 {closingRisks?.blockedCount ?? 0} · 준비{" "}
            {closingRisks?.readyCount ?? 0}
          </p>
          {closingRisks?.trackingUnavailable ? (
            <p className="tiny muted">추적 상태 확인 불가</p>
          ) : null}
        </div>
      </div>

      {visibleItems.length > 0 ? (
        <div className="admin-club-operations__closing-risk-list">
          {visibleItems.map((item) => (
            <ClosingRiskRow canOpenHost={canOpenHost}
              key={item.sessionId}
              item={item}
              showUnavailableTracking={!closingRisks?.trackingUnavailable}
            />
          ))}
        </div>
      ) : (
        <p className="admin-club-operations__closing-risk-empty muted">확인 필요한 회차 없음</p>
      )}

      {overflowCount > 0 ? (
        <p className="admin-club-operations__closing-risk-overflow tiny muted">외 {overflowCount}개 회차</p>
      ) : null}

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
  canOpenHost,
  item,
  variant = "active",
  showUnavailableTracking = true,
}: {
  canOpenHost: boolean;
  item: AdminClubClosingRiskItem;
  variant?: "active" | "resolved";
  showUnavailableTracking?: boolean;
}) {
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
      <span className="admin-club-operations__closing-risk-badge" data-state={closingRiskSafeStateCode(item.overallState)}>
        {closingRiskStateLabel(item.overallState)}
      </span>
      <span className="admin-club-operations__closing-risk-blocker">
        {closingRiskBlockerLabel(item.primaryBlocker)}
      </span>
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
