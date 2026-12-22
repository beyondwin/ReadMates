import { type ChangeEvent, useState } from "react";
import {
  buildComposerSelection, composerCanPreview,
  type HostNotificationComposerDraft,
} from "@/features/host/model/host-notification-composer-model";
import { isClosingNotice } from "@/features/host/model/session-closing-model";
import type {
  HostNotificationEventType,
  HostSessionListItem,
  ManualNotificationConfirmRequest,
  ManualNotificationOptionsResponse,
  ManualNotificationPreviewRequest,
  ManualNotificationPreviewResponse,
} from "@/features/host/model/host-view-types";
import { HostNotificationComposer } from "./host-notification-composer";
import { HostNotificationComposerDialog } from "./host-notification-composer-dialog";
import {
  manualAudienceLabels,
  manualChannelLabels,
  manualSessionStateLabel,
  manualSessionVisibilityLabel,
  manualTemplateDescriptions,
} from "./manual-notification-labels";
import { ManualNotificationPreviewConfirmation } from "./manual-notification-preview";

type ManualNotificationWorkbenchProps = {
  attendanceHref?: (sessionId: string) => string;
  options: ManualNotificationOptionsResponse;
  hostSessions: HostSessionListItem[];
  initialSessionId: string | null;
  pendingSessionId?: string;
  initialEventType: HostNotificationEventType | null;
  preview: ManualNotificationPreviewResponse | null;
  busy: boolean;
  error: string | null;
  onPreview: (request: ManualNotificationPreviewRequest) => Promise<void>;
  onConfirm: (request: ManualNotificationConfirmRequest) => Promise<void>;
  onPreviewDismiss: () => void;
  onSessionChange?: (sessionId: string) => Promise<ManualNotificationOptionsResponse>;
  onLoadManualOptions?: (
    sessionId?: string,
    search?: string,
  ) => Promise<ManualNotificationOptionsResponse>;
  onLoadMoreManualMembers?: (
    sessionId?: string,
    search?: string,
    cursor?: string,
  ) => Promise<ManualNotificationOptionsResponse>;
  onDraftInvalidated?: () => void;
};

export function ManualNotificationWorkbench(props: ManualNotificationWorkbenchProps) {
  const [editing, setEditing] = useState(props.pendingSessionId === undefined && Boolean(props.initialEventType));
  const [preferredEventType, setPreferredEventType] = useState(
    props.initialEventType,
  );
  if (props.pendingSessionId !== undefined) {
    const session = props.options.session;
    const reminder = props.options.templates.find(t => t.eventType === "SESSION_REMINDER_DUE");
    if (!session || session.sessionId !== props.pendingSessionId || session.state !== "OPEN" ||
      !props.hostSessions.some(s => s.sessionId === session.sessionId) ||
      !reminder?.enabled || !reminder.allowedAudiences.includes("RSVP_PENDING")) {
      return <p role="alert">이 모임에는 미응답자 공지를 보낼 수 없어요. 모임 운영에서 열린 회차를 확인해 주세요.</p>;
    }
    const template = {
      ...reminder,
      label: "참석 의사 미응답자 공지",
      defaultAudience: "RSVP_PENDING" as const,
      allowedAudiences: ["RSVP_PENDING" as const],
    };
    return <ManualNotificationWorkbenchState {...props} key={"pending-" + session.sessionId + template.contentRevision}
      options={{ ...props.options, templates: [template] }} initialSessionId={session.sessionId}
      initialTemplate={template} editing={editing} onEdit={setEditing} onEventTypeSelected={setPreferredEventType} />;
  }
  const optionsSessionId = props.options.session?.sessionId;
  // A closing link names one notice. If it is unavailable, say why instead of preparing a different one.
  const keepsRequest = isClosingNotice(props.initialEventType)
    && preferredEventType === props.initialEventType
    && optionsSessionId === props.initialSessionId;
  const initialTemplate = props.options.templates.find(
    (item) => item.eventType === preferredEventType && (item.enabled || keepsRequest),
  ) ?? props.options.templates.find((item) => item.enabled);
  const resolvedSessionId = optionsSessionId
    && props.hostSessions.some((session) => session.sessionId === optionsSessionId)
    ? optionsSessionId
    : props.initialSessionId;
  const stateKey = [
    resolvedSessionId ?? "none",
    ...props.options.templates.map(
      (item) => `${item.eventType}:${item.contentRevision}`,
    ),
  ].join("|");

  return (
    <ManualNotificationWorkbenchState
      key={stateKey}
      {...props}
      editing={editing}
      onEdit={setEditing}
      initialSessionId={resolvedSessionId}
      initialTemplate={initialTemplate}
      onEventTypeSelected={setPreferredEventType}
    />
  );
}

