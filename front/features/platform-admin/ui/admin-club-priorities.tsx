import { meetingDate } from "@/shared/ui/meeting-date";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { ReaderIcon } from "@readmates/design-system";
import { hostStateLabels } from "../model/first-host";
import type { PlatformAdminClub } from "../model/platform-admin-domain-types";

export function AdminClubPriorities({ clubs, children, loaded = true }: { clubs: PlatformAdminClub[]; children?: ReactNode; loaded?: boolean }) {
  const tasks = clubs
    .flatMap((club) => {
      const id = encodeURIComponent(club.clubId);
      const items = [
        { count: club.domainActionRequiredCount, label: "도메인 확인", to: "/admin/clubs/" + id },
        { count: club.notificationFailureCount, label: "알림 실패", to: "/admin/notifications?clubId=" + id },
        { count: club.aiFailureCount, label: "AI 실패", to: "/admin/ai-ops?clubId=" + id },
        {
          count: Number(club.firstHostOnboardingState === "MISSING" || club.firstHostIssue === "FAILED"),
          label: club.firstHostIssue ? hostStateLabels[club.firstHostIssue] : "첫 호스트 미지정",
          to: "/admin/clubs/" + id,
        },
      ];
      return items.filter((item) => item.count > 0).map((item) => ({ ...item, name: club.name }));
    })
    .sort((a, b) => b.count - a.count);
  const next = clubs
    .flatMap((club) => (club.nextMeetingAt ? [{ ...club, at: club.nextMeetingAt }] : []))
    .sort((a, b) => a.at.localeCompare(b.at));
  return (
    <>
      {loaded && clubs.every((club) => club.nextMeetingAt !== undefined) && (
        <section className="nr-admin-priorities" aria-label="다가오는 모임">
          <header>
            <h2>다가오는 모임</h2>
            <Link to="/admin/clubs">클럽 목록 →</Link>
          </header>
          {next.length === 0 && <p>예정된 모임이 없어요.</p>}
          {next.map((club) => (
            <Link key={club.clubId} to={"/admin/clubs/" + encodeURIComponent(club.clubId)}>
              <div>
                <strong>{club.name}</strong>{" "}
                <time dateTime={club.at}>{meetingDate(club.at.slice(0, 10))} {club.at.slice(11, 16)}</time>
              </div>
              <span>{club.activeMemberCount !== undefined && "멤버 " + club.activeMemberCount + "명"}</span>
              <ReaderIcon name="next" size={16} />
            </Link>
          ))}
        </section>
      )}
      {children}
      {tasks.length > 0 && (
        <section className="nr-admin-priorities" aria-label="클럽별 확인 사항">
          <header>
            <h2>클럽별 확인 사항</h2>
            <Link to="/admin/clubs">
              모두 보기 <ReaderIcon name="next" size={16} />
            </Link>
          </header>
          {tasks.map((item) => (
            <Link key={item.to + item.label} to={item.to}>
              <strong>{item.name}</strong>
              <span>
                {item.label} {item.count}건
              </span>
              <ReaderIcon name="next" size={16} />
            </Link>
          ))}
        </section>
      )}
    </>
  );
}
