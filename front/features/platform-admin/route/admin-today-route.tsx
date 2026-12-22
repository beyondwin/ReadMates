import { closingSessionId, closingRiskBlockerLabel, closingRiskStateLabel } from "../model/platform-admin-club-operations-model";
import { platformAdminAuditLedgerQuery } from "../queries/platform-admin-audit-queries";
import { AdminRecentChanges } from "../ui/admin-recent-changes";
import { AdminClubNames, AdminHostClubs } from "../ui/admin-club-names";
import { closingNotice } from "../model/closing-notification";
import { closingReturnState } from "../model/closing-return";
import { platformAdminClubsQuery, platformAdminSummaryQuery, platformAdminTodayClosingRisksQuery } from "../queries/platform-admin-queries";
import { AdminClubPriorities } from "../ui/admin-club-priorities";
import { useContext, useEffect, useMemo, useState } from "react";
import { hashKey, useInfiniteQuery, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation, useSearchParams } from "react-router";
import type {
  AdminOperationCase,
  AdminOperationCaseFilter,
  AdminOperationCasesResponse,
  AdminOperationCaseState,
  AdminOperationSeverity,
  AdminOperationSourceType,
} from "@/features/platform-admin/api/platform-admin-operations-contracts";
import {
  buildAdminOperationsView,
  closingCaseLabels,
  formatObservationTime,
  isOperationCaseId,
  todaySearch,
  operationsScopeFilter,
  unresolvedStates,
  serializeAdminOperationsSearch,
} from "@/features/platform-admin/model/platform-admin-operations-model";
import {
  adminOperationsKeys,
  platformAdminOperationCaseQuery,
  platformAdminOperationCasePagesQuery,
  useAcknowledgeAdminOperationCaseMutation,
  useResolveAdminOperationCaseMutation,
  useSnoozeAdminOperationCaseMutation,
} from "@/features/platform-admin/queries/platform-admin-operations-queries";
import {
  AdminOperationStateActions,
  type AdminOperationActionMessage,
} from "@/features/platform-admin/ui/admin-operation-state-actions";
import { AdminTodayLedger, type AdminTodayFilters } from "@/features/platform-admin/ui/admin-today-ledger";

const NEWLY_ASSIGNED_RESULT = "확인했습니다. ‘내 담당’ 목록에서 이어서 처리하세요.";

function closingIdForCase(item: Pick<AdminOperationCase, "sourceType" | "clubId" | "detailHref">) {
  if (item.sourceType !== "CLOSING_RISK" || !item.clubId) return undefined;
  return closingSessionId(item.detailHref.match(/^\/clubs\/[^/]+\/app\/host\/sessions\/([^/]+)\/closing$/)?.[1] ?? null);
}

