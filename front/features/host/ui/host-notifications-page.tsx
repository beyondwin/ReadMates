
import { type AnchorHTMLAttributes, type ComponentType, type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { isClosingNotice, sessionClosingHref } from "@/features/host/model/session-closing-model";
import { HostNotificationOperationsRail } from "./notifications/host-notification-operations-rail";
import { ManualNotificationWorkbench } from "./notifications/manual-notification-workbench";
import { NotificationOperationsDisclosure } from "./notifications/notification-operations-disclosure";
import type {
  HostSessionListItem,
  HostNotificationEventType,
  HostNotificationPolicyResponse,
  ManualNotificationConfirmRequest,
  ManualNotificationDispatchListItem,
  ManualNotificationOptionsResponse,
  ManualNotificationPreviewRequest,
  ManualNotificationPreviewResponse,
} from "@/features/host/model/host-view-types";
import {
  type HostNotificationDeliveryItem,
  type HostNotificationEventItem,
  type HostNotificationSummary,
  type NotificationTestMailAuditItem,
  type SendNotificationTestMailRequest,
} from "./notifications/notification-formatters";
import { RestoreNotificationDialog } from "./notifications/restore-notification-dialog";
import { ManualNotificationDispatchLedger } from "./notifications/manual-notification-dispatch-ledger";

export type HostNotificationsLinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  to: string;
  children: ReactNode;
};

function PlainNotificationsLink({ to, children, ...props }: HostNotificationsLinkProps) {
  return <a {...props} href={to}>{children}</a>;
}

function manualErrorText(error: unknown, fallback: string, audience?: ManualNotificationPreviewRequest["audience"]) {
  const code = error && typeof error === "object" && "code" in error ? error.code : null;
  switch (code) {
    case "MANUAL_NOTIFICATION_REMINDER_DUPLICATE":
      return "오늘 전날 알림이 예정됐거나 이미 요청됐어요. 미응답자 공지는 추가로 보내지 않아요.";
    case "MANUAL_NOTIFICATION_POLICY_UNAVAILABLE":
      return "자동 알림 설정을 확인할 수 없어요. 전날 알림 설정을 저장한 후 다시 시도해 주세요.";
    case "MANUAL_NOTIFICATION_AUDIENCE_EMPTY":
      return audience === "CONFIRMED_ATTENDEES"
        ? "출석으로 저장한 멤버 중 이 채널로 공지를 받을 사람이 없어요. 출석 명단과 채널을 확인해 주세요."
        : "지금 이 채널로 공지를 받을 멤버가 없어요.";
    case "MANUAL_NOTIFICATION_DELIVERY_PENDING":
      return "직전 요청의 전달을 기다리고 있어요. 중계 후 최대 5분 동안 재발송을 보류합니다.";
    case "MANUAL_NOTIFICATION_RECIPIENTS_CHANGED":
      return "수신 대상이나 직전 공지가 바뀌었어요. 미리보기를 다시 만들어 주세요.";
    default: return fallback;
  }
}

type HostNotificationsPageProps = {
  LinkComponent?: ComponentType<HostNotificationsLinkProps>;
  attendanceHref?: (sessionId: string) => string;
  summary: HostNotificationSummary;
  events: HostNotificationEventItem[];
  deliveries: HostNotificationDeliveryItem[];
  audit: NotificationTestMailAuditItem[];
  hostSessions?: HostSessionListItem[];
  manualOptions: ManualNotificationOptionsResponse;
  manualDispatches?: ManualNotificationDispatchListItem[];
  initialManualSelection: {
    pendingSessionId?: string;
    recordSessionMissing?: boolean;
    sessionId: string | null;
    eventType: HostNotificationEventType | null;
  };
  hasMoreEvents?: boolean;
  hasMoreDeliveries?: boolean;
  hasMoreAudit?: boolean;
  hasMoreManualDispatches?: boolean;
  isLoadingMoreEvents?: boolean;
  isLoadingMoreDeliveries?: boolean;
  isLoadingMoreAudit?: boolean;
  isLoadingMoreManualDispatches?: boolean;
  onProcess: () => Promise<unknown>;
  onRetry: (id: string) => Promise<unknown>;
  onRestore: (id: string) => Promise<unknown>;
  onSendTestMail: (request: SendNotificationTestMailRequest) => Promise<unknown>;
  onPreviewManual: (request: ManualNotificationPreviewRequest) => Promise<ManualNotificationPreviewResponse>;
  onConfirmManual: (request: ManualNotificationConfirmRequest) => Promise<unknown>;
  onLoadMoreEvents?: () => Promise<unknown>;
  onLoadMoreDeliveries?: () => Promise<unknown>;
  onLoadMoreAudit?: () => Promise<unknown>;
  onLoadMoreManualDispatches?: () => Promise<unknown>;
  onLoadManualOptions?: (sessionId?: string, search?: string) => Promise<ManualNotificationOptionsResponse>;
  onLoadMoreManualMembers?: (sessionId?: string, search?: string, cursor?: string) => Promise<ManualNotificationOptionsResponse>;
  isRefreshing?: boolean;
  manualPending?: boolean;
  policy?: HostNotificationPolicyResponse;
  policyPending?: boolean;
  policyError?: string | null;
  policyLoadError?: string | null;
  policyLoading?: boolean;
  onPolicyChange?: (enabled: boolean) => Promise<unknown>;
  onPolicyRetry?: () => Promise<unknown>;
};

