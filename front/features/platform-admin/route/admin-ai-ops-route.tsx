import { AdminPageHeading } from "../ui/admin-page-heading";
import { AdminClubFilter } from "../ui/admin-club-filter";
import type { PlatformAdminAiOpsJob } from "../model/platform-admin-domain-types";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { PlatformAdminAiOps } from "@/features/platform-admin/ui/platform-admin-ai-ops";
import {
  platformAdminAiGenerationCapabilitiesQuery,
  platformAdminAiOpsJobsQuery,
  platformAdminAiOpsSummaryQuery,
  useForceCancelPlatformAdminAiJobMutation,
  useRetryCommitPlatformAdminAiJobMutation,
} from "@/features/platform-admin/queries/platform-admin-ai-ops-queries";
import { platformAdminSummaryQuery } from "@/features/platform-admin/queries/platform-admin-queries";
import {
  aiOpsFilterFromSearchParams,
  aiOpsFilterToQuery,
  aiOpsSearchFromFilter,
  aiOpsWindowFromSearchParams,
} from "@/features/platform-admin/model/platform-admin-ai-ops-model";

export function AdminAiOpsRoute() {
  const [params] = useSearchParams();
  const access = useQuery({
    ...platformAdminAiGenerationCapabilitiesQuery(),
    retry: false,
    retryOnMount: false,
    staleTime: 10_000,
  });
  if (!access.isSuccess || access.data?.enabled !== true) {
    const loading = access.isPending;
    const disabled = access.isSuccess && access.data?.enabled === false;
    return (
      <section className="admin-ai-ops">
        <AdminPageHeading id="admin-ai-ops-title" title="AI 작업" />
        <div className="nr-admin-check" role="status">
          <h2>{loading ? "AI 설정 확인 중" : disabled ? "AI 생성이 꺼져 있습니다" : "AI 설정을 확인할 수 없습니다"}</h2>
          {!loading && (
            <>
              <p>
                {disabled
                  ? "이 환경에서는 새 피드백을 생성하거나 작업 이력과 비용을 조회할 수 없습니다."
                  : "설정을 확인한 뒤 작업 목록과 비용을 불러옵니다."}
              </p>
              <button className="btn" disabled={access.isFetching} onClick={() => void access.refetch()}>
                {access.isFetching ? "확인 중" : "설정 다시 확인"}
              </button>
            </>
          )}
        </div>
      </section>
    );
  }
  return <JobsWorkspace key={params.toString()} />;
}

type Decision = { id: string; action: "FORCE_CANCEL" | "RETRY_COMMIT"; reviewed: string };

function reviewKey(job: PlatformAdminAiOpsJob) {
  return JSON.stringify([
    job.club.clubId,
    job.session.sessionId,
    job.status,
    job.stage,
    job.revision,
    job.lastUpdatedAt,
  ]);
}

function actionResult(status: string) {
  switch (status) {
    case "CANCELLED":
      return "작업을 취소했습니다. 새 초안이 필요하면 호스트가 다시 생성을 요청해야 합니다.";
    case "COMMITTED":
      return "작업 초안으로 저장했습니다. 멤버에게 공유하려면 호스트가 검토 후 반영해야 합니다.";
    case "SUCCEEDED":
      return "생성이 끝났습니다. 호스트가 결과를 검토하고 저장해야 합니다.";
    case "COMMIT_RETRY":
      return "저장을 완료하지 못했습니다. 작업 이력을 확인하세요.";
    case "FAILED":
      return "작업이 실패했습니다. 실패 원인을 확인하세요.";
    default:
      return "처리 결과가 확정되지 않았습니다. 작업 목록을 다시 확인하세요.";
  }
}