export function AdminTodayRoute() {
  const names = useContext(AdminClubNames);
  const hosted = useContext(AdminHostClubs);
  const clubs = useQuery(platformAdminClubsQuery());
  const admin = useQuery(platformAdminSummaryQuery());
  const canInspect = admin.isSuccess && ["OWNER", "OPERATOR"].includes(admin.data.platformRole);
  const recent = useQuery({ ...platformAdminAuditLedgerQuery({ range: "7d" }), retry: false });
  const queryClient = useQueryClient();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const searchState = useMemo(() => todaySearch(searchParams), [searchParams]);
  const listQuery = useInfiniteQuery(platformAdminOperationCasePagesQuery(searchState.filter, { active: true }));
  const combined = useMemo(
    () => combineCasePages(listQuery.data?.pages ?? [], listQuery.dataUpdatedAt),
    [listQuery.data?.pages, listQuery.dataUpdatedAt],
  );
  const listResponse = combined?.response ?? null;
  const listView = useMemo(
    () => (listResponse ? buildAdminOperationsView(listResponse, searchState.caseId) : null),
    [listResponse, searchState.caseId],
  );
  const selectedCaseId = listView?.selectedCaseId ?? (searchParams.get("view") === "list" ? null : searchState.caseId);
  const detached = !!selectedCaseId && !listView?.selectedCaseId;
  const validId = isOperationCaseId(selectedCaseId);
  const [pageErrorAt, setPageErrorAt] = useState(0);
  // The list query discards its data on 401 and 403, so any data left here is still permitted.
  const keepsList = listQuery.isError && !!listQuery.data;
  // The next poll clears the fetch direction before it settles. The error time still identifies a page failure.
  const pageFailed = keepsList && (listQuery.isFetchNextPageError || listQuery.errorUpdatedAt === pageErrorAt);
  const stale = keepsList && !pageFailed;
  const detailQuery = useQuery({
    ...platformAdminOperationCaseQuery(listQuery.data && validId ? selectedCaseId : ""),
    staleTime: 0,
    // A stale list still identifies its own rows. An unlisted case waits until the list can be read again.
    enabled: validId && (listQuery.isSuccess || pageFailed || (stale && !detached)),
    retry: false,
    refetchOnMount: "always",
    refetchInterval: detached ? 30_000 : false,
    refetchIntervalInBackground: false,
  });
  const acknowledgeMutation = useAcknowledgeAdminOperationCaseMutation();
  const snoozeMutation = useSnoozeAdminOperationCaseMutation();
  const resolveMutation = useResolveAdminOperationCaseMutation();
  const [actionMessage, setActionMessage] = useState<
    (AdminOperationActionMessage & { caseId: string | null; newlyAssigned?: boolean }) | null
  >(null);
  const [refreshingConflict, setRefreshingConflict] = useState(false);
  const [mutationPermissionDenied, setMutationPermissionDenied] = useState(false);

  const rejected = !!selectedCaseId && (!validId || [400, 401, 403, 404].some(status => hasHttpStatus(detailQuery.error, status))
    || (!!detailQuery.data && detailQuery.data.item.id !== selectedCaseId));
  const unavailable = rejected || detailQuery.isError;
  const verifying = detailQuery.isFetching && !detailQuery.isFetchedAfterMount;
  const [trackedCase, setTrackedCase] = useState<TrackedCase | null>(null);
  const currentTrackedCase = trackCase(trackedCase, {
    scope: hashKey(adminOperationsKeys.pages(searchState.filter)),
    caseId: listView && validId ? selectedCaseId : null,
    listed: listView?.selectedCase ?? null,
    detail: detailQuery.data?.item ?? null,
    detailSettled: detailQuery.fetchStatus === "idle",
    detailFailed: unavailable,
    filter: searchState.filter,
  });
  // Updating during render keeps the earlier actions from being enabled for even one frame.
  if (currentTrackedCase !== trackedCase) setTrackedCase(currentTrackedCase);
  const rechecking = !unavailable && (currentTrackedCase?.phase === "left" || currentTrackedCase?.phase === "recheck");
  const { refetch: refetchDetail } = detailQuery;
  useEffect(() => {
    if (trackedCase?.phase !== "recheck") return;
    void refetchDetail({ cancelRefetch: false }).then(() => {
      setTrackedCase(current => current === trackedCase ? { ...trackedCase, phase: "checked" } : current);
    });
  }, [refetchDetail, trackedCase]);
  const baseView = useMemo(() => {
    if (!combined || !listView) return null;
    if (unavailable) return { ...listView, selectedCaseId: null, selectedCase: null };
    if (!detailQuery.data || verifying) return listView;
    const { response, observations } = combined;
    const detail = detailQuery.data.item;
    const listed = observations.get(detail.id);
    const keepsListed = !!listed && isNewerObservation(listed, { item: detail, receivedAt: detailQuery.dataUpdatedAt });
    // Include the linked case for club and session enrichment only.
    const items = detached ? [...response.items, detail] : response.items.map(item =>
      item.id === detail.id && !keepsListed ? detail : item,
    );
    return buildAdminOperationsView({ ...response, items }, detail.id);
  }, [combined, detailQuery.data, detailQuery.dataUpdatedAt, detached, listView, unavailable, verifying]);

  const sessionIds = [...new Set((baseView?.items ?? []).flatMap(item => {
    const id = closingIdForCase(item);
    return id && item.state !== "RESOLVED" ? [id] : [];
  }))];
  const batches = useQueries({
    queries: Array.from({ length: Math.ceil(sessionIds.length / 25) }, (_, index) => ({
      ...platformAdminTodayClosingRisksQuery(sessionIds.slice(index * 25, index * 25 + 25).join(",")),
      retry: false,
      // The step may have changed while the club page was open.
      refetchOnMount: "always" as const,
      refetchInterval: 30_000,
      refetchIntervalInBackground: false,
    })),
  });
  const failedLookups = batches.filter(batch => batch.isError);
  const byId = new Map(batches.flatMap(batch => batch.isError ? [] : batch.data?.items ?? []).map(risk => [risk.sessionId, risk]));
  const view = (() => {
    if (!baseView) return null;
    const labels = closingCaseLabels(baseView.items);
    const items = baseView.items.map((item) => {
      if (item.sourceType !== "CLOSING_RISK") return item;
      const identity = labels.get(item.id);
      if (!item.clubId) return { ...item, summary: { ...item.summary, title: identity + " · 회차 마감" } };
      if (item.state === "RESOLVED" && item.outOfScope) {
        return {
          ...item,
          summary: {
            title: identity + (item.clubSuspendedAtExclusion ? " · 정지 당시 제외" : " · 마감 확인 중단"),
            description: item.clubSuspendedAtExclusion
              ? "확인 대상에서 제외될 당시 클럽이 정지 상태였습니다. 마감 완료 여부는 확인되지 않았습니다."
              : "클럽이나 회차가 확인 대상에서 빠졌습니다. 실제 마감 완료 여부는 확인되지 않았습니다.",
          },
          detailHref: "/admin/clubs/" + encodeURIComponent(item.clubId) + "#club-overview",
        };
      }
      const sessionId = closingIdForCase(item);
      const entry = sessionId && item.state !== "RESOLVED" ? byId.get(sessionId) : undefined;
      const risk = entry?.clubId === item.clubId && entry.hostClosingHref === item.detailHref ? entry : undefined;
      const canOpenHost = risk && hosted.has(risk.clubSlug);
      const loading = sessionId && item.state !== "RESOLVED" && batches.some(batch => batch.isFetching);
      const target = risk
        ? risk.sessionNumber + "회 · " + risk.bookTitle
        : identity + (loading ? " · 모임 확인 중…" : " · 회차 마감");
      const notice = risk && item.state !== "RESOLVED" ? closingNotice(risk, item.clubId, canInspect) : undefined;
      const closingLabel = risk?.primaryBlocker
        ? closingRiskBlockerLabel(risk.primaryBlocker)
        : closingRiskStateLabel(risk?.overallState ?? "");
      return {
        ...item,
        closingLabel: notice?.label ?? closingLabel,
        closingNotice: notice,
        summary: {
          title: target,
          description: item.state === "RESOLVED"
            ? "처리 이력에서 해결 시점과 사유를 확인하세요."
            : notice?.advice ?? closingLabel + (canOpenHost ? " · 호스트 마감 화면에서 확인하세요." : " · 클럽 운영 현황에서 회차를 확인하세요."),
        },
        detailHref: canOpenHost
          ? item.detailHref
          : "/admin/clubs/" + encodeURIComponent(item.clubId) +
            (sessionId ? "?closingSession=" + encodeURIComponent(sessionId) : "") + "#club-closing",
        returnState: sessionId && !canOpenHost
          ? closingReturnState(item.clubId, sessionId, { caseId: item.id, filter: searchState.filter })
          : undefined,
      };
    });
    return {
      ...baseView,
      items: detached ? items.filter(item => item.id !== selectedCaseId) : items,
      selectedCase: items.find(item => item.id === baseView.selectedCaseId) ?? null,
    };
  })();

  const detailBehindList = Boolean(
    detailQuery.data &&
      view?.selectedCase &&
      detailQuery.data.item.id === view.selectedCase.id &&
      detailQuery.data.item.version < view.selectedCase.version,
  );

  useEffect(() => {
    if (!detailBehindList || !selectedCaseId) return;
    void queryClient.refetchQueries({
      queryKey: adminOperationsKeys.detail(selectedCaseId),
      exact: true,
    });
  }, [detailBehindList, detailQuery.data?.item.version, queryClient, selectedCaseId, view?.selectedCase?.version]);

  function closeDetail() {
    setActionMessage(null);
    const filter = { ...searchState.filter };
    // Without a case or cursor the route defaults to unresolved work.
    if (!filter.states?.length && !filter.cursor) filter.states = [...unresolvedStates, "RESOLVED"];
    setSearchParams(serializeAdminOperationsSearch({ caseId: null, filter }), { replace: true });
  }

  if (listQuery.isPending) {
    return (
      <p className="admin-today-ledger__loading" role="status">
        처리할 일을 불러오는 중입니다.
      </p>
    );
  }

  // An older server rejects the unassigned filter. Repeating the same request cannot succeed.
  const filterRejected = hasHttpStatus(listQuery.error, 400);

  function resetFilters() {
    setActionMessage(null);
    setSearchParams({});
  }

  if ((listQuery.isError && !keepsList) || !view) {
    const permissionDenied = hasHttpStatus(listQuery.error, 403);
    return (
      <section className="admin-today-ledger" aria-labelledby="admin-today-title">
        <h1 id="admin-today-title" className="h1 editorial">
          오늘의 운영
        </h1>
        <p className="admin-today-ledger__error" role="alert">
          {permissionDenied
            ? "현재 역할로 처리할 일을 확인할 수 없습니다. 권한을 확인해 주세요."
            : filterRejected ? "이 조건으로는 처리할 일을 조회할 수 없습니다."
            : "처리할 일을 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요."}
        </p>
        <button className="btn" onClick={() => filterRejected ? resetFilters() : void listQuery.refetch()}>
          {filterRejected ? "조건 초기화" : "다시 시도"}
        </button>
      </section>
    );
  }

  const currentCase = view.selectedCase;
  const pending =
    detailQuery.isPending || detailBehindList || verifying || rechecking || refreshingConflict ||
    acknowledgeMutation.isPending ||
    snoozeMutation.isPending ||
    resolveMutation.isPending;
  const succeeded = actionMessage?.kind === "success" && (!selectedCaseId || actionMessage.caseId === selectedCaseId)
    ? actionMessage : null;
  // A later read can show another state or holder, and then the case is no longer in that list.
  const newlyAssigned = !!succeeded?.newlyAssigned && currentCase?.id === succeeded.caseId &&
    currentCase.assignedToMe && currentCase.state === "ACKNOWLEDGED";
  const outsideList = detached && !!currentCase && !unavailable && !detailBehindList && !rechecking;

  async function runMutation(
    result: string,
    operation: () => Promise<{ assignedToMe: boolean }>,
    wasUnassigned = false,
  ) {
    setActionMessage(null);
    try {
      const updated = await operation();
      setActionMessage({
        caseId: selectedCaseId, kind: "success", text: result, newlyAssigned: wasUnassigned && updated.assignedToMe,
      });
    } catch (error) {
      if (hasHttpStatus(error, 403)) {
        setMutationPermissionDenied(true);
        return;
      }
      if (selectedCaseId && hasAdminOperationErrorCode(error, "CASE_VERSION_CONFLICT")) {
        setRefreshingConflict(true);
        try {
          await Promise.all([
            listQuery.refetch(),
            queryClient.invalidateQueries({ queryKey: adminOperationsKeys.detail(selectedCaseId), exact: true }),
          ]);
          setActionMessage({ caseId: selectedCaseId, kind: "conflict", text: "다른 운영자가 먼저 처리했습니다." });
        } finally {
          setRefreshingConflict(false);
        }
        return;
      }
      if (hasAdminOperationErrorCode(error, "CASE_SOURCE_UNAVAILABLE", 503)) {
        setActionMessage({
          caseId: selectedCaseId,
          kind: "error",
          text: "현재 상태를 확인할 수 없어 해결 처리하지 않았습니다. 잠시 후 다시 확인해 주세요.",
        });
        return;
      }
      if (hasAdminOperationErrorCode(error, "CASE_STILL_ACTIVE")) {
        setActionMessage({
          caseId: selectedCaseId,
          kind: "error",
          text: "신호가 아직 활성 상태입니다. 운영 상세에서 원인을 해소한 뒤 다시 확인해 주세요.",
        });
        return;
      }
      setActionMessage({
        caseId: selectedCaseId,
        kind: "error",
        text: "상태를 변경하지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
      });
    }
  }

  function changeFilter(key: keyof AdminTodayFilters, value: string) {
    const filter: AdminOperationCaseFilter = { ...searchState.filter };
    delete filter.cursor;
    if (key === "state") {
      filter.states = value === "inbox" ? unresolvedStates
        : value === "all" ? [...unresolvedStates, "RESOLVED"] : [value.toUpperCase() as AdminOperationCaseState];
    }
    if (key === "severity")
      filter.severities = value ? [value.toUpperCase() as AdminOperationSeverity] : undefined;
    if (key === "source") filter.sources = value ? [value.toUpperCase() as AdminOperationSourceType] : undefined;
    if (key === "assignee") filter.assignee = value === "me" ? "ME" : value === "unassigned" ? "UNASSIGNED" : undefined;
    const params = serializeAdminOperationsSearch({ caseId: searchState.caseId, filter });
    if (searchParams.get("view") === "list") params.set("view", "list");
    setSearchParams(params);
  }

  const permissionDenied = mutationPermissionDenied || hasHttpStatus(detailQuery.error, 403);
  const lifecycleControls =
    permissionDenied || !currentCase || currentCase.allowedActions.length === 0 ? null : stale ? (
      <p className="admin-operations-inspector__permission">목록을 다시 확인한 뒤 상태를 변경할 수 있습니다.</p>
    ) : (
      <AdminOperationStateActions
        key={currentCase.id + "-" + currentCase.version}
        target={[
          currentCase.clubId ? names.get(currentCase.clubId) ?? "클럽명 확인 필요" : "플랫폼",
          currentCase.summary.title,
          currentCase.impactLabel,
        ].join(" · ")}
        allowedActions={currentCase.allowedActions}
        unassigned={currentCase.assignment === "UNASSIGNED"}
        pending={pending}
        message={actionMessage?.caseId === currentCase.id && actionMessage.kind !== "success" ? actionMessage : null}
        onAcknowledge={() =>
          void runMutation("확인했습니다. 원인을 처리한 뒤 해결 여부를 확인하세요.", () =>
            acknowledgeMutation.mutateAsync({
              caseId: currentCase.id,
              expectedVersion: currentCase.version,
            }),
            currentCase.assignment === "UNASSIGNED",
          )
        }
        onSnooze={(snoozedUntil) =>
          void runMutation("보류했습니다. 보류 기간이 끝나면 다시 확인합니다.", () =>
            snoozeMutation.mutateAsync({
              caseId: currentCase.id,
              expectedVersion: currentCase.version,
              snoozedUntil,
            }),
          )
        }
        onResolve={() =>
          void runMutation("원인이 사라져 해결 처리했습니다.", () =>
            resolveMutation.mutateAsync({
              caseId: currentCase.id,
              expectedVersion: currentCase.version,
            }),
          )
        }
      />
    );

  return (
    <AdminTodayLedger
      closingNotice={<>
        {stale && (
          <div className="nr-closing-notice" role="alert">
            <span>목록을 갱신하지 못했습니다. 아래 내용은 {formatObservationTime(view.generatedAt)} 기준입니다.</span>
            {filterRejected
              ? <button type="button" onClick={resetFilters}>조건 초기화</button>
              : <button type="button" disabled={listQuery.isFetching} onClick={() => void listQuery.refetch()}>목록 다시 확인</button>}
          </div>
        )}
        {selectedCaseId && (detached || unavailable || detailBehindList) && (
          <div className="nr-closing-notice" role={unavailable ? "alert" : "status"}>
            <span>{rejected ? "요청한 업무를 열 수 없습니다. 주소와 권한을 확인하세요."
              : detailQuery.isError ? "업무를 불러오지 못했습니다. 잠시 뒤 다시 확인하세요."
              : detailBehindList ? "목록보다 이전 상태입니다. 최신 상세를 확인한 뒤 처리할 수 있습니다."
              : outsideList ? newlyAssigned ? NEWLY_ASSIGNED_RESULT : "현재 목록에 없는 업무입니다. 조회 건수에서 제외됩니다."
              : stale ? "목록을 다시 확인한 뒤 요청한 업무를 열 수 있습니다."
              : "요청한 업무를 확인하고 있습니다."}</span>
            {!rejected && (detailQuery.isError || detailBehindList) && (
              <button type="button" disabled={detailQuery.isFetching} onClick={() => void detailQuery.refetch()}>상세 다시 확인</button>
            )}
            <button type="button" className={currentCase && detached ? "nr-dismiss-case" : undefined} onClick={closeDetail}>상세 닫기</button>
          </div>
        )}
        {actionMessage?.kind === "conflict" && actionMessage.caseId === currentCase?.id && (stale || !lifecycleControls) && (
          <p className="nr-case-result" role="alert">{actionMessage.text}</p>
        )}
        {succeeded && !(outsideList && newlyAssigned) && (
          <p className="nr-case-result" role="status">{newlyAssigned ? NEWLY_ASSIGNED_RESULT : succeeded.text}</p>
        )}
        {failedLookups.length > 0 ? (
        <div className="nr-closing-notice" role="status">
          <span>마감할 모임 정보를 불러오지 못했어요.</span>
          <button type="button" disabled={failedLookups.some(batch => batch.isFetching)} onClick={() => failedLookups.forEach(batch => void batch.refetch())}>
            마감 정보 다시 확인
          </button>
        </div>
      ) : null}</>}
      priorities={
        <>
          {clubs.isError ? (
            <p role="status">
              클럽별 일정을 불러오지 못했어요. <button onClick={() => void clubs.refetch()}>다시 불러오기</button>
            </p>
          ) : null}
          <AdminClubPriorities clubs={clubs.isError ? [] : clubs.data?.items ?? []} loaded={clubs.isSuccess}>
            <AdminRecentChanges page={recent.data} failed={recent.isError} />
          </AdminClubPriorities>
        </>
      }
      view={view}
      focusDetail={location.state?.fromClosing === true}
      filters={filtersFrom(searchState.filter)}
      history={
        !verifying && !detailBehindList && detailQuery.data?.item.id === view.selectedCaseId ? detailQuery.data.history : []
      }
      lifecycleControls={lifecycleControls}
      detailLoading={detailQuery.isPending || detailBehindList || rechecking}
      detailUnavailable={detailQuery.isError && !permissionDenied}
      permissionDenied={permissionDenied}
      refreshing={listQuery.isFetching && !listQuery.isPending}
      onFilterChange={changeFilter}
      onScopeChange={(scope) => {
        setActionMessage(null);
        setSearchParams(scope === "inbox" ? {} : serializeAdminOperationsSearch({
          caseId: null, filter: operationsScopeFilter(scope),
        }));
      }}
      onClearFilters={resetFilters}
      hasCursor={Boolean(searchState.filter.cursor)}
      mobileSelection={{
        caseId: searchParams.get("view") === "list" ? null : searchState.caseId,
        onBack: detached ? closeDetail : () => {
          const params = serializeAdminOperationsSearch(searchState);
          params.set("view", "list");
          setSearchParams(params, { replace: true });
        },
      }}
      onSelectCase={(caseId) => {
        setActionMessage(null);
        setSearchParams(serializeAdminOperationsSearch({ caseId, filter: searchState.filter }));
      }}
      hasNextPage={listQuery.hasNextPage}
      loadingMore={listQuery.isFetchingNextPage}
      loadMoreFailed={pageFailed}
      stale={stale}
      // A next page would clear the refresh error while the first page is still old.
      onLoadMore={stale ? undefined : () => {
        void listQuery.fetchNextPage().then(result => setPageErrorAt(result.isFetchNextPageError ? result.errorUpdatedAt : 0));
      }}
      onRetrySource={() => {
        void listQuery.refetch();
      }}
    />
  );
}

