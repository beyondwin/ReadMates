import { closingRiskBlockerLabel, closingRiskStateLabel } from "../model/platform-admin-club-operations-model";
import { platformAdminAuditLedgerQuery } from "../queries/platform-admin-audit-queries";
import { AdminRecentChanges } from "../ui/admin-recent-changes";
import { AdminHostClubs } from "../ui/admin-club-names";
import { platformAdminClubsQuery, platformAdminTodayClosingRisksQuery } from "../queries/platform-admin-queries";
import { AdminClubPriorities } from "../ui/admin-club-priorities";
import { useContext, useEffect, useMemo, useState } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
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
  parseAdminOperationsSearch,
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

export function AdminTodayRoute() {
  const hosted = useContext(AdminHostClubs);
  const clubs = useQuery(platformAdminClubsQuery());
  const recent = useQuery({ ...platformAdminAuditLedgerQuery({ range: "7d" }), retry: false });
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const searchState = useMemo(() => parseAdminOperationsSearch(searchParams), [searchParams]);
  const listQuery = useInfiniteQuery(platformAdminOperationCasePagesQuery(searchState.filter, { active: true }));
  const needsClosingInfo = listQuery.data?.pages.some((page) =>
    page.items.some((item) => item.sourceType === "CLOSING_RISK"),
  ) ?? false;
  const risks = useQuery({
    ...platformAdminTodayClosingRisksQuery(),
    enabled: needsClosingInfo,
    retry: false,
  });
  const listResponse = useMemo(() => combineCasePages(listQuery.data?.pages ?? []), [listQuery.data?.pages]);
  const listView = useMemo(
    () => (listResponse ? buildAdminOperationsView(listResponse, searchState.caseId) : null),
    [listResponse, searchState.caseId],
  );
  const selectedCaseId = listView?.selectedCaseId ?? null;
  const detailQuery = useQuery({
    ...platformAdminOperationCaseQuery(selectedCaseId ?? ""),
    enabled: selectedCaseId !== null,
  });
  const acknowledgeMutation = useAcknowledgeAdminOperationCaseMutation();
  const snoozeMutation = useSnoozeAdminOperationCaseMutation();
  const resolveMutation = useResolveAdminOperationCaseMutation();
  const [actionMessage, setActionMessage] = useState<
    (AdminOperationActionMessage & { caseId: string | null }) | null
  >(null);
  const [mutationPermissionDenied, setMutationPermissionDenied] = useState(false);

  const baseView = useMemo(() => {
    if (!listResponse || !listView) return null;
    if (!detailQuery.data || detailQuery.data.item.id !== listView.selectedCaseId) return listView;
    const listedCase = listResponse.items.find((item) => item.id === detailQuery.data.item.id);
    const selectedItem =
      listedCase && listedCase.version > detailQuery.data.item.version ? listedCase : detailQuery.data.item;
    return buildAdminOperationsView(
      {
        ...listResponse,
        items: listResponse.items.map((item) => (item.id === selectedItem.id ? selectedItem : item)),
      },
      selectedItem.id,
    );
  }, [detailQuery.data, listResponse, listView]);

  const view = useMemo(() => {
    if (!baseView) return null;
    const items = baseView.items.map((item) => {
      if (item.sourceType !== "CLOSING_RISK" || !item.clubId) return item;
      const risk = risks.data?.items.find(
        (entry) => entry.clubId === item.clubId && entry.hostClosingHref === item.detailHref,
      );
      const canOpenHost = risk && hosted.has(risk.clubSlug);
      const target = risk
        ? risk.sessionNumber + "회 · " + risk.bookTitle
        : risks.isFetching ? "모임 확인 중…" : "회차 마감";
      const closingLabel = risk?.primaryBlocker
        ? closingRiskBlockerLabel(risk.primaryBlocker)
        : closingRiskStateLabel(risk?.overallState ?? "");
      return {
        ...item,
        closingLabel,
        summary: {
          title: target,
          description: item.state === "RESOLVED"
            ? "처리 이력에서 해결 시점과 사유를 확인하세요."
            : closingLabel + (canOpenHost ? " · 호스트 마감 화면에서 확인하세요." : " · 클럽 운영 현황에서 회차를 확인하세요."),
        },
        detailHref: canOpenHost
          ? item.detailHref
          : "/admin/clubs/" + encodeURIComponent(item.clubId) + "#club-closing",
      };
    });
    return { ...baseView, items, selectedCase: items.find((item) => item.id === baseView.selectedCaseId) ?? null };
  }, [baseView, hosted, risks.data, risks.isFetching]);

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

  useEffect(() => {
    if (
      !searchState.caseId ||
      searchParams.has("onboarding") ||
      !view ||
      view.selectedCaseId === searchState.caseId
    )
      return;
    setSearchParams(serializeAdminOperationsSearch({ caseId: view.selectedCaseId, filter: searchState.filter }), {
      replace: true,
    });
  }, [searchParams, searchState.caseId, searchState.filter, setSearchParams, view]);

  if (listQuery.isPending) {
    return (
      <p className="admin-today-ledger__loading" role="status">
        처리할 일을 불러오는 중입니다.
      </p>
    );
  }

  if (listQuery.isError || !view) {
    const permissionDenied = hasHttpStatus(listQuery.error, 403);
    return (
      <section className="admin-today-ledger" aria-labelledby="admin-today-title">
        <h1 id="admin-today-title" className="h1 editorial">
          오늘의 운영
        </h1>
        <p className="admin-today-ledger__error" role="alert">
          {permissionDenied
            ? "현재 역할로 처리할 일을 확인할 수 없습니다. 권한을 확인해 주세요."
            : "처리할 일을 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요."}
        </p>
        <button className="btn" onClick={() => void listQuery.refetch()}>
          다시 시도
        </button>
      </section>
    );
  }

  const currentCase = view.selectedCase;
  const pending =
    detailQuery.isPending ||
    acknowledgeMutation.isPending ||
    snoozeMutation.isPending ||
    resolveMutation.isPending;

  async function runMutation(operation: () => Promise<unknown>) {
    setActionMessage(null);
    try {
      await operation();
      setActionMessage({ caseId: selectedCaseId, kind: "success", text: "처리 상태를 변경했습니다." });
    } catch (error) {
      if (hasHttpStatus(error, 403)) {
        setMutationPermissionDenied(true);
        return;
      }
      if (hasAdminOperationErrorCode(error, "CASE_VERSION_CONFLICT")) {
        setActionMessage({ caseId: selectedCaseId, kind: "conflict", text: "최신 상태 확인이 필요합니다." });
        if (selectedCaseId) {
          await queryClient.refetchQueries({
            queryKey: adminOperationsKeys.detail(selectedCaseId),
            exact: true,
          });
        }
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
    if (key === "state") filter.states = value ? [value.toUpperCase() as AdminOperationCaseState] : undefined;
    if (key === "severity")
      filter.severities = value ? [value.toUpperCase() as AdminOperationSeverity] : undefined;
    if (key === "source") filter.sources = value ? [value.toUpperCase() as AdminOperationSourceType] : undefined;
    if (key === "assignee") filter.assignee = value === "me" ? "ME" : undefined;
    setSearchParams(serializeAdminOperationsSearch({ caseId: selectedCaseId, filter }));
  }

  const permissionDenied = mutationPermissionDenied || hasHttpStatus(detailQuery.error, 403);
  const lifecycleControls =
    !permissionDenied && currentCase && currentCase.allowedActions.length > 0 ? (
      <AdminOperationStateActions
        key={currentCase.id + "-" + currentCase.version}
        allowedActions={currentCase.allowedActions}
        pending={pending}
        message={actionMessage?.caseId === currentCase.id ? actionMessage : null}
        onAcknowledge={() =>
          void runMutation(() =>
            acknowledgeMutation.mutateAsync({
              caseId: currentCase.id,
              expectedVersion: currentCase.version,
            }),
          )
        }
        onSnooze={(snoozedUntil) =>
          void runMutation(() =>
            snoozeMutation.mutateAsync({
              caseId: currentCase.id,
              expectedVersion: currentCase.version,
              snoozedUntil,
            }),
          )
        }
        onResolve={() =>
          void runMutation(() =>
            resolveMutation.mutateAsync({
              caseId: currentCase.id,
              expectedVersion: currentCase.version,
            }),
          )
        }
      />
    ) : null;

  return (
    <AdminTodayLedger
      closingNotice={needsClosingInfo && risks.isError ? (
        <div className="nr-closing-notice" role="status">
          <span>마감할 모임 정보를 불러오지 못했어요.</span>
          <button type="button" disabled={risks.isFetching} onClick={() => void risks.refetch()}>
            마감 정보 다시 확인
          </button>
        </div>
      ) : null}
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
      filters={filtersFrom(searchState.filter)}
      history={
        !detailBehindList && detailQuery.data?.item.id === view.selectedCaseId ? detailQuery.data.history : []
      }
      lifecycleControls={lifecycleControls}
      detailLoading={detailQuery.isPending || detailBehindList}
      detailUnavailable={detailQuery.isError && !permissionDenied}
      permissionDenied={permissionDenied}
      refreshing={listQuery.isFetching && !listQuery.isPending}
      onFilterChange={changeFilter}
      onClearFilters={() => setSearchParams({})}
      hasCursor={Boolean(searchState.filter.cursor)}
      onSelectCase={(caseId) => {
        setActionMessage(null);
        setSearchParams(serializeAdminOperationsSearch({ caseId, filter: searchState.filter }));
      }}
      hasNextPage={listQuery.hasNextPage}
      loadingMore={listQuery.isFetchingNextPage}
      onLoadMore={() => {
        void listQuery.fetchNextPage();
      }}
      onRetrySource={() => {
        void listQuery.refetch();
      }}
    />
  );
}

function combineCasePages(pages: readonly AdminOperationCasesResponse[]): AdminOperationCasesResponse | null {
  const firstPage = pages[0];
  if (!firstPage) return null;
  const cases = new Map<string, AdminOperationCase>();
  for (const page of pages) {
    for (const item of page.items) {
      const current = cases.get(item.id);
      if (!current || item.version > current.version) cases.set(item.id, item);
    }
  }
  return {
    ...firstPage,
    items: [...cases.values()],
    nextCursor: pages.at(-1)?.nextCursor ?? null,
  };
}

function filtersFrom(filter: AdminOperationCaseFilter): AdminTodayFilters {
  return {
    state: filter.states?.join(",").toLowerCase() ?? "",
    severity: filter.severities?.join(",").toLowerCase() ?? "",
    source: filter.sources?.join(",").toLowerCase() ?? "",
    assignee: filter.assignee?.toLowerCase() ?? "",
  };
}

function hasAdminOperationErrorCode(error: unknown, code: string): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    error.status === 409 &&
    "code" in error &&
    error.code === code
  );
}

function hasHttpStatus(error: unknown, status: number): boolean {
  return typeof error === "object" && error !== null && "status" in error && error.status === status;
}