function JobsWorkspace() {
  const [decision, setDecision] = useState<Decision | null>(null);
  const [message, setMessage] = useState("");
  const [cursor, setCursor] = useState<string>();
  const [searchParams, setSearchParams] = useSearchParams();
  const filter = useMemo(() => aiOpsFilterFromSearchParams(searchParams), [searchParams]);
  const window = useMemo(() => aiOpsWindowFromSearchParams(searchParams), [searchParams]);
  const admin = useQuery(platformAdminSummaryQuery());
  const role = admin.isSuccess ? admin.data.platformRole : "SUPPORT";
  const [checking, setChecking] = useState(false);
  const summaryQuery = useQuery(platformAdminAiOpsSummaryQuery(window));
  const jobsQuery = useQuery(platformAdminAiOpsJobsQuery({ ...aiOpsFilterToQuery(filter), cursor }));
  const forceCancel = useForceCancelPlatformAdminAiJobMutation();
  const retryCommit = useRetryCommitPlatformAdminAiJobMutation();

  const unavailable = summaryQuery.error && "status" in summaryQuery.error && summaryQuery.error.status === 503;
  const busy = checking || forceCancel.isPending || retryCommit.isPending;
  const job = jobsQuery.data?.items.find((item) => item.jobId === decision?.id);
  const permitted =
    role !== "SUPPORT" && decision && job?.availableActions.includes(decision.action) && !jobsQuery.isError;

  function changeFilter(next: typeof filter, period = window) {
    const params = aiOpsSearchFromFilter(next);
    params.set("window", period);
    setSearchParams(params);
  }

  function review(id: string, action: Decision["action"]) {
    const target = jobsQuery.data?.items.find((item) => item.jobId === id);
    if (busy || !target || !target.availableActions.includes(action) || role === "SUPPORT") return;
    setMessage("");
    setDecision({ id, action, reviewed: reviewKey(target) });
  }

  async function confirm() {
    if (busy || !permitted || !decision || !job) return;
    setChecking(true);
    try {
      const [updated, current] = await Promise.all([jobsQuery.refetch(), admin.refetch()]);
      const latest = updated.data?.items.find((item) => item.jobId === decision.id);
      if (!updated.isSuccess || !current.isSuccess) {
        setMessage("작업과 권한을 확인하지 못해 요청하지 않았습니다.");
        return;
      }
      if (
        current.data.platformRole !== role ||
        !latest ||
        reviewKey(latest) !== decision.reviewed ||
        !latest.availableActions.includes(decision.action)
      ) {
        setMessage("권한 또는 작업 상태가 달라졌습니다. 최신 목록에서 다시 확인하세요.");
        return;
      }
      const mutation = decision.action === "FORCE_CANCEL" ? forceCancel : retryCommit;
      const result = await mutation.mutateAsync(decision.id);
      if (result.jobId !== decision.id) throw new Error("Unexpected job");
      setMessage(
        `${latest.club.name ?? "클럽"} · ${latest.session.bookTitle ?? "모임 기록"} — ${actionResult(result.nextStatus)}`,
      );
    } catch {
      setMessage("요청 결과를 확인하지 못했습니다. 작업 상태를 확인한 뒤 다시 시도해 주세요.");
      void jobsQuery.refetch();
    } finally {
      setChecking(false);
      setDecision(null);
    }
  }

  if (unavailable && jobsQuery.isError) {
    return (
      <section className="admin-ai-ops">
        <AdminPageHeading id="admin-ai-ops-title" title="AI 작업" />
        <div className="nr-admin-check">
          <h2>AI 서비스를 이용할 수 없습니다</h2>
          <p>작업 목록과 비용을 확인할 수 없습니다. 잠시 뒤 다시 시도하세요.</p>
          <button
            className="btn"
            disabled={summaryQuery.isFetching || jobsQuery.isFetching}
            onClick={() => {
              void summaryQuery.refetch();
              void jobsQuery.refetch();
            }}
          >
            다시 시도
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="admin-ai-ops" aria-labelledby="admin-ai-ops-title">
      <AdminPageHeading id="admin-ai-ops-title" title="AI 작업" />
      {summaryQuery.isError && (
        <p role="alert">
          {unavailable ? "현재 AI 서비스를 이용할 수 없습니다." : "전체 클럽 집계를 불러오지 못했습니다."}
          <button className="btn" onClick={() => void summaryQuery.refetch()}>
            집계 다시 시도
          </button>
        </p>
      )}
      <PlatformAdminAiOps
        role={role}
        summary={summaryQuery.isError ? null : (summaryQuery.data ?? null)}
        jobs={jobsQuery.data?.items ?? []}
        loading={summaryQuery.isLoading || jobsQuery.isLoading}
        jobsFailed={jobsQuery.isError}
        scope={
          <>
            <AdminClubFilter
              clubId={filter.clubId}
              disabled={busy}
              onChange={(clubId) => changeFilter({ ...filter, clubId })}
            />
            {jobsQuery.isError && (
              <p role="alert">
                작업 목록을 불러오지 못했습니다.
                <button className="btn" onClick={() => void jobsQuery.refetch()}>
                  목록 다시 시도
                </button>
              </p>
            )}
            {message && <p role="status">{message}</p>}
          </>
        }
        decision={decision?.id}
        confirmation={
          job &&
          permitted &&
          decision && (
            <div className="nr-admin-check">
              <strong>
                {job.club.name ?? "클럽"} · {job.session.bookTitle ?? "모임 기록"}{" "}
              </strong>
              <p>
                {decision.action === "FORCE_CANCEL"
                  ? "작업을 취소할까요? 지금까지의 결과는 이어서 사용할 수 없습니다."
                  : "호스트가 검토한 초안 저장을 다시 시도할까요? 저장 후에도 멤버에게 자동으로 공유되지 않습니다."}
              </p>
              <div className="nr-club-controls">
                <button className="btn" disabled={busy} onClick={() => setDecision(null)}>
                  돌아가기
                </button>
                <button className="btn btn-primary" disabled={busy} onClick={() => void confirm()}>
                  {decision.action === "FORCE_CANCEL" ? "작업 취소 확정" : "저장 재시도 확정"}
                </button>
              </div>
            </div>
          )
        }
        busy={busy}
        onForceCancel={(id) => review(id, "FORCE_CANCEL")}
        onRetryCommit={(id) => review(id, "RETRY_COMMIT")}
        activeFilter={filter}
        onSelectFailureCode={(errorCode) => changeFilter({ ...filter, errorCode })}
        onClearFilter={() => changeFilter({ ...filter, errorCode: null })}
        window={window}
        onSelectWindow={(period) => changeFilter(filter, period)}
      />
      {cursor && (
        <button
          className="btn"
          disabled={busy}
          onClick={() => {
            setDecision(null);
            setCursor(undefined);
          }}
        >
          처음으로
        </button>
      )}
      {jobsQuery.data?.nextCursor && (
        <button
          className="btn"
          disabled={busy}
          onClick={() => {
            setDecision(null);
            setCursor(jobsQuery.data?.nextCursor ?? undefined);
          }}
        >
          다음 작업 보기
        </button>
      )}
    </section>
  );
}