type TrackedCase = {
  scope: string;
  caseId: string;
  version: number;
  // "left" waits for a read already in progress. "recheck" starts one read, and "checked" never starts another.
  phase: "listed" | "left" | "recheck" | "checked";
};

/** Follows the selected case within one list filter. Returns the same object when nothing changed. */
function trackCase(tracked: TrackedCase | null, now: {
  scope: string;
  caseId: string | null;
  listed: Pick<AdminOperationCase, "version"> | null;
  detail: Pick<AdminOperationCase, "version" | "state" | "assignedToMe" | "assignment"> | null;
  detailSettled: boolean;
  detailFailed: boolean;
  filter: Pick<AdminOperationCaseFilter, "states" | "assignee">;
}): TrackedCase | null {
  if (!now.caseId) return null;
  const same = tracked?.scope === now.scope && tracked.caseId === now.caseId ? tracked : null;
  if (now.listed) {
    return same?.phase === "listed" && same.version === now.listed.version
      ? same
      : { scope: now.scope, caseId: now.caseId, version: now.listed.version, phase: "listed" };
  }
  // A case that this list never contained is an ordinary linked case.
  if (!same) return null;
  let phase = same.phase === "listed" ? "left" as const : same.phase;
  if (phase === "left" && now.detailSettled) {
    // A newer state or assignment outside the filter already explains the drop, for example after the operator's own change.
    const { states, assignee } = now.filter;
    const explained = !!now.detail && now.detail.version > same.version && (
      (!!states?.length && !states.includes(now.detail.state)) ||
      (assignee === "UNASSIGNED" && (now.detail.assignedToMe || now.detail.assignment === "OTHER"))
    );
    phase = now.detailFailed || explained ? "checked" : "recheck";
  }
  return phase === same.phase ? same : { ...same, phase };
}

