import "./guest-preview.css";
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
  const url = new URL(returnTo, "https://example.com");
  const path = url.pathname.slice(base.length);
  const session = /^\/feedback\/([a-zA-Z0-9-]+)$/.exec(path)?.[1];
  const [title, body] = feedback ? ["모임 피드백", "피드백 문서는 정식 멤버에게만 열립니다."]
    : path === "/me/reflections" ? ["대화의 변화", "정식 멤버는 두 모임에서 한 말을 다시 읽고 나만의 회고를 쓸 수 있어요."]
    : path === "/me/reading" && url.searchParams.get("view") === "books"
      ? ["책으로 보기", "정식 멤버는 책마다 남긴 질문과 밑줄, 한줄평과 서평을 모아 볼 수 있어요."]
    : path === "/me/reading" ? url.searchParams.get("view") === "year"
      ? ["연간 결산", "함께 읽은 책과 내가 남긴 글을 해마다 모아 봐요."]
      : ["내 밑줄", "내 밑줄은 나만 볼 수 있어요. 로그인하고 마음에 남은 문장을 적어 보세요."]
    : path === "/notifications/settings" ? ["알림 설정", "로그인한 뒤 모임 소식을 받을 방법을 정할 수 있어요."]
    : kind === "notifications" ? ["받은 알림", "받은 알림은 로그인 후 확인할 수 있어요."]
    : kind === "settings" ? ["계정 설정", "로그인한 뒤 내 계정과 모임 설정을 확인해 주세요."]
    : ["멤버에게만 열려 있어요.", "참여 승인이 필요합니다."];
  return (
    <main className={feedback ? "rm-guest-route container" : "nr-quiet"} aria-labelledby="guest-lock-title">
      <section className={feedback ? "surface rm-guest-lock" : undefined}>
        {feedback && <p className="eyebrow">게스트 미리보기</p>}
        <h1 id="guest-lock-title" className="h1">{title}</h1>
        <p className="body">{body}</p>
        <LinkComponent className="nr-write" to={loginPathForReturnTo(returnTo)}>
          {feedback ? "멤버로 시작" : "로그인하기"} <i className="nr-icon nr-next" aria-hidden="true" />
        </LinkComponent>
        {feedback && <LinkComponent className="nr-return-records" to={session ? base + "/sessions/" + session : base + "/archive"}>
          {session ? "이 모임 기록으로" : "모임 기록 보기"} <i className="nr-icon nr-next" aria-hidden="true" />
        </LinkComponent>}
      </section>
    </main>
  );
}
