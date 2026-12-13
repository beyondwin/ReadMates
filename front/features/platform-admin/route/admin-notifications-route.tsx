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
      key={JSON.stringify([params.get("clubId"), role])}
      allowed={role === "OWNER" || role === "OPERATOR"}
    />
  );
}

function NotificationWorkspace({ allowed }: { allowed: boolean }) {
  const [searchParams, setParams] = useSearchParams();
  const clubs = useContext(AdminClubNames);
  const [eventCursor, setEventCursor] = useState<string>();
  const [deliveryCursor, setDeliveryCursor] = useState<string>();
  const focus = searchParams.get("focus");
  const clubId = searchParams.get("clubId") ?? undefined;
  const [replayPreview, setReplayPreview] = useState<AdminNotificationReplayPreview | null>(null);
  const [replayReason, setReplayReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const snapshotQuery = useQuery(platformAdminNotificationSnapshotQuery());
  const eventsQuery = useQuery(platformAdminNotificationEventsQuery({ clubId, cursor: eventCursor }));
  const deliveriesQuery = useQuery(platformAdminNotificationDeliveriesQuery({ clubId, cursor: deliveryCursor }));
  const previewMutation = usePreviewAdminNotificationReplayMutation();
  const confirmMutation = useConfirmAdminNotificationReplayMutation();

  const validScope = allowed && (!clubId || clubs.has(clubId));
  const receipt = validScope ? (searchParams.get("replay") ?? "") : "";
  const outcome = useQuery(platformAdminReplayOutcomeQuery(confirmMutation.isPending ? "" : receipt, clubId));
  const canReplay = validScope && !receipt && eventsQuery.isSuccess && deliveriesQuery.isSuccess;
  const busy = previewMutation.isPending || confirmMutation.isPending;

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
      const preview = await previewMutation.mutateAsync({ clubId });
      setReplayPreview(preview);
    } catch {
      setError("대상을 확인하지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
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
      scope={<AdminClubFilter clubId={clubId} disabled={busy} onChange={(id) => setParams(id ? { clubId: id } : {})} />}
      scoped={Boolean(clubId)}
      scopeName={clubId ? (clubs.get(clubId) ?? "클럽 확인 필요") : "전체 클럽"}
      eventPage={{
        failed: eventsQuery.isError,
        retry: eventsQuery.refetch,
        next: eventsQuery.data?.nextCursor,
        current: eventCursor,
        change: setEventCursor,
      }}
      deliveryPage={{
        failed: deliveriesQuery.isError,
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
      events={eventsQuery.data?.items ?? []}
      deliveries={deliveriesQuery.data?.items ?? []}
      focus={focus}
      onCancelReplay={() => {
        setReplayPreview(null);
        setReplayReason("");
      }}
      replayPreview={replayPreview}
      replayReason={replayReason}
      canReplay={canReplay}
      busy={busy}
      error={error ?? (eventsQuery.isError || deliveriesQuery.isError ? GENERIC_ERROR : null)}
      success={receipt && !outcome.data ? success : null}
      onPreviewReplay={previewReplay}
      onConfirmReplay={confirmReplay}
      onReplayReasonChange={setReplayReason}
    />
  );
}
