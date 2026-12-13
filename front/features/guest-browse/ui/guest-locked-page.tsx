import { lockCopy, type GuestLockKind } from "../model/guest-lock-copy";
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
  const copy = lockCopy[kind];

  return (
    <main className="rm-guest-route container" aria-labelledby="guest-lock-title">
      <section className="surface rm-guest-lock" role="status" aria-live="polite">
        <p className="eyebrow">{kind === "feedback" ? "모임 피드백" : "멤버십 안내"}</p>
        <h1 id="guest-lock-title" className="h1 editorial">
          {copy.title}
        </h1>
        <p className="body">{copy.description}</p>
        <LinkComponent className="btn btn-primary rm-guest-lock__action" to={loginPathForReturnTo(returnTo)}>
          멤버로 시작
        </LinkComponent>
      </section>
    </main>
  );
}
