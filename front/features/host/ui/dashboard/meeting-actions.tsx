import { ReaderAction } from "@readmates/design-system";
import type { ReadmatesReturnState } from "@/shared/routing/readmates-route-state";
import type { HostDashboardLinkComponent } from "./types";

export function MeetingActions({
  sessionId,
  LinkComponent,
  state,
}: {
  sessionId: string;
  LinkComponent: HostDashboardLinkComponent;
  state: ReadmatesReturnState;
}) {
  const base = "/app/host/sessions/" + encodeURIComponent(sessionId);
  return (
    <nav className="nr-host-steps" aria-label="이번 모임 운영">
      <section>
        <h2>
          모임 전 <LinkComponent to="/app/host/invitations">초대장 관리 →</LinkComponent>
        </h2>
        <LinkComponent to="/app/host/members">
          <ReaderAction>멤버 관리</ReaderAction>
        </LinkComponent>
        <LinkComponent to="/app/host/notifications">
          <ReaderAction detail="작성하기">모임 공지</ReaderAction>
        </LinkComponent>
      </section>
      <section>
        <h2>진행과 마감</h2>
        <LinkComponent to={base + "/edit?section=attendance"} state={state}>
          <ReaderAction>출석 확인</ReaderAction>
        </LinkComponent>
        <LinkComponent to={base + "/edit?section=records&source=ai"} state={state}>
          <ReaderAction>기록과 AI 피드백</ReaderAction>
        </LinkComponent>
        <LinkComponent to={base + "/closing"} state={state}>
          <ReaderAction detail="검토하기">마감과 공개</ReaderAction>
        </LinkComponent>
        <LinkComponent to="/app/host/sessions">
          <ReaderAction detail="회차 관리">다음 모임</ReaderAction>
        </LinkComponent>
      </section>
    </nav>
  );
}
