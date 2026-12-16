import { clubEntryPath } from "@/shared/routing/scoped-app-link-target";
import type { ComponentType, ReactNode } from "react";
import type { AuthJoinedClub, AuthMeResponse } from "@/shared/auth/auth-contracts";
import { usableJoinedClubs } from "@/features/club-selection/model/club-entry";
import { BookCover } from "@/shared/ui/book-cover";
import { meetingHour } from "@/shared/ui/meeting-date";
import { rsvpLabel } from "@/shared/ui/readmates-display";
import "./club-selection.css";

type ClubSelectionLinkComponent = ComponentType<{ to: string; className?: string; children: ReactNode }>;

function clubSummary(active: AuthJoinedClub[]) {
  if (!active.length) return "클럽별 참여 상태를 확인하세요.";
  const dates = active.flatMap(({ currentSession }) => currentSession ? [currentSession.date] : []);
  if (dates.length && dates.every((date) => date.slice(0, 7) === dates[0].slice(0, 7))) {
    const count = ["", "한", "두", "세", "네"][dates.length] ?? dates.length;
    return `${Number(dates[0].slice(5, 7))}월에 ${count} 모임이 있어요.`;
  }
  return `${active.length}개 클럽에서 활동하고 있어요.`;
}

function ClubBook({ club }: { club: AuthJoinedClub }) {
  const session = club.currentSession;
  if (!session) {
    return <span aria-hidden="true" className="nr-club-art"><span>{club.clubName}</span></span>;
  }

  return (
    <BookCover
      decorative
      title={session.bookTitle}
      author={session.bookAuthor}
      imageUrl={session.bookImageUrl}
      width="var(--club-cover)"
    />
  );
}

function ClubMeeting({ session }: { session: AuthJoinedClub["currentSession"] }) {
  if (!session) return <small>다음 모임 준비 중</small>;

  const { date, startTime, myRsvpStatus } = session;
  const day = new Date(date + "T00:00:00Z");
  const weekday = new Intl.DateTimeFormat("ko-KR", { weekday: "short", timeZone: "UTC" }).format(day);
  const response = myRsvpStatus === "NO_RESPONSE" ? "응답 전" : rsvpLabel(myRsvpStatus);
  return (
    <>
      <span className="nr-selection-book">{session.bookTitle}</span>
      <small>
        <time dateTime={`${date}T${startTime}`}>{date.slice(5).replace("-", ".")} {weekday} · {meetingHour(startTime)}</time>
        {myRsvpStatus && ` · ${response}`}
      </small>
    </>
  );
}

export function ClubSelectionPage({
  auth, accountActions,
  linkComponent: Link,
}: {
  auth: AuthMeResponse;
  accountActions?: ReactNode;
  linkComponent: ClubSelectionLinkComponent;
}) {
  const clubs = usableJoinedClubs(auth.joinedClubs);
  const active = clubs.filter((club) => club.status === "ACTIVE");
  const restricted = clubs.filter((club) => club.status !== "ACTIVE");
  const name = auth.accountName?.trim() || auth.displayName?.trim();
  return (
    <div className="nr-reader">
      <header className="nr-header">
        <Link to="/"><img src="/assets/reader/logo.svg" alt="ReadMates" /></Link>
      </header>
      <main className={clubs.length ? "nr-selection" : "nr-quiet"}>
        {clubs.length ? (
          <div className="nr-selection-title">
            <div>
              <span className="eyebrow">{name ? `${name}의 독서모임` : "나의 독서모임"}</span>
              <h1 className="h1">내 클럽</h1>
              <p>{clubSummary(active)}</p>
            </div>
          </div>
        ) : <h1 className="h1">아직 가입한 클럽이 없어요.</h1>}
        {clubs.length === 0 ? (
          <>
            <p>초대를 받았다면 메시지에 담긴 링크를 열어 주세요.</p>
            <Link className="nr-write" to="/">클럽 둘러보기 <i className="nr-icon nr-next" aria-hidden="true" /></Link>
          </>
        ) : (
          <>
            {active.length > 0 && (
              <div className="nr-memberships">
                {active.map((club) => (
                  <Link key={club.membershipId} to={clubEntryPath(club.clubSlug, club.status)}>
                    <ClubBook club={club} />
                    <span>
                      <span className="eyebrow" data-role={club.role}>{club.role === "HOST" ? "호스트" : "멤버"}</span>
                      <strong>{club.clubName}</strong>
                      <ClubMeeting session={club.currentSession} />
                    </span>
                    <i className="nr-icon nr-next" aria-hidden="true" />
                  </Link>
                ))}
              </div>
            )}
            {restricted.length > 0 && (
              <div className="nr-restricted-clubs">
                {restricted.map((club) => (
                  <Link
                    key={club.membershipId}
                    to={clubEntryPath(club.clubSlug, club.status)}
                  >
                    <strong>{club.clubName}</strong>
                    <span>{club.status === "SUSPENDED" ? "활동 정지" : "승인 전 열람"}</span>
                    <i className="nr-icon nr-next" aria-hidden="true" />
                  </Link>
                ))}
              </div>
            )}
          </>
        )}
        <div className="nr-account-options">
          {clubs.length > 0 && <Link to="/">다른 클럽 둘러보기 <i className="nr-icon nr-next" aria-hidden="true" /></Link>}
          {accountActions}
        </div>
      </main>
    </div>
  );
}
