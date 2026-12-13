import { type GuestLockKind } from "../model/guest-lock-copy";
import type { ComponentType, ReactNode } from "react";
import { loginPathForReturnTo } from "@/shared/auth/login-return";

type GuestLinkProps = {
  to: string;
  className?: string;
  children: ReactNode;
};

export type { GuestLockKind } from "../model/guest-lock-copy";

export function GuestLockedPage({
  kind,
  returnTo,
  LinkComponent,
}: {
  kind: GuestLockKind;
  returnTo: string;
  LinkComponent: ComponentType<GuestLinkProps>;
}) {
  const feedback = kind === "feedback";
  const base = returnTo.match(/^\/clubs\/[^/]+\/app/)?.[0] ?? "/app";
  return (
    <main className={feedback ? "rm-guest-route container" : "nr-quiet"} aria-labelledby="guest-lock-title">
      <section className={feedback ? "surface rm-guest-lock" : undefined}>
        {feedback && <p className="eyebrow">게스트 미리보기</p>}
        <h1 id="guest-lock-title" className="h1">{feedback ? "모임 피드백" : "멤버에게만 열려 있어요."}</h1>
        <p className="body">{feedback ? "피드백 문서는 정식 멤버에게만 열립니다." : "참여 승인이 필요합니다."}</p>
        <LinkComponent className="nr-write" to={loginPathForReturnTo(returnTo)}>
          멤버로 시작 <i className="nr-icon nr-next" aria-hidden="true" />
        </LinkComponent>
        {feedback && <LinkComponent className="nr-return-records" to={base + "/archive"}>
          모임 기록 보기 <i className="nr-icon nr-next" aria-hidden="true" />
        </LinkComponent>}
      </section>
    </main>
  );
}
