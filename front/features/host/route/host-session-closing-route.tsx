import { useMemo, useState } from "react";
import { Link, useLoaderData, useLocation, useParams } from "react-router";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { getSessionClosingBoardView, isUnconfirmedNotice, notificationLabel } from "@/features/host/model/session-closing-model";
import { appendCursor, combineCursorPages, pageRequests } from "@/shared/query/cursor-pagination";
import { ManualNotificationDispatchLedger } from "@/features/host/ui/notifications/manual-notification-dispatch-ledger";
import { eventLabels } from "@/features/host/ui/notifications/notification-formatters";
import { hostSessionManualDispatchesQuery, hostSessionClosingStatusQuery, invalidateHostSessionManualDispatches } from "@/features/host/queries/host-session-queries";
import {
  SessionClosingBoard,
  type SessionClosingLinkProps,
} from "@/features/host/ui/session-closing-board";
import { scopedAppLinkTarget } from "@/shared/routing/scoped-app-link-target";
import type { HostSessionClosingRouteData } from "./host-session-closing-data";

function ScopedSessionClosingLink({ to, children, ...props }: SessionClosingLinkProps) {
  const location = useLocation();

  return (
    <Link {...props} to={scopedAppLinkTarget(location.pathname, to)}>
      {children}
    </Link>
  );
}

export function HostSessionClosingRoute() {
  const location = useLocation();
  const client = useQueryClient();
  const loaderData = useLoaderData() as HostSessionClosingRouteData;
  const { clubSlug, sessionId: routeSessionId } = useParams<{ clubSlug: string; sessionId: string }>();
  const sessionId = routeSessionId ?? loaderData.sessionId;
  const context = useMemo(() => ({ clubSlug }), [clubSlug]);
  const query = useQuery(hostSessionClosingStatusQuery(sessionId, context));

  if (!query.data) {
    return null;
  }

  const view = getSessionClosingBoardView(query.data);
  if (new URLSearchParams(location.search).get("view") === "notifications") {
    const event = query.data.evidence.latestNotificationEvent;
    const stopped = event?.status === "DEAD";
    return (
      <main className="container rm-host-closing-board__body">
        <Link className="nr-closing-return" to={location.pathname}>← 마감과 공개</Link>
        <header>
          <p className="eyebrow">{view.title}</p>
          <h1 className="h1 editorial">멤버 알림 내역</h1>
        </header>
        <section className="surface rm-host-closing-board__section" aria-label="최근 기록 알림">
          <h2 className="h3 editorial">{event ? eventLabels[event.eventType] : "아직 기록 알림을 요청하지 않았어요."}</h2>
          {event && <p className="body" role="status">{notificationLabel(event)}</p>}
          {isUnconfirmedNotice(event) && <p>전달이 끝났는지 확인되지 않았어요. 결과를 새로고침해도 그대로면 다시 보내지 말고 운영자에게 확인을 요청해 주세요.</p>}
          {event?.status === "FAILED" &&<p>자동 재시도를 기다리고 있어요. 새 공지를 보내기 전에 결과를 새로고침해 주세요.</p>}
          {Boolean(event?.unknownEmails) && <p>수락 여부가 확인되지 않은 메일은 중복 발송을 막기 위해 보류했어요. 운영자에게 발송 기록 확인을 요청해 주세요.</p>}
          {stopped && !event?.unknownEmails && <p>운영자에게 실패한 건의 재처리를 요청해 주세요. 전체 발송을 반복하면 알림이 중복될 수 있어요.</p>}
          {Boolean(event?.previousFailedEmails) && (
            <p>이전 공지의 재시도 상태도 확인해 주세요. 수락 여부가 불분명하면 다시 보내기 전에 운영자에게 확인해 주세요.</p>
          )}
          {event?.deliveryIssue === "SOURCE_UNAVAILABLE" && (
            <p>발송을 요청한 뒤 원문이나 열람 범위가 달라졌어요. 이전 메일은 보내지 않았어요.{" "}
              <ScopedSessionClosingLink className="btn btn-quiet" to={event.eventType === "FEEDBACK_DOCUMENT_PUBLISHED"
                ? (view.feedbackReviewHref ?? `/app/host/sessions/${sessionId}/edit`) : `/app/host/sessions/${sessionId}/edit`}>
                {event.eventType === "FEEDBACK_DOCUMENT_PUBLISHED" ? "피드백 문서 확인" : "모임 기록 확인"}
              </ScopedSessionClosingLink>
            </p>
          )}
          {event?.deliveryIssue === "NO_DELIVERY" && (
            <p>받은 멤버가 없어요. 공지가 여전히 필요하면 이 회차의 대상과 발송 채널을 확인해 주세요.{" "}
              <ScopedSessionClosingLink className="btn btn-quiet"
                to={`/app/host/notifications?sessionId=${sessionId}&eventType=${event.eventType}`}>
                발송 대상 확인
              </ScopedSessionClosingLink>
            </p>
          )}
          {event && <p className="small muted">메일 수락 수는 메일 서비스가 받은 건수예요. 멤버의 열람 여부는 알 수 없어요.</p>}
          {query.isError && <p role="alert">최근 결과를 가져오지 못했어요. 이전 결과를 표시합니다.</p>}
          {event ? (
            <button type="button" className="btn btn-quiet" onClick={() => {
              void query.refetch();
              void invalidateHostSessionManualDispatches(client, context);
            }} disabled={query.isFetching}>
              결과 새로고침
            </button>
          ) : view.noticeAction ? (
            <>
              <p>{view.noticeAction.reason}</p>
              <ScopedSessionClosingLink className="btn btn-primary" to={view.noticeAction.href}>
                {view.noticeAction.label}
              </ScopedSessionClosingLink>
            </>
          ) : view.sessionState === "CLOSED" || view.sessionState === "PUBLISHED" ? (
            <ScopedSessionClosingLink className="btn btn-primary" to={`/app/host/sessions/${sessionId}/edit`}>
              이번 회차에서 알림 준비
            </ScopedSessionClosingLink>
          ) : null}
        </section>
        <SessionDispatchHistory key={sessionId} sessionId={sessionId} clubSlug={clubSlug}
          canReview={event?.status === "PUBLISHED" && !event.previousFailedEmails && !query.isError} />
      </main>
    );
  }
  return <SessionClosingBoard view={view} LinkComponent={ScopedSessionClosingLink} />;
}