type HostNotificationMessage = {
  kind: "alert" | "status";
  text: string;
  closingSessionId?: string;
};

type PendingAction =
  | { kind: "process" }
  | { kind: "retry"; id: string }
  | { kind: "restore"; id: string }
  | { kind: "test-mail" };

export function HostNotificationsPage({
  LinkComponent = PlainNotificationsLink,
  attendanceHref,
  summary,
  events,
  deliveries,
  audit,
  hostSessions = [],
  manualOptions,
  manualDispatches,
  initialManualSelection,
  hasMoreEvents = false,
  hasMoreDeliveries = false,
  hasMoreAudit = false,
  hasMoreManualDispatches = false,
  isLoadingMoreEvents = false,
  isLoadingMoreDeliveries = false,
  isLoadingMoreAudit = false,
  isLoadingMoreManualDispatches = false,
  onProcess,
  onRetry,
  onRestore,
  onSendTestMail,
  onPreviewManual,
  onConfirmManual,
  onLoadMoreEvents,
  onLoadMoreDeliveries,
  onLoadMoreAudit,
  onLoadMoreManualDispatches,
  onLoadManualOptions,
  onLoadMoreManualMembers,
  isRefreshing = false,
  manualPending = false,
  policy,
  policyPending = false,
  policyError = null,
  policyLoadError = null,
  policyLoading = false,
  onPolicyChange = async () => undefined,
  onPolicyRetry = async () => undefined,
}: HostNotificationsPageProps) {
  const [restoreTarget, setRestoreTarget] = useState<HostNotificationDeliveryItem | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [testEmail, setTestEmail] = useState("");
  const [message, setMessage] = useState<HostNotificationMessage | null>(null);
  const requestedRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The preview closes on success; continue at the way back rather than at the send button.
    if (message?.closingSessionId) requestedRef.current?.focus();
  }, [message]);
  const sessionLabel = (id: string) => {
    const number = hostSessions.find((item) => item.sessionId === id)?.sessionNumber;
    return number ? `${number}회차 ` : "";
  };
  const { recordSessionMissing } = initialManualSelection;
  const closingSessionId = !recordSessionMissing && isClosingNotice(initialManualSelection.eventType)
    ? initialManualSelection.sessionId : null;
  const [manualPreview, setManualPreview] = useState<ManualNotificationPreviewResponse | null>(null);
  const [manualError, setManualError] = useState<string | null>(null);
  const manualBusy = manualPending;
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const processableCount = Math.max(0, summary.pending) + Math.max(0, summary.failed);
  const hasVisibleProcessableDelivery = deliveries.some(
    (item) =>
      item.channel === "EMAIL"
      && (item.status === "PENDING" || item.status === "FAILED"),
  );
  const hasVisibleProcessableEvent = events.some(
    (item) => item.status === "PENDING" || item.status === "FAILED",
  );
  const hasProcessableNotifications =
    processableCount > 0
    || hasVisibleProcessableDelivery
    || hasVisibleProcessableEvent;
  const isBusy = pendingAction !== null || manualBusy || isRefreshing;
  const visibleManualOptions = manualOptions;
  const visibleManualDispatches = manualDispatches ?? manualOptions.recentDispatches;

  const isPending = (kind: PendingAction["kind"], id?: string) => {
    if (!pendingAction || pendingAction.kind !== kind) {
      return false;
    }

    return "id" in pendingAction ? pendingAction.id === id : true;
  };

  const runAction = async (action: PendingAction, callback: () => Promise<unknown>, successMessage: string) => {
    if (isBusy) {
      return;
    }

    setPendingAction(action);
    setMessage(null);
    try {
      await callback();
      setMessage({ kind: "status", text: successMessage });
    } catch {
      setMessage({ kind: "alert", text: "작업을 완료하지 못했습니다. 목록을 새로고침한 뒤 다시 시도해 주세요." });
    } finally {
      setPendingAction(null);
    }
  };

  const handleProcess = () => {
    if (!hasProcessableNotifications) {
      return;
    }

    void runAction({ kind: "process" }, onProcess, "대기/실패 알림 처리를 요청했습니다.");
  };

  const handleRetry = (item: HostNotificationDeliveryItem) => {
    void runAction({ kind: "retry", id: item.id }, () => onRetry(item.id), "알림 재시도를 요청했습니다.");
  };

  const handleRestore = (item: HostNotificationDeliveryItem) => {
    if (isBusy) {
      return;
    }

    setPendingAction({ kind: "restore", id: item.id });
    setMessage(null);
    setRestoreError(null);

    void (async () => {
      try {
        await onRestore(item.id);
        setRestoreTarget(null);
        setMessage({ kind: "status", text: "중단된 알림을 발송 대기 상태로 복구했습니다." });
      } catch {
        setRestoreError("복구하지 못했습니다. 목록을 새로고침한 뒤 다시 시도해 주세요.");
      } finally {
        setPendingAction(null);
      }
    })();
  };

  const submitTestMail = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const recipientEmail = testEmail.trim();
    if (!recipientEmail) {
      setMessage({ kind: "alert", text: "테스트 메일 주소를 입력해 주세요." });
      return;
    }

    void runAction({ kind: "test-mail" }, async () => {
      await onSendTestMail({ recipientEmail });
      setTestEmail("");
    }, "테스트 메일 발송을 요청했습니다.");
  };

  const handleManualPreview = async (request: ManualNotificationPreviewRequest) => {
    if (isBusy) {
      return;
    }

    setManualError(null);
    setManualPreview(null);
    try {
      const preview = await onPreviewManual(request);
      setManualPreview(preview);
    } catch (error) {
      setManualError(manualErrorText(error, "미리보기를 만들지 못했습니다. 모임과 대상 조건을 확인해 주세요.", request.audience));
    }
  };

  const handleManualConfirm = async (request: ManualNotificationConfirmRequest) => {
    if (isBusy) {
      return;
    }

    setManualError(null);
    try {
      await onConfirmManual(request);
      setManualPreview(null);
      setMessage({
        kind: "status",
        text: "수동 알림 발송을 요청했습니다.",
        closingSessionId: isClosingNotice(request.eventType) ? request.sessionId : undefined,
      });
    } catch (error) {
      if (request.audience === "RSVP_PENDING") setManualPreview(null);
      setManualError(manualErrorText(error, request.audience === "RSVP_PENDING"
        ? "요청 결과를 확인하지 못했어요. 다시 보내기 전에 발송 이력을 확인해 주세요."
        : "발송을 요청하지 못했습니다. 미리보기 만료 또는 중복 발송 여부를 확인해 주세요.", request.audience));
    }
  };

  const handleManualSessionChange = async (sessionId: string) => {
    if (!onLoadManualOptions) return visibleManualOptions;
    setManualError(null);
    setManualPreview(null);
    try {
      return await onLoadManualOptions(sessionId, undefined);
    } catch (error) {
      setManualError("모임 정보를 불러오지 못했습니다.");
      throw error;
    }
  };

  const handleLoadManualOptions = async (sessionId?: string, search?: string) => {
    if (!onLoadManualOptions) return visibleManualOptions;
    return onLoadManualOptions(sessionId, search);
  };

  const handleLoadMoreManualMembers = async (sessionId?: string, search?: string, cursor?: string) => {
    if (!onLoadMoreManualMembers || !cursor) return visibleManualOptions;
    return onLoadMoreManualMembers(sessionId, search, cursor);
  };

  return (
    <main className="rm-host-notifications-page">
      <header className="rm-host-notifications-page__header">
        <div className="container">
          {closingSessionId && (
            <LinkComponent className="nr-closing-return" to={sessionClosingHref(closingSessionId)}>
              ← {sessionLabel(closingSessionId)}마감과 공개
            </LinkComponent>
          )}
          <div className="eyebrow">호스트</div>
          <h1>모임 공지</h1>

        </div>
      </header>

      <div className="container rm-host-notifications-page__body">
        {message?.closingSessionId ? (
          <div className="nr-notice-requested" role="status" tabIndex={-1} ref={requestedRef}>
            <p>{message.text}</p>
            <LinkComponent className="btn btn-primary" to={sessionClosingHref(message.closingSessionId)}>
              {sessionLabel(message.closingSessionId)}마감으로 돌아가기
            </LinkComponent>
          </div>
        ) : message ? <p role={message.kind === "alert" ? "alert" : "status"}>{message.text}</p> : null}

        {recordSessionMissing ? (
          <div className="nr-notice-requested">
            <p role="alert">공지할 회차를 이 클럽에서 확인하지 못했어요. 다른 회차에 보내지 않도록 작성을 멈췄어요.</p>
            <LinkComponent className="btn btn-quiet" to="/app/host/sessions">회차 목록</LinkComponent>
          </div>
        ) : <ManualNotificationWorkbench
          attendanceHref={attendanceHref}
          options={visibleManualOptions}
          hostSessions={hostSessions}
          initialSessionId={initialManualSelection.sessionId}
          pendingSessionId={initialManualSelection.pendingSessionId}
          initialEventType={initialManualSelection.eventType}
          preview={manualPreview}
          busy={manualBusy || isRefreshing}
          error={manualError}
          onPreview={handleManualPreview}
          onConfirm={handleManualConfirm}
          onPreviewDismiss={() => {
            setManualPreview(null);
            setManualError(null);
          }}
          onSessionChange={handleManualSessionChange}
          onLoadManualOptions={handleLoadManualOptions}
          onLoadMoreManualMembers={handleLoadMoreManualMembers}
          onDraftInvalidated={() => {
            setManualPreview(null);
            setManualError(null);
          }}
        />}

        <HostNotificationOperationsRail
          summary={summary}
          policy={policy}
          processableCount={processableCount}
          hasProcessableNotifications={hasProcessableNotifications}
          processPending={isPending("process")}
          isRefreshing={isRefreshing}
          pageBusy={isBusy}
          onProcess={handleProcess}
          onPolicyChange={onPolicyChange}
          onPolicyRetry={onPolicyRetry}
          policyPending={policyPending}
          policyError={policyError}
          policyLoadError={policyLoadError}
          policyLoading={policyLoading}
        />

        <ManualNotificationDispatchLedger variant="recent" limit={3} dispatches={visibleManualDispatches} />

        <NotificationOperationsDisclosure
          summary={summary}
          events={events}
          deliveries={deliveries}
          manualDispatches={visibleManualDispatches}
          audit={audit}
          retryPendingId={pendingAction?.kind === "retry" ? pendingAction.id : null}
          restorePendingId={pendingAction?.kind === "restore" ? pendingAction.id : null}
          disabled={isBusy}
          hasMoreEvents={hasMoreEvents}
          hasMoreDeliveries={hasMoreDeliveries}
          hasMoreManualDispatches={hasMoreManualDispatches}
          hasMoreAudit={hasMoreAudit}
          isLoadingMoreEvents={isLoadingMoreEvents}
          isLoadingMoreDeliveries={isLoadingMoreDeliveries}
          isLoadingMoreManualDispatches={isLoadingMoreManualDispatches}
          isLoadingMoreAudit={isLoadingMoreAudit}
          testMailValue={testEmail}
          testMailPending={isPending("test-mail")}
          onTestMailValueChange={setTestEmail}
          onSubmitTestMail={submitTestMail}
          onRetry={handleRetry}
          onRestore={(item) => {
            setRestoreError(null);
            setRestoreTarget(item);
          }}
          onLoadMoreEvents={onLoadMoreEvents}
          onLoadMoreDeliveries={onLoadMoreDeliveries}
          onLoadMoreManualDispatches={onLoadMoreManualDispatches}
          onLoadMoreAudit={onLoadMoreAudit}
        />
      </div>

      {restoreTarget ? (
        <RestoreNotificationDialog
          item={restoreTarget}
          submitting={isPending("restore", restoreTarget.id)}
          error={restoreError}
          onClose={() => setRestoreTarget(null)}
          onConfirm={() => handleRestore(restoreTarget)}
        />
      ) : null}
    </main>
  );
}
