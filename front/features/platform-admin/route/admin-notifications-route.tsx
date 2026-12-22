import { AdminClubFilter } from "../ui/admin-club-filter";
import { AdminClubNames } from "../ui/admin-club-names";
import { useContext, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { platformAdminSummaryQuery } from "@/features/platform-admin/queries/platform-admin-queries";
import {
  platformAdminNotificationDeliveriesQuery,
  platformAdminNotificationEventsQuery,
  platformAdminNotificationSnapshotQuery,
  platformAdminReplayOutcomeQuery,
  useConfirmAdminNotificationReplayMutation,
  useReconcileAdminMail,
  useMailHandoff,
  useRecordDeliveryRecovery,
  usePreviewAdminNotificationReplayMutation,
} from "@/features/platform-admin/queries/platform-admin-notifications-queries";
import {
  replayReasonTooLong,
  type AdminNotificationReplayPreview,
} from "@/features/platform-admin/model/platform-admin-notifications-model";
import { AdminNotificationsPage } from "@/features/platform-admin/ui/admin-notifications-page";

const GENERIC_ERROR = "알림 운영 정보를 처리하지 못했습니다. 다시 시도해 주세요.";

export function AdminNotificationsRoute() {
  const [params] = useSearchParams();
  const summary = useQuery(platformAdminSummaryQuery());
  const role = summary.isSuccess ? summary.data.platformRole : "SUPPORT";
  return (
    <NotificationWorkspace
      key={JSON.stringify([params.getAll("clubId"), params.getAll("eventId"), params.get("mail"), params.getAll("review"), role])}
      owner={role === "OWNER"}
      allowed={role === "OWNER" || role === "OPERATOR"}
    />
  );
}

function NotificationWorkspace({ allowed, owner }: { allowed: boolean; owner: boolean }) {
  const [searchParams, setParams] = useSearchParams();
  const clubs = useContext(AdminClubNames);
  const [eventCursor, setEventCursor] = useState<string>();
  const [deliveryCursor, setDeliveryCursor] = useState<string>();
  const focus = searchParams.get("focus");
  const clubId = searchParams.get("clubId") ?? undefined;
  const eventId = searchParams.get("eventId") ?? undefined;
  const selected = eventId !== undefined;
  const reviews = searchParams.getAll("review");
  const mail = searchParams.get("mail");
  const ownerFilter = mail === "OWNER_REVIEW" || mail === "OWNER_FREE";
  const fromHeld = mail === "HELD" || mail === "UNASSIGNED" || ownerFilter;
  const fromWaiting = mail === "WAITING";
  const review = selected && (fromHeld || fromWaiting) ? "inspect" : reviews.length === 0 ? undefined
    : selected && reviews.length === 1 && reviews[0] === "stopped" ? "stopped" : "inspect";
  const mailFilter: Record<string, string> = mail === "DEAD" || mail === "FAILED" || fromHeld || fromWaiting ? { mail } : {};
  const status = !selected ? mailFilter.mail : undefined;
  const viewingHolds = fromHeld && !selected;
  const waitingOnly = status === "WAITING";
  const unassignedOnly = status === "UNASSIGNED" || status === "OWNER_FREE";
  const ownerReviewOnly = ownerFilter && !selected;
  const [replayPreview, setReplayPreview] = useState<AdminNotificationReplayPreview | null>(null);
  const [replayReason, setReplayReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const snapshotQuery = useQuery({
    ...platformAdminNotificationSnapshotQuery(),
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });
  const eventsQuery = useQuery({
    ...platformAdminNotificationEventsQuery({ clubId, eventId, cursor: eventCursor, waitingOnly }),
    refetchInterval: fromWaiting ? 15_000 : false,
  });
  const deliveriesQuery = useQuery({
    ...platformAdminNotificationDeliveriesQuery({
      clubId, eventId, cursor: deliveryCursor, heldOnly: viewingHolds, unassignedOnly, ownerReviewOnly,
      deliveryStatus: viewingHolds ? "DEAD" : waitingOnly ? undefined : status,
      channel: status && !waitingOnly ? "EMAIL" : undefined,
    }),
    enabled: !waitingOnly,
    refetchInterval: fromWaiting && selected ? 15_000 : false,
  });
  const previewMutation = usePreviewAdminNotificationReplayMutation();
  const confirmMutation = useConfirmAdminNotificationReplayMutation();

  const validClub = !searchParams.has("clubId") || (searchParams.getAll("clubId").length === 1 && !!clubId && clubs.has(clubId));
  const validEvent = !selected || Boolean(
    clubId && eventId && searchParams.getAll("eventId").length === 1 &&
    eventsQuery.data?.items.length === 1 && !eventsQuery.data.nextCursor &&
    eventsQuery.data.items[0].club.clubId === clubId && eventsQuery.data.items[0].eventId === eventId &&
    deliveriesQuery.data?.items.every(row => row.eventId === eventId && row.club.clubId === clubId),
  );
  const unsupportedWait = waitingOnly && eventsQuery.data?.items.some(row =>
    row.source !== "MANUAL" || row.status !== "PUBLISHED" || row.waitingSeconds == null ||
    (clubId && row.club.clubId !== clubId));
  const unsupportedHolds = viewingHolds && deliveriesQuery.data?.items.some(row =>
    row.channel !== "EMAIL" || row.status !== "DEAD" || row.safeErrorCode !== "mail_ambiguous" || row.heldMinutes == null ||
    (ownerReviewOnly && (!owner || !row.handoff?.ownerReason)) ||
    (unassignedOnly && row.handoff?.assignment !== "FREE"));
  const validScope = allowed && validClub;
  const receipt = validScope ? (searchParams.get("replay") ?? "") : "";
  const outcome = useQuery(platformAdminReplayOutcomeQuery(confirmMutation.isPending ? "" : receipt, clubId));
  const canReplay = review !== "inspect" && validScope && validEvent && !status && !receipt && eventsQuery.isSuccess && deliveriesQuery.isSuccess;
  const reconciliation = useReconcileAdminMail();
  const handoff = useMailHandoff();
  const recovery = useRecordDeliveryRecovery();
  const canRecover = fromWaiting && owner && validScope && selected && validEvent && !receipt && !replayPreview &&
    searchParams.getAll("mail").length === 1 && !reviews.length && !deliveryCursor && !success &&
    eventsQuery.isSuccess && deliveriesQuery.isSuccess && !deliveriesQuery.data.items.length && !deliveriesQuery.data.nextCursor;
  const busy = recovery.isPending || handoff.isPending || previewMutation.isPending || confirmMutation.isPending || reconciliation.isPending;
  const canReconcile = owner && validScope && selected && validEvent && !receipt && !replayPreview &&
    eventsQuery.isSuccess && deliveriesQuery.isSuccess && reviews.length <= 1 &&
    (!reviews.length || reviews[0] === "inspect" || reviews[0] === "stopped");

  useEffect(() => {
    if (!replayPreview || busy) return;
    const timeout = window.setTimeout(
      () => {
        setReplayPreview(null);
        setError("확인 시간이 지났습니다. 대상을 다시 확인해 주세요.");
      },
      Math.max(0, Date.parse(replayPreview.expiresAt) - Date.now()),
    );
    return () => window.clearTimeout(timeout);
  }, [busy, replayPreview]);

  function showReceipt(id?: string) {
    const params = new URLSearchParams(searchParams);
    if (id) params.set("replay", id);
    else params.delete("replay");
    setParams(params, { replace: true, preventScrollReset: true });
  }

  const tracked = outcome.data;
  const { refetch: refreshDeliveries } = deliveriesQuery;
  const { refetch: refreshSnapshot } = snapshotQuery;
  useEffect(() => {
    // Query structural sharing keeps the reference stable for unchanged counts.
    if (tracked) {
      void refreshDeliveries();
      void refreshSnapshot();
    }
  }, [tracked, refreshDeliveries, refreshSnapshot]);

  async function previewReplay() {
    if (busy) return;
    setReplayPreview(null);
    if (!canReplay) {
      setError("현재 역할은 재처리를 실행할 수 없습니다.");
      return;
    }
    setError(null);
    setSuccess(null);
    try {
      const preview = await previewMutation.mutateAsync({
        clubId, eventId, ...(review === "stopped" ? { deliveryStatus: "DEAD" } : {}),
      });
      setReplayPreview(preview);
    } catch {
      setError(selected
        ? "이 요청의 대상을 확인하지 못했습니다. 다른 발송 요청은 처리하지 않았습니다."
        : "대상을 확인하지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
    }
  }

  async function confirmReplay() {
    if (!canReplay || busy || !replayPreview?.matchedCount || !replayReason.trim() || replayReasonTooLong(replayReason))
      return;
    if (!(Date.parse(replayPreview.expiresAt) > Date.now())) {
      setReplayPreview(null);
      setError("확인 시간이 지났습니다. 대상을 다시 확인해 주세요.");
      return;
    }
    setError(null);
    setSuccess(null);
    const { previewId, selectionHash } = replayPreview;
    setReplayPreview(null);
    showReceipt(previewId);
    try {
      const result = await confirmMutation.mutateAsync({ previewId, selectionHash, reason: replayReason.trim() });
      setSuccess(`재처리 ${result.replayedCount}건을 접수했습니다.`);
    } catch {
      // The response may be lost after commit. Only read the receipt from here.
      void deliveriesQuery.refetch();
    } finally {
      setReplayReason("");
    }
  }

  if (!receipt && (snapshotQuery.isLoading || eventsQuery.isLoading || deliveriesQuery.isLoading)) {
    return <p className="admin-notifications__loading">알림 운영 정보를 불러오는 중입니다.</p>;
  }

  return (
    <AdminNotificationsPage
      scope={<AdminClubFilter clubId={clubId} disabled={busy} onChange={(id) => setParams({ ...(id ? { clubId: id } : {}), ...mailFilter })} />}
      selectedEvent={selected}
      fromWaiting={fromWaiting}
      owner={owner}
      onRecoverRecord={canRecover ? async request => {
        setError(null);
        try {
          const result = await recovery.mutateAsync(request);
          if (result.eventId !== request.eventId || result.appRegistered !== request.appCount || result.emailQueued !== request.emailCount) {
            throw new Error("Unexpected delivery receipt");
          }
          setSuccess(`기존 요청으로 복구했습니다. 앱 알림 등록 ${result.appRegistered}건 · 메일 발송 대기 ${result.emailQueued}건`);
        } catch {
          setError("복구 여부를 확인할 수 없습니다. 전달 내역과 최신 원문, 대상 변경 여부를 확인하세요.");
        }
      } : undefined}
      onHandoff={validScope && validEvent && !receipt && !replayPreview && deliveriesQuery.isSuccess &&
        !unsupportedHolds && (selected || viewingHolds) ? async request => {
          setError(null);
          try {
            const saved = await handoff.mutateAsync(request);
            if (saved.deliveryId !== request.deliveryId || saved.version !== request.version + 1) throw new Error();
            if (unassignedOnly && request.action === "TAKE") {
              setParams({ clubId: request.clubId, eventId: request.eventId, ...mailFilter });
            }
          } catch {
            setError("조사 기록을 저장했는지 확인할 수 없습니다. 최신 담당과 확인 내역을 다시 확인하세요.");
          }
        } : undefined}
      onReconcile={canReconcile ? async request => {
        const result = await reconciliation.mutateAsync(request);
        if (result.deliveryId !== request.deliveryId || result.decision !== request.decision) {
          throw new Error("Unexpected reconciliation receipt");
        }
      } : undefined}
      review={review}
      onSelectEvent={(clubId, eventId) => setParams({ clubId, eventId, ...mailFilter })}
      onClearEvent={() => setParams({ ...(clubId ? { clubId } : {}), ...mailFilter })}
      mailStatus={status}
      onMailChange={value => setParams({ ...(clubId ? { clubId } : {}), ...(value ? { mail: value } : {}) })}
      scoped={Boolean(clubId)}
      scopeName={clubId ? (clubs.get(clubId) ?? "클럽 확인 필요") : "전체 클럽"}
      eventPage={{
        failed: eventsQuery.isError || !!unsupportedWait,
        retry: eventsQuery.refetch,
        next: eventsQuery.data?.nextCursor,
        current: eventCursor,
        change: setEventCursor,
      }}
      deliveryPage={{
        failed: deliveriesQuery.isError || !!unsupportedHolds,
        retry: deliveriesQuery.refetch,
        next: deliveriesQuery.data?.nextCursor,
        current: deliveryCursor,
        change: setDeliveryCursor,
      }}
      snapshot={snapshotQuery.isError ? undefined : snapshotQuery.data}
      retrySnapshot={() => void snapshotQuery.refetch()}
      receipt={
        receipt
          ? {
              result: outcome.data,
              auditHref:
                "/admin/audit?" +
                new URLSearchParams({ actionCategory: "NOTIFICATION", ...(clubId ? { clubId } : {}) }),
              failed: outcome.isError,
              fetching: busy || outcome.isFetching,
              refresh: () => void outcome.refetch(),
              close: () => {
                setSuccess(null);
                showReceipt();
              },
            }
          : undefined
      }
      events={validEvent && !unsupportedWait && !eventsQuery.isError ? eventsQuery.data?.items ?? [] : []}
      deliveries={validEvent && !unsupportedHolds && !deliveriesQuery.isError ? deliveriesQuery.data?.items ?? [] : []}
      focus={focus}
      onCancelReplay={() => {
        setReplayPreview(null);
        setReplayReason("");
      }}
      replayPreview={replayPreview}
      replayReason={replayReason}
      canReplay={canReplay}
      busy={busy}
      error={error ?? (unsupportedWait ? "전달 대기 요청을 구분할 수 없습니다. 다시 조회하세요."
        : unsupportedHolds ? "보류 메일을 구분할 수 없습니다. 다시 조회하세요."
        : eventsQuery.isError || deliveriesQuery.isError ? GENERIC_ERROR
        : !validEvent ? "발송 요청과 클럽을 확인할 수 없습니다. 목록에서 다시 선택하세요." : null)}
      success={(fromWaiting && selected) || (receipt && !outcome.data) ? success : null}
      onPreviewReplay={previewReplay}
      onConfirmReplay={confirmReplay}
      onReplayReasonChange={setReplayReason}
    />
  );
}