function SessionDispatchHistory({ sessionId, clubSlug, canReview }: { sessionId: string; clubSlug?: string; canReview: boolean }) {
  const [cursors, setCursors] = useState<string[]>([]);
  const queries = useQueries({
    queries: pageRequests(20, cursors).map((page) => ({
      ...hostSessionManualDispatchesQuery({ sessionId, page }, { clubSlug }),
      staleTime: 0,
      refetchOnMount: "always" as const,
    })),
  });
  const dispatches = combineCursorPages(queries.map((query) => query.data));
  const error = queries.find((query) => query.isError);
  if (error) {
    return <p role="alert">발송 요청을 불러오지 못했어요. <button className="btn btn-quiet" type="button" onClick={() => void error.refetch()}>다시 시도</button></p>;
  }
  if (queries[0]?.isPending) return <p role="status">발송 요청을 불러오는 중입니다.</p>;
  const latest = dispatches.items.find(row =>
    row.eventType === "FEEDBACK_DOCUMENT_PUBLISHED" || row.eventType === "SESSION_RECORD_UPDATED");
  const changed = latest?.sameRecordContent === false ? latest.changedSections ?? [] : [];
  const hasUpdate = changed.some(key => ["SUMMARY", "HIGHLIGHTS", "REVIEWS", "FEEDBACK"].includes(key));
  const eventType = changed.every(key => ["FEEDBACK", "VISIBILITY"].includes(key))
    ? "FEEDBACK_DOCUMENT_PUBLISHED" : "SESSION_RECORD_UPDATED";
  return (
    <>
    {canReview && hasUpdate && (
      <section className="surface rm-host-closing-board__section" aria-label="수정한 기록 공지">
        <h2 className="h3 editorial">마지막 공지 이후 기록이 바뀌었어요</h2>
        <p>이전 알림은 그대로 남아 있어요. 다시 알릴 필요가 있다면 대상과 채널을 확인하세요.</p>
        <ScopedSessionClosingLink className="btn btn-quiet" to={`/app/host/notifications?sessionId=${sessionId}&eventType=${eventType}`}>
          새 공지 검토
        </ScopedSessionClosingLink>
      </section>
    )}
    <ManualNotificationDispatchLedger
      sessionHistory
      dispatches={dispatches.items}
      hasMore={Boolean(dispatches.nextCursor)}
      loading={queries.some((query) => query.isFetching)}
      onLoadMore={async () => setCursors((current) => appendCursor(current, dispatches.nextCursor))}
    />
    </>
  );
}
