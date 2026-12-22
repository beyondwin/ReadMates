import { closingSessionId } from "../model/platform-admin-club-operations-model";
import { closingReturnSearch } from "../model/closing-return";
import { adminOperationsKeys } from "../queries/platform-admin-operations-queries";
import { AdminPageHeading } from "../ui/admin-page-heading";
import {StewardshipSection} from "./stewardship-section";
import { hostStateLabels } from "../model/first-host";
import { FirstHostSection } from "./first-host-section";
import { PlatformAdminClubDetail } from "../ui/platform-admin-club-detail";
import { AdminDomainRequest } from "../ui/admin-domain-request";
import { DomainProvisioningPanel } from "../ui/domain-provisioning-panel";
import { canDo } from "../model/platform-admin-permissions";
import { ReaderIcon } from "@readmates/design-system";
import { clubStatus, clubVisibility, firstHost } from "../model/club-labels";
import { AdminHostClubs } from "../ui/admin-club-names";
import { useContext, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useParams } from "react-router";
import {
  platformAdminClubsQuery,
  platformAdminTodayClosingRisksQuery,
  platformAdminSupportGrantsQuery,
  platformAdminSummaryQuery,
  useUpdatePlatformAdminClubMutation,
  useRequestClubDomainMutation,
  useCheckPlatformAdminDomainProvisioningMutation,
} from "@/features/platform-admin/queries/platform-admin-queries";
import { platformAdminClubOperationsQuery } from "@/features/platform-admin/queries/platform-admin-club-operations-queries";
import { AdminClubOperationsPage } from "@/features/platform-admin/ui/admin-club-operations-page";
import { useAdminBreadcrumbExtra } from "./admin-breadcrumb-hook";

