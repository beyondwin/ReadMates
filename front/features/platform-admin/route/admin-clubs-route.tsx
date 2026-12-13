import { hostStateLabels } from "../model/first-host";
import { ReaderIcon } from "@readmates/design-system";
import { clubStatus, clubVisibility, firstHost } from "../model/club-labels";

import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router";
import { platformAdminClubsQuery } from "@/features/platform-admin/queries/platform-admin-queries";
import {
  CLUB_TRIAGE_LABEL,
  clubTriageReasons,
  clubTriageSeverity,
  filterClubsBySeverity,
  rankClubsByTriage,
  type ClubTriageFilter,
} from "@/features/platform-admin/model/platform-admin-club-triage-model";

const FILTER_OPTIONS: ReadonlyArray<{ value: ClubTriageFilter; label: string }> = [
  { value: "all", label: "전체" },
  { value: "critical", label: "긴급" },
  { value: "attention", label: "주의" },
];

export function AdminClubsRoute() {
  const clubs = useQuery(platformAdminClubsQuery()).data!;
  const [params, setParams] = useSearchParams();
  const filter = FILTER_OPTIONS.find(item => item.value === params.get("risk"))?.value ?? "all";
  const search = params.get("q") ?? "";
  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true, preventScrollReset: true });
  }
  const term = search.trim().toLowerCase();
  const ordered = rankClubsByTriage(filterClubsBySeverity(clubs.items, filter).filter(club =>
    club.name.toLowerCase().includes(term) || club.slug.toLowerCase().includes(term)
  ));
  return (
    <section className="admin-clubs" aria-labelledby="admin-clubs-title">
      <header className="admin-clubs__header">
        <h1 id="admin-clubs-title" className="h1 editorial">클럽 목록</h1>
        <span role="status">{ordered.length}곳 · 긴급한 순서</span>
      </header>
      <div className="admin-clubs__filters" role="group" aria-label="상태 신호 필터">
        <label className="nr-club-search">
          <ReaderIcon name="search" size={17} />
          <input type="search" aria-label="클럽 이름 또는 주소 검색" placeholder="클럽 이름 또는 주소" value={search}
            onChange={event => update("q", event.target.value)} />
        </label>
        {FILTER_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            className={`btn btn-sm ${filter === option.value ? "btn-primary" : "btn-ghost"}`}
            aria-pressed={filter === option.value}
            onClick={() => update("risk", option.value === "all" ? "" : option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      {clubs.items.length === 0 ? (
        <p className="muted">클럽이 없습니다.</p>
      ) : ordered.length === 0 ? (
        <p className="muted">검색 조건에 맞는 클럽이 없습니다.</p>
      ) : (
        <table className="admin-clubs__table">
          <thead>
            <tr>
              <th scope="col">상태 신호</th>
              <th scope="col">클럽 이름과 주소</th>
              <th scope="col">상태</th>
              <th scope="col">공개</th>
              <th scope="col">도메인</th>
              <th scope="col">호스트</th>
            </tr>
          </thead>
          <tbody>
            {ordered.map((club) => {
              const severity = clubTriageSeverity(club);
              const reasons = clubTriageReasons(club);
              return (
                <tr key={club.clubId} className={`admin-clubs__row admin-clubs__row--${severity}`}>
                  <td>
                    <span className={`admin-clubs__triage admin-clubs__triage--${severity}`}>
                      {CLUB_TRIAGE_LABEL[severity]}
                    </span>
                    {reasons.length > 0 ? (
                      <span className="admin-clubs__triage-reasons">{reasons.join(" · ")}</span>
                    ) : null}
                  </td>
                  <td>
                    <Link state={{listSearch: params.toString()}} to={`/admin/clubs/${club.clubId}`}>{club.name}</Link>
                    <small>{club.slug}</small>
                  </td>
                  <td data-label="상태">{clubStatus[club.status]}</td>
                  <td data-label="공개">{clubVisibility[club.publicVisibility]}</td>
                  <td data-label="도메인">
                    {club.domainCount}
                    {club.domainActionRequiredCount > 0 ? ` · ${club.domainActionRequiredCount} 조치 필요` : ""}
                  </td>
                  <td data-label="호스트">{club.firstHostIssue ? hostStateLabels[club.firstHostIssue] : firstHost[club.firstHostOnboardingState]}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
