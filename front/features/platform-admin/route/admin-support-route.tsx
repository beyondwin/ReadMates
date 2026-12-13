import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import {
  platformAdminClubsQuery,
  platformAdminSummaryQuery,
} from "@/features/platform-admin/queries/platform-admin-queries";
import {
  platformAdminSupportLedgerQuery,
  platformAdminSupportSearchQuery,
  useCreateAdminSupportGrantMutation,
  useRevokeAdminSupportGrantMutation,
} from "@/features/platform-admin/queries/platform-admin-support-queries";
import type { AdminSupportSearchResult } from "@/features/platform-admin/model/platform-admin-support-model";
import { AdminSupportWorkbench } from "@/features/platform-admin/ui/admin-support-workbench";

function defaultExpiresAt(): string {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function AdminSupportRoute() {
  const [params] = useSearchParams();
  const summary = useQuery(platformAdminSummaryQuery());
  const role = summary.isSuccess ? summary.data.platformRole : "SUPPORT";
  return <SupportWorkspace key={JSON.stringify([params.get("clubId"), role])} role={role} />;
}

function SupportWorkspace({ role }: { role: "OWNER" | "OPERATOR" | "SUPPORT" }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [success, setSuccess] = useState("");
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [selectedResult, setSelectedResult] = useState<AdminSupportSearchResult | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [reason, setReason] = useState("");
  const [expiresAt, setExpiresAt] = useState(defaultExpiresAt);
  const [error, setError] = useState<string | null>(null);
  const selectedClubId = searchParams.get("clubId");
  const clubsQuery = useQuery(platformAdminClubsQuery());
  const searchQuery = useQuery(platformAdminSupportSearchQuery(submittedQuery, selectedClubId ?? undefined));
  const ledgerQuery = useQuery(platformAdminSupportLedgerQuery(selectedClubId ? { clubId: selectedClubId } : {}));
  const createGrant = useCreateAdminSupportGrantMutation();
  const revokeGrant = useRevokeAdminSupportGrantMutation();
  const canCreateGrant = role === "OWNER";

  async function search() {
    if (role === "SUPPORT" || !query.trim()) return;
    setSuccess("");
    if (query.trim() === submittedQuery) await searchQuery.refetch();
    setError(null);
    setSelectedResult(null);
    setHasSearched(true);
    setSubmittedQuery(query.trim());
  }

  async function create() {
    if (!canCreateGrant || createGrant.isPending || !selectedResult?.grantEligible || !selectedClubId || !reason.trim())
      return;
    if (
      !clubsQuery.isSuccess ||
      !searchQuery.isSuccess ||
      !clubsQuery.data?.items.some((club) => club.clubId === selectedClubId) ||
      !searchQuery.data?.some((result) => result.subjectId === selectedResult.subjectId && result.grantEligible)
    ) {
      setError("클럽과 대상 계정을 다시 확인하세요.");
      return;
    }
    if (!(Date.parse(expiresAt) > Date.now())) {
      setError("현재보다 뒤의 만료 시각을 선택하세요.");
      return;
    }
    setSuccess("");
    setError(null);
    try {
      await createGrant.mutateAsync({
        clubId: selectedClubId,
        granteeSubjectId: selectedResult.subjectId,
        scope: "HOST_SUPPORT_READ",
        reason,
        expiresAt: new Date(expiresAt).toISOString(),
      });
      setSuccess("지원 권한을 발급했습니다.");
      setReason("");
      setSelectedResult(null);
    } catch {
      setError("발급 결과를 확인하지 못했습니다. 이력을 확인한 뒤 다시 검색하세요.");
      setSelectedResult(null);
      void ledgerQuery.refetch();
      void searchQuery.refetch();
    }
  }

  async function revoke(grantId: string) {
    const grant = ledgerQuery.data?.find((item) => item.grantId === grantId);
    if (!canCreateGrant || revokeGrant.isPending) return;
    if (
      !ledgerQuery.isSuccess ||
      !grant ||
      grant.status !== "ACTIVE" ||
      grant.revokedAt ||
      !(Date.parse(grant.expiresAt) > Date.now())
    ) {
      setError("권한이 만료됐거나 상태가 변경됐습니다. 이력을 확인해 주세요.");
      void ledgerQuery.refetch();
      return;
    }
    setSuccess("");
    setError(null);
    try {
      await revokeGrant.mutateAsync(grantId);
      setSuccess("지원 권한을 취소했습니다.");
    } catch {
      setError("지원 접근 권한을 취소하지 못했습니다. 현재 이력을 확인하세요.");
      void ledgerQuery.refetch();
    }
  }

  return (
    <AdminSupportWorkbench
      clubs={clubsQuery.data?.items ?? []}
      selectedClubId={selectedClubId}
      query={query}
      results={searchQuery.isError ? [] : (searchQuery.data ?? [])}
      selectedResult={searchQuery.isSuccess ? selectedResult : null}
      hasSearched={hasSearched && !searchQuery.isError}
      canSearch={role !== "SUPPORT"}
      success={success}
      ledgerFailed={ledgerQuery.isError}
      retryLedger={() => void ledgerQuery.refetch()}
      ledger={ledgerQuery.data ?? []}
      reason={reason}
      expiresAt={expiresAt}
      busy={searchQuery.isFetching || createGrant.isPending || revokeGrant.isPending}
      error={error ?? (searchQuery.isError && hasSearched ? "검색하지 못했습니다. 다시 검색해 주세요." : null)}
      canCreateGrant={canCreateGrant}
      onQueryChange={(value) => {
        setQuery(value);
        setSelectedResult(null);
        setReason("");
        setSubmittedQuery("");
        setHasSearched(false);
        setError(null);
        setSuccess("");
      }}
      onSearch={search}
      onSelectResult={(result) => {
        setReason("");
        setSelectedResult(result);
      }}
      onClubChange={(clubId) => setSearchParams(clubId ? { clubId } : {})}
      onReasonChange={setReason}
      onExpiresAtChange={setExpiresAt}
      onCreateGrant={create}
      onRevokeGrant={revoke}
    />
  );
}
