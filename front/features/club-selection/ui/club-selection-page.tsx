import type { ComponentType, ReactNode } from "react";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import { usableJoinedClubs } from "@/features/club-selection/model/club-entry";
import "./club-selection.css";

type ClubSelectionLinkComponent = ComponentType<{ to: string; className?: string; children: ReactNode }>;

export function ClubSelectionPage({
  auth,
  linkComponent: Link,
}: {
  auth: AuthMeResponse;
  linkComponent: ClubSelectionLinkComponent;
}) {
  const clubs = usableJoinedClubs(auth.joinedClubs);
  return (
    <div className="nr-reader">
      <header className="nr-header">
        <img src="/assets/reader/logo.svg" alt="ReadMates" />
        <Link to="/">클럽 둘러보기</Link>
      </header>
      <main className="nr-selection">
        <div className="nr-cat" aria-hidden="true" />
        <p className="eyebrow">{auth.accountName || auth.displayName || "나"}의 독서모임</p>
        <h1 className="h1">{clubs.length ? "클럽을 선택하세요" : "아직 가입한 클럽이 없어요."}</h1>
        {clubs.length === 0 ? (
          <>
            <Link to="/">클럽 둘러보기 →</Link>
            <p>초대 링크를 받았다면 해당 클럽 초대 화면에서 다시 수락해 주세요.</p>
          </>
        ) : (
          <div className="nr-memberships">
            {clubs.map((club) => (
              <Link key={club.membershipId} to={`/clubs/${encodeURIComponent(club.clubSlug)}/app`}>
                <span aria-hidden="true" className="nr-club-art" />
                <span>
                  <span className="eyebrow">{club.role === "HOST" ? "호스트" : "멤버"}</span>
                  <strong>{club.clubName}</strong>
                  <span>
                    {club.status === "SUSPENDED" ? "활동 정지" : club.status === "VIEWER" ? "승인 전 열람" : "활동 중"}
                  </span>
                </span>
                <i className="nr-icon nr-next" aria-hidden="true" />
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