export function AdminClubDetailRoute() {
  const { clubId = "" } = useParams<{ clubId: string }>();
  const hosted = useContext(AdminHostClubs);
  const clubs = useQuery(platformAdminClubsQuery());
  const supportGrantsQuery = useQuery(platformAdminSupportGrantsQuery(clubId));
  const operationsQuery = useQuery(platformAdminClubOperationsQuery(clubId));
  const club = clubs.data?.items.find((entry) => entry.clubId === clubId) ?? null;
  const location = useLocation();
  const closingId = new URLSearchParams(location.search).get("closingSession");
  const returnSearch = closingReturnSearch(location.state, clubId, closingId);
  const fromCase = returnSearch !== null;
  const queryClient = useQueryClient();
  const closing = operationsQuery.data?.closingRisks;
  const localRisk = closing?.items.find((item) => item.sessionId === closingId)
    ?? closing?.recentlyResolvedItems?.find((item) => item.sessionId === closingId);
  const lookup = useQuery({
    ...platformAdminTodayClosingRisksQuery(closingSessionId(closingId)),
    enabled: Boolean(closingId && closing && !localRisk),
    staleTime: 0,
    retry: false,
  });
  const matchingRisk = lookup.data?.items.find((item) =>
    item.clubId === clubId && item.clubSlug === club?.slug && item.sessionId === closingId,
  );
  const summaryQuery = useQuery(platformAdminSummaryQuery());
  const summary = summaryQuery.isError ? undefined : summaryQuery.data;
  const role = summary?.platformRole ?? "SUPPORT";
  const domains = (summary?.domains ?? summary?.domainsRequiringAction ?? []).filter((item) => item.clubId === clubId);
  const listLocation = { pathname: "/admin/clubs", search: location.state?.listSearch ?? "" };
  const requestDomain = useRequestClubDomainMutation(clubId);
  const update = useUpdatePlatformAdminClubMutation();
  const check = useCheckPlatformAdminDomainProvisioningMutation();
  const { setExtra } = useAdminBreadcrumbExtra();

  useEffect(() => {
    setExtra(club?.name ?? null);
    return () => setExtra(null);
  }, [club?.name, setExtra]);

  useEffect(() => {
    if (operationsQuery.data?.club.clubId && location.hash === "#club-closing") {
      const section = document.getElementById("club-closing");
      section?.scrollIntoView();
      if (fromCase) section?.focus({ preventScroll: true });
    }
  }, [location.hash, closingId, fromCase, operationsQuery.data?.club.clubId]);

  const returnLink = fromCase && (
    <Link
      className="nr-admin-jump"
      to={{ pathname: "/admin/today", search: returnSearch }}
      state={{ fromClosing: true }}
      onClick={() => {
        // The queue may still be fresh by age, but the case could have changed while this page was open.
        void queryClient.invalidateQueries({ queryKey: adminOperationsKeys.lists(), refetchType: "none" });
        window.scrollTo({ top: 0, behavior: "auto" });
      }}
    >
      <ReaderIcon name="previous" size={16} />
      오늘의 운영 업무로 돌아가기
    </Link>
  );

  if (clubs.isError) {
    return (
      <>
        <p role="alert">
          클럽 정보를 확인할 수 없습니다.{" "}
          <button className="btn" onClick={() => void clubs.refetch()}>
            클럽 다시 확인
          </button>
        </p>
        {returnLink}
      </>
    );
  }
  if (clubs.isPending) return <p role="status">클럽 정보를 확인하고 있습니다.</p>;
  if (!club) {
    return (
      <section className="admin-club-detail" aria-label="클럽 상세">
        <p className="muted">해당 클럽을 찾을 수 없습니다.</p>
        {returnLink}
        <Link to={listLocation} className="btn btn-ghost btn-sm">
          <ReaderIcon name="previous" size={16} />
          클럽 목록
        </Link>
      </section>
    );
  }

  return (
    <section className="admin-club-detail" aria-labelledby="admin-club-detail-title">
      <AdminPageHeading id="admin-club-detail-title" title="클럽 상세" />
      <header id="club-overview" className="admin-club-detail__header">
        <h2>{club.name}</h2>
        <p className="muted">
          {operationsQuery.data && <>멤버 {operationsQuery.data.memberActivity.activeCount}명 · </>}
          {club.slug} · {clubStatus[club.status]} · {clubVisibility[club.publicVisibility]}
        </p>
        {club.tagline ? <p className="body">{club.tagline}</p> : null}
        <Link to={listLocation} className="btn btn-ghost btn-sm">
          <ReaderIcon name="previous" size={16} />
          클럽 목록
        </Link>
      </header>
      {location.state?.created === clubId &&
        club.firstHostOnboardingState === "ASSIGNED" &&
        location.state.host === "EXISTING_USER_ASSIGNED" && (
          <p role="status">클럽을 만들고 기존 계정을 첫 호스트로 지정했습니다.</p>
        )}
      <dl id="club-setup" className="admin-club-detail__meta">
        <div>
          <dt>도메인</dt>
          <dd>
            {club.domainCount ? club.domainCount + "개" : "기본 주소 사용"}
            {club.domainActionRequiredCount > 0 ? ` · 조치 ${club.domainActionRequiredCount}` : ""}
          </dd>
        </div>
        <div data-issue={Boolean(club.firstHostIssue)}>
          <dt>첫 호스트</dt>
          <dd>
            {club.firstHostIssue ? hostStateLabels[club.firstHostIssue] : firstHost[club.firstHostOnboardingState]}
          </dd>
        </div>
      </dl>
      {role === "OWNER" && <StewardshipSection key={"steward-" + clubId} club={club} />}
      <section className="nr-admin-priorities nr-intro-visibility" aria-label="클럽 소개 공개">
        <header>
          <h2>클럽 소개 공개</h2>
          {club.status === "ACTIVE" && club.publicVisibility === "PUBLIC" ? (
            <Link to={`/clubs/${encodeURIComponent(club.slug)}/about`}>
              공개 소개 확인 <ReaderIcon name="next" size={16} />
            </Link>
          ) : <span>공개 안 함</span>}
        </header>
        <p>공개 홈의 소개 목록에는 호스트가 동의한 클럽만 표시됩니다.</p>
      </section>
      {canDo(role, "edit_club_metadata") && (
        <PlatformAdminClubDetail
          key={clubId}
          club={club}
          onUpdateClub={async (id, request) => {
            const saved = await update.mutateAsync({ clubId: id, request });
            void operationsQuery.refetch();
            return saved;
          }}
        />
      )}
      {supportGrantsQuery.isError && <p role="alert">지원 권한 수를 확인하지 못했습니다.</p>}
      {operationsQuery.isError && (
        <p role="alert">
          운영 현황을 불러오지 못했습니다.{" "}
          <button className="btn" onClick={() => void operationsQuery.refetch()}>
            다시 시도
          </button>
        </p>
      )}
      {!operationsQuery.data && returnLink}
      {operationsQuery.data ? (
        <AdminClubOperationsPage
          returnLink={returnLink}
          canInspectMail={role === "OWNER" || role === "OPERATOR"}
          canOpenHost={hosted.has(club.slug)}
          snapshot={operationsQuery.data}
          selectedClosing={closingId ? {
            item: localRisk ?? (!lookup.isError && !lookup.isFetching && matchingRisk
              ? { ...matchingRisk, hostClosingHref: matchingRisk.hostClosingHref ?? "" }
              : undefined),
            loading: !localRisk && lookup.isFetching,
            failed: !lookup.isSuccess,
            onRetry: () => { void lookup.refetch(); },
          } : undefined}
          supportGrantCount={supportGrantsQuery.isError ? null : (supportGrantsQuery.data?.length ?? null)}
        />
      ) : null}
      <FirstHostSection key={"host-" + clubId} club={club} owner={canDo(role, "recover_first_host")} />
      {club.about ? (
        <section className="admin-club-detail__about">
          <h2 className="h3">소개</h2>
          <p className="body">{club.about}</p>
        </section>
      ) : null}
      <div id="club-domains">
        {(summaryQuery.isError || club.domainCount > domains.length) && (
          <p role="alert">
            일부 주소의 연결 상태를 확인할 수 없습니다.{" "}
            <button className="btn" disabled={summaryQuery.isFetching} onClick={() => void summaryQuery.refetch()}>
              주소 다시 확인
            </button>
          </p>
        )}
        {domains.length > 0 && (
          <DomainProvisioningPanel
            domains={domains}
            canManageDomains={canDo(role, "check_domain_provisioning")}
            checkingDomainIds={new Set(check.isPending && check.variables ? [check.variables] : [])}
            domainCheckErrors={
              check.isError && check.variables
                ? { [check.variables]: "상태를 확인하지 못했습니다. 다시 시도해 주세요." }
                : {}
            }
            onCheckDomain={(id) => check.mutate(id, { onSuccess: () => void operationsQuery.refetch() })}
          />
        )}
      </div>
      {canDo(role, "check_domain_provisioning") && (
        <AdminDomainRequest
          key={"domain-" + clubId}
          name={club.name}
          existing={domains.map((domain) => domain.hostname)}
          onRequest={(hostname, kind) =>
            requestDomain.mutateAsync(
              { hostname, kind, isPrimary: false },
              {
                onError: () => void summaryQuery.refetch(),
              },
            )
          }
        />
      )}
      {!operationsQuery.data && (
        <Link className="nr-admin-jump" to={`/admin/support?clubId=${encodeURIComponent(club.clubId)}`}>
          지원 권한 내역 <ReaderIcon name="next" />
        </Link>
      )}
    </section>
  );
}
