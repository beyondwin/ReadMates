import { RecordPublication } from "./record-publication";
import type { SessionRecordDraftSnapshot } from "./session-record-draft-panel";
import type { CSSProperties, JSX, ReactNode } from "react";
import type { HostSessionState } from "../../model/host-session-editor-model";
import type { HostSessionEditorLocation } from "../../model/host-session-editor-navigation";
import type { HostSessionEditorOverview } from "../../model/host-session-editor-view-model";
import { formatDateTimeLabel } from "@/shared/ui/readmates-display";

const recordsTarget: HostSessionEditorLocation = { section: "records", source: "manual" };

export function SessionOverviewSection({
  overview,
  sessionState,
  onNextAction,
  onCloseSession,
  liveSnapshot,
  publicHref,
  reviewKey,
  onPublishSession,
  lifecyclePending,
}: {
  overview: HostSessionEditorOverview;
  sessionState: HostSessionState | undefined;
  onNextAction: (target: HostSessionEditorLocation) => void;
  onCloseSession?: () => void | Promise<void>;
  liveSnapshot?: SessionRecordDraftSnapshot;
  publicHref?: string;
  reviewKey?: string;
  onPublishSession?: () => void | Promise<void>;
  lifecyclePending: boolean;
}): JSX.Element {
  const lifecycle = lifecyclePresentation(sessionState);

  return (
    <section
      id="host-editor-panel-overview"
      role="tabpanel"
      aria-labelledby="host-editor-tab-overview"
      className="surface rm-host-session-editor__overview"
      style={{ padding: 0, overflow: "hidden" }}
    >
      <OverviewRow title="다음 할 일">
        <div className="row-between" style={{ gap: 16, alignItems: "flex-start", flexWrap: "wrap" }}>
          <div style={{ minWidth: 0 }}>
            <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              <span className="badge badge-dot">{lifecycle.label}</span>
            </div>
            <p className="small" style={{ margin: "10px 0 0", color: "var(--text-2)" }}>
              {sessionState === "CLOSED" && overview.applied.exists
                ? "반영한 기록의 열람 범위를 확인하세요. 작업 중인 초안은 게시에 포함되지 않아요."
                : lifecycle.description}
            </p>
          </div>
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            {sessionState === "OPEN" && onCloseSession ? (
              <button
                type="button"
                className="btn btn-quiet btn-sm"
                disabled={lifecyclePending}
                onClick={() => void onCloseSession()}
              >
                모임 마감
              </button>
            ) : null}
            {sessionState === "CLOSED" ? (
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => onNextAction(
                overview.nextAction.enabled ? overview.nextAction.target : recordsTarget
              )}>
                {overview.nextAction.enabled ? overview.nextAction.label : "기록 편집"}
              </button>
            ) : null}
          </div>
        </div>

        {(sessionState === "CLOSED" || sessionState === "PUBLISHED") && liveSnapshot && onPublishSession && (
          <RecordPublication key={reviewKey ?? overview.applied.versionLabel} snapshot={liveSnapshot}
            published={sessionState === "PUBLISHED"} publicHref={publicHref} pending={lifecyclePending}
            onEdit={() => onNextAction(recordsTarget)} onPublish={() => void onPublishSession()} />
        )}

        {overview.nextAction.enabled && sessionState !== "CLOSED" && (
          <button type="button" className="btn btn-quiet btn-sm" style={{marginTop:16}}
            onClick={() => onNextAction(overview.nextAction.target)}>
            {overview.nextAction.label}
          </button>
        )}
      </OverviewRow>
      <details className="nr-record-versions">
        <summary>적용본과 초안 확인</summary>
        <OverviewRow title="현재 적용본" divided>
          <div className="row-between" style={{ gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>
            <div style={{minWidth:0,overflowWrap:"anywhere"}}>
              <div className="h3 editorial" style={{ margin: 0 }}>
                {overview.applied.exists ? overview.applied.versionLabel : "아직 적용된 기록이 없습니다"}
              </div>
              <p className="small" style={{ margin: "8px 0 0", color: "var(--text-2)" }}>
                {overview.applied.summary}
              </p>
            </div>
            <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              <span className="tiny" style={{ color: "var(--text-3)" }}>
                기록 공개 범위
              </span>
              <span className="badge">{overview.applied.visibilityLabel}</span>
            </div>
          </div>
          {overview.applied.appliedAt ? (
            <p className="tiny mono" style={{ margin: "10px 0 0", color: "var(--text-3)" }}>
              최근 반영{" "}
              <time dateTime={overview.applied.appliedAt}>{formatDateTimeLabel(overview.applied.appliedAt)}</time>
            </p>
          ) : null}
        </OverviewRow>

        <OverviewRow title="작업 중인 초안" divided>
          <div className="row-between" style={{ gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>
            <div style={{minWidth:0,overflowWrap:"anywhere"}}>
              <div className="h3 editorial" style={{ margin: 0 }}>
                {overview.draft.exists ? overview.draft.statusLabel : "준비된 초안이 없습니다"}
              </div>
              {overview.draft.sourceLabel ? (
                <p className="small" style={{ margin: "8px 0 0", color: "var(--text-2)" }}>
                  작성 방식 · {overview.draft.sourceLabel}
                </p>
              ) : (
                <p className="small" style={{ margin: "8px 0 0", color: "var(--text-2)" }}>
                  기록 편집에서 첫 초안을 시작할 수 있습니다.
                </p>
              )}
            </div>

          </div>
          {overview.draft.updatedAt ? (
            <p className="tiny mono" style={{ margin: "10px 0 0", color: "var(--text-3)" }}>
              최근 저장 <time dateTime={overview.draft.updatedAt}>{formatDateTimeLabel(overview.draft.updatedAt)}</time>
            </p>
          ) : null}
        </OverviewRow>
      </details>
    </section>
  );
}

function OverviewRow({ title, divided = false, children }: { title: string; divided?: boolean; children: ReactNode }) {
  const headingId = `host-editor-overview-${title === "현재 적용본" ? "applied" : title === "작업 중인 초안" ? "draft" : "next"}`;
  const style: CSSProperties = {
    padding: "24px 0",
    ...(divided ? { borderTop: "1px solid var(--line-soft)" } : {}),
  };

  return (
    <section aria-labelledby={headingId} style={style}>
      <h2 id={headingId} className="eyebrow" style={{ margin: "0 0 14px" }}>
        {title}
      </h2>
      {children}
    </section>
  );
}

function lifecyclePresentation(state: HostSessionState | undefined) {
  if (!state) {
    return {
      label: "모임 저장 전",
      description: "기본 정보를 저장하면 모임 상태를 관리할 수 있습니다.",
    };
  }
  if (state === "DRAFT") {
    return {
      label: "예정",
      description: "모임을 열기 전입니다. 기본 정보와 기록 초안을 준비할 수 있습니다.",
    };
  }
  if (state === "OPEN") {
    return {
      label: "열린 모임",
      description: "모임이 끝났다면 모임을 마감한 뒤 기록을 정리하세요.",
    };
  }
  if (state === "CLOSED") {
    return {
      label: "마감됨",
      description: "모임은 마감되었습니다. 기록 편집에서 원고를 반영한 뒤 아래에서 게시 범위를 확인하세요.",
    };
  }
  return {
    label: "게시됨",
    description: "기본 정보와 기록을 수정할 수 있습니다. 반영한 내용은 즉시 적용됩니다.",
  };
}