type CaseObservation = { item: AdminOperationCase; receivedAt: number };

/** The server can change a case without a new version, for example its severity or the allowed actions. */
function isNewerObservation(next: CaseObservation, current: CaseObservation): boolean {
  if (next.item.version !== current.item.version) return next.item.version > current.item.version;
  // The server never moves these times back, so they also order responses that arrive out of turn.
  const difference =
    Date.parse(next.item.lastObservedAt) - Date.parse(current.item.lastObservedAt) ||
    Date.parse(next.item.source.generatedAt) - Date.parse(current.item.source.generatedAt) ||
    next.receivedAt - current.receivedAt;
  return difference > 0;
}

const pageReceivedAt = new WeakMap<AdminOperationCasesResponse, number>();

/** Loading the next page also moves the query time, but the earlier pages keep their identity and first time. */
function receivedAtOf(page: AdminOperationCasesResponse, dataUpdatedAt: number): number {
  const known = pageReceivedAt.get(page);
  if (known !== undefined) return known;
  pageReceivedAt.set(page, dataUpdatedAt);
  return dataUpdatedAt;
}

function combineCasePages(pages: readonly AdminOperationCasesResponse[], dataUpdatedAt: number) {
  const firstPage = pages[0];
  if (!firstPage) return null;
  const observations = new Map<string, CaseObservation>();
  for (const page of pages) {
    const receivedAt = receivedAtOf(page, dataUpdatedAt);
    for (const item of page.items) {
      const next = { item, receivedAt };
      const current = observations.get(item.id);
      if (!current || isNewerObservation(next, current)) observations.set(item.id, next);
    }
  }
  const response: AdminOperationCasesResponse = {
    ...firstPage,
    items: [...observations.values()].map(({ item }) => item),
    nextCursor: pages.at(-1)?.nextCursor ?? null,
  };
  return { response, observations };
}

function filtersFrom(filter: AdminOperationCaseFilter): AdminTodayFilters {
  return {
    state: !filter.states?.length || filter.states.length === 4 ? "all"
      : filter.states.length === unresolvedStates.length && unresolvedStates.every(state => filter.states?.includes(state))
        ? "inbox" : filter.states.join(",").toLowerCase(),
    severity: filter.severities?.join(",").toLowerCase() ?? "",
    source: filter.sources?.join(",").toLowerCase() ?? "",
    assignee: filter.assignee?.toLowerCase() ?? "",
  };
}

function hasAdminOperationErrorCode(error: unknown, code: string, status = 409): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    error.status === status &&
    "code" in error &&
    error.code === code
  );
}

function hasHttpStatus(error: unknown, status: number): boolean {
  return typeof error === "object" && error !== null && "status" in error && error.status === status;
}