function ManualNotificationWorkbenchState({
  attendanceHref,
  options,
  hostSessions,
  initialSessionId,
  preview,
  busy,
  error,
  onPreview,
  onConfirm,
  onPreviewDismiss,
  onSessionChange,
  onLoadManualOptions,
  onLoadMoreManualMembers,
  onDraftInvalidated,
  initialTemplate,
  pendingSessionId,
  editing,
  onEdit,
  onEventTypeSelected,
}: ManualNotificationWorkbenchProps & {
  editing: boolean;
  onEdit: (editing: boolean) => void;
  initialTemplate: ManualNotificationOptionsResponse["templates"][number] | undefined;
  onEventTypeSelected: (eventType: HostNotificationEventType) => void;
}) {
  const [draft, setDraft] = useState<HostNotificationComposerDraft>({
    sessionId: initialSessionId ?? "",
    eventType: initialTemplate?.eventType ?? "SESSION_REMINDER_DUE",
    contentRevision: initialTemplate?.contentRevision ?? "",
    recipientMode: initialTemplate?.defaultAudience ?? "ALL_ACTIVE_MEMBERS",
    requestedChannels: initialTemplate?.defaultChannels ?? "BOTH",
    selectedMembershipIds: [],
  });
  const [search, setSearch] = useState("");
  const [memberError, setMemberError] = useState<string | null>(null);

  const changeDraft = (next: HostNotificationComposerDraft) => {
    setDraft(next);
    onDraftInvalidated?.();
  };

  const selectTemplate = (eventType: HostNotificationEventType) => {
    const template = options.templates.find((item) => item.eventType === eventType);
    if (!template) {
      return;
    }
    onEventTypeSelected(eventType);
    changeDraft({
      ...draft,
      eventType,
      contentRevision: template.contentRevision,
      recipientMode: template.defaultAudience,
      requestedChannels: template.defaultChannels,
      selectedMembershipIds: [],
    });
  };

  const runMemberLoad = async (callback: () => Promise<unknown>) => {
    try {
      await callback();
      setMemberError(null);
    } catch {
      setMemberError("멤버를 불러오지 못했습니다. 다시 시도해 주세요.");
    }
  };

  const selectedSession = hostSessions.find(
    (session) => session.sessionId === draft.sessionId,
  );
  const currentTemplate = options.templates.find(
    (template) => template.eventType === draft.eventType,
  );
  const pending = draft.recipientMode === "RSVP_PENDING";
  const pendingDescription = "아직 답하지 않은 멤버에게 참석 여부를 알려 달라고 요청합니다.";
  const canSummarize = Boolean(selectedSession && currentTemplate?.enabled && composerCanPreview(draft));
  const expanded = editing || !canSummarize || Boolean(error || memberError);
  const buildOperationsSelection = () => buildComposerSelection(draft);
  const handleSessionSelect = (event: ChangeEvent<HTMLSelectElement>) => {
    const sessionId = event.currentTarget.value;
    changeDraft({ ...draft, sessionId, selectedMembershipIds: [] });
    setSearch("");
    void runMemberLoad(async () => {
      await onSessionChange?.(sessionId);
    });
  };
  const handleSearch = async (value: string) => {
    setSearch(value);
    await runMemberLoad(async () => {
      await onLoadManualOptions?.(
        draft.sessionId || undefined,
        value || undefined,
      );
    });
  };
  const handleLoadMore = async () => {
    await runMemberLoad(async () => {
      await onLoadMoreManualMembers?.(
        draft.sessionId || undefined,
        search || undefined,
        options.members.nextCursor ?? undefined,
      );
    });
  };
  const handleConfirm = (resendConfirmed: boolean) => preview
    ? onConfirm({
        ...buildOperationsSelection(),
        previewId: preview.previewId,
        resendConfirmed,
      })
    : Promise.resolve();

  return (
    <section
      className="rm-notification-workbench"
      aria-labelledby="manual-notification-title"
    >
      {selectedSession && currentTemplate && (
        <section className="nr-host-letter" aria-label="선택한 공지 요약">
          <p className="eyebrow">누가 받나요?</p>
          <h2>{manualAudienceLabels[buildOperationsSelection().audience]}
            {draft.recipientMode === "SELECTED_MEMBERS" && " " + draft.selectedMembershipIds.length + "명"}에게 발송
          </h2>
          <p className="eyebrow">{pending ? "참석 의사 확인" : currentTemplate.label} · {manualChannelLabels[draft.requestedChannels]}</p>
          <strong>{selectedSession.bookTitle}</strong>
          <p>{selectedSession.sessionNumber}회차 · {selectedSession.date}</p>
          <p>{!currentTemplate.enabled && currentTemplate.disabledReason
            ? currentTemplate.disabledReason
            : <>{pending ? pendingDescription : manualTemplateDescriptions[draft.eventType]} 보내기 전에 최종 문안과 수신 인원을 확인해 주세요.</>}</p>
          <button type="button" className="btn btn-primary" disabled={busy || !currentTemplate.enabled || !composerCanPreview(draft)}
            onClick={()=>void onPreview(buildOperationsSelection())}>발송 문안 확인</button>
        </section>
      )}
      <h2 id="manual-notification-title" className="nr-notice-settings">
        {canSummarize && !error && !memberError ? (
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls="manual-notification-options"
            onClick={() => onEdit(!editing)}
          >
            새 알림 발송
            <span aria-hidden="true">{expanded ? "접기 ↑" : pendingSessionId !== undefined ? "발송 채널 변경 ↓" : "회차와 대상 변경 ↓"}</span>
          </button>
        ) : "새 알림 발송"}
      </h2>
      <div id="manual-notification-options" hidden={!expanded}>
        <header className="rm-notification-workbench__header">
          <div>
            <p>선택만으로는 발송되지 않습니다. 미리보기에서 최종 확인합니다.</p>
          </div>
          <span className="badge">미리보기 후 발송</span>
        </header>

        <div className="rm-notification-workbench__primary-decisions">
          <section
            className="rm-notification-workbench__decision"
            aria-labelledby="manual-notification-session-title"
          >
            <header className="rm-notification-workbench__decision-heading">
              <span className="rm-notification-workbench__step">01</span>
              <div>
                <h3 id="manual-notification-session-title">대상 회차</h3>
                <p>알림의 기준이 되는 모임</p>
              </div>
            </header>
            <div className="rm-notification-workbench__decision-control">
              {hostSessions.length === 0 ? (
                <div className="rm-notification-workbench__empty">
                  <p>선택 가능한 모임이 없습니다.</p>
                  <a className="btn btn-quiet btn-sm" href="/app/host/sessions">
                    모임 관리로 이동
                  </a>
                </div>
              ) : (
                <>
                  <label className="label" htmlFor="manual-notification-session">
                    모임 선택
                  </label>
                  <select
                    id="manual-notification-session"
                    className="input"
                    value={draft.sessionId}
                    disabled={busy || pendingSessionId !== undefined}
                    onChange={handleSessionSelect}
                  >
                    {hostSessions.map((session) => (
                      <option key={session.sessionId} value={session.sessionId}>
                        {session.sessionNumber}회차 · {session.bookTitle} · {session.date}
                      </option>
                    ))}
                  </select>
                </>
              )}
              {selectedSession ? (
                <p className="rm-notification-workbench__session-context">
                  {manualSessionStateLabel(selectedSession.state)}
                  {" · "}
                  {manualSessionVisibilityLabel(selectedSession.visibility)}
                  {" · "}
                  {options.session?.feedbackDocumentUploaded
                    ? "피드백 문서 준비됨"
                    : "피드백 문서 준비 전"}
                </p>
              ) : null}
            </div>
          </section>

          <section
            className="rm-notification-workbench__decision"
            aria-labelledby="manual-notification-template-title"
          >
            <header className="rm-notification-workbench__decision-heading">
              <span className="rm-notification-workbench__step">02</span>
              <div>
                <h3 id="manual-notification-template-title">알림 종류</h3>
                <p>발송할 안내의 성격</p>
              </div>
            </header>
            <div className="rm-notification-workbench__decision-control">
              <fieldset
                className="rm-notification-choice-grid"
                aria-labelledby="manual-notification-template-title"
              >
              {options.templates.map((template) => {
                const reasonId = `manual-notification-template-${template.eventType}-reason`;
                return (
                  <label
                    key={template.eventType}
                    className="rm-notification-choice-card"
                    data-selected={draft.eventType === template.eventType ? "true" : "false"}
                    data-disabled={!template.enabled ? "true" : "false"}
                  >
                    <input
                      type="radio"
                      name="manual-notification-template"
                      aria-label={template.label}
                      aria-describedby={template.disabledReason ? reasonId : undefined}
                      checked={draft.eventType === template.eventType}
                      disabled={busy || !template.enabled}
                      onChange={() => selectTemplate(template.eventType)}
                    />
                    <span className="rm-notification-choice-card__mark" aria-hidden="true">✓</span>
                    <strong>{template.label}</strong>
                    <span>{pending && template.eventType === draft.eventType ? pendingDescription : manualTemplateDescriptions[template.eventType]}</span>
                    {template.disabledReason ? (
                      <span
                        id={reasonId}
                        className="rm-notification-choice-card__reason"
                      >
                        {template.disabledReason}
                      </span>
                    ) : null}
                  </label>
                );
              })}
              </fieldset>
            </div>
          </section>
        </div>

        <HostNotificationComposer
          presentation="workbench"
          attendanceHref={selectedSession && buildOperationsSelection().audience === "CONFIRMED_ATTENDEES"
            ? attendanceHref?.(selectedSession.sessionId) : undefined}
          previewButtonLabel="미리보기 열기"
          options={options}
          eventType={draft.eventType}
          draft={draft}
          preview={preview}
          busy={busy}
          error={error ?? memberError}
          onDraftChange={changeDraft}
          onSearch={handleSearch}
          onLoadMore={handleLoadMore}
          onPreview={() => onPreview(buildOperationsSelection())}
          onConfirm={handleConfirm}
          onSkip={() => undefined}
          showSkip={false}
          recipientModes={currentTemplate?.allowedAudiences ?? []}
        />

      </div>

      <HostNotificationComposerDialog
        open={preview !== null}
        busy={busy}
        variant="side-sheet"
        title="발송 전 확인"
        description="최종 대상과 채널을 확인한 뒤 발송합니다."
        onClose={onPreviewDismiss}
      >
        {preview ? (
          <>
            <div
              className="row"
              style={{ justifyContent: "space-between", marginBottom: 12 }}
            >
              <strong style={{ flex: "1 1 0", minWidth: 0, overflowWrap: "anywhere" }}>
                {selectedSession ? `${selectedSession.sessionNumber}회차 · ${selectedSession.bookTitle}` : "공지 미리보기"}
              </strong>
              <button
                type="button"
                className="btn btn-quiet btn-sm"
                disabled={busy}
                onClick={onPreviewDismiss}
              >
                닫기
              </button>
            </div>
            <ManualNotificationPreviewConfirmation
              key={preview.previewId}
              preview={preview}
              busy={busy}
              presentation="side-sheet"
              error={error ?? memberError}
              onRefreshPreview={() => onPreview(buildOperationsSelection())}
              onConfirm={handleConfirm}
            />
          </>
        ) : null}
      </HostNotificationComposerDialog>
    </section>
  );
}
