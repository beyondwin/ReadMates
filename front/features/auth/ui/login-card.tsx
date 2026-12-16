import { clubEntryPath } from "@/shared/routing/scoped-app-link-target";

import { InvitationGuide } from "@/shared/ui/invitation-guide";
import { clubMembershipStatus, useAuth } from "@/shared/auth/auth-state";
import { useState } from "react";
import { MemberStartLink } from "@/shared/ui/member-start-link";

export type DevAccount = {
  label: string;
  email: string;
  defaultRedirectPath?: string;
};

export function LoginCard({
  devAccounts = [],
  browseHref,
  googleLoginHref = "/oauth2/authorization/google",
  googleLoginLabel = "Google로 시작하기",
  initialError = null,
  showDevLogin = false,
  showGoogleLogin = true,
  showExternalBrowserGuidance = false,
  copyStatus = null,
  onCopyLoginUrl,
  onDevLogin,
  requestedReturnTo,
  joinClub,
  joinReturnTo,
  chooseAccount = false,
}: {
  devAccounts?: DevAccount[];
  browseHref?: string;
  googleLoginHref?: string;
  googleLoginLabel?: string;
  initialError?: string | null;
  showDevLogin?: boolean;
  showGoogleLogin?: boolean;
  showExternalBrowserGuidance?: boolean;
  copyStatus?: string | null;
  onCopyLoginUrl?: () => Promise<void>;
  onDevLogin?: (email: string, defaultRedirectPath?: string) => Promise<void>;
  requestedReturnTo?: string | null;
  joinClub?: string;
  joinReturnTo?: string;
  chooseAccount?: boolean;
}) {
  const auth = useAuth();
  const signedIn = auth.status === "ready" && auth.auth.authenticated;
  const status = signedIn && joinClub ? clubMembershipStatus(auth.auth, joinClub) : null;
  const suspendedEntry = joinClub && requestedReturnTo && status === "SUSPENDED" ? clubEntryPath(joinClub, status) : null;
  const alreadyJoined = status === "ACTIVE" || status === "VIEWER" || status === "SUSPENDED";
  const resume = signedIn && !chooseAccount && !initialError && (!requestedReturnTo || !joinClub || alreadyJoined);
  const browseAction = browseHref && (
    <a className="btn btn-ghost btn-lg" href={alreadyJoined ? "/app" : browseHref}>
      {alreadyJoined ? "내 클럽 열기" : signedIn ? "이 클럽 둘러보기" : "게스트로 둘러보기"}
    </a>
  );
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(initialError);

  const loginAsDevAccount = async (account: DevAccount) => {
    setError(null);
    setPendingEmail(account.email);

    try {
      await onDevLogin?.(account.email, account.defaultRedirectPath);
    } catch {
      setError("로컬 테스트 로그인에 실패했습니다. 백엔드 dev 모드를 확인해 주세요.");
      setPendingEmail(null);
    }
  };

  return (
    <section className="surface auth-card auth-card--club">

      <h1 className="h1 editorial">다시 만나 반가워요.</h1>
      <p className="body auth-card__lede">
        {resume && suspendedEntry ? "이 클럽에서의 활동이 정지됐어요."
          : resume ? "참여 중인 클럽에서 읽기를 이어 가세요."
          : signedIn && joinClub ? "이 클럽에 참여할 계정을 확인하세요." : "Google 계정으로 내 클럽을 확인하세요."}
      </p>
      {error ? (
        <p className="small auth-card__error" role="alert">
          {error}
        </p>
      ) : null}
      {resume ? (
        <div className="auth-card__actions auth-card__actions--primary">
          <a className="btn btn-primary btn-lg" href={suspendedEntry ?? requestedReturnTo ?? "/app"}>
            {suspendedEntry ? "멤버십 확인" : requestedReturnTo ? "이어서 보기" : "내 클럽 열기"}
          </a>
        </div>
      ) : !showGoogleLogin ? (
        <aside className="auth-browser-guidance" role="note" aria-label="로컬 Google 로그인 설정 안내">
          <p className="eyebrow">Local development only</p>
          <h2 className="h3 editorial">Google 로그인은 명시적으로 활성화합니다</h2>
          <p className="small auth-browser-guidance__copy">
            Google OAuth 자격 증명을 안전하게 설정한 뒤에만 활성화할 수 있습니다. 지금은 아래 로컬 fixture 계정으로
            확인해 주세요.
          </p>
        </aside>
      ) : showExternalBrowserGuidance ? (
        <aside className="auth-browser-guidance" aria-labelledby="external-browser-guidance-title">
          <p className="eyebrow">카카오톡 브라우저</p>
          <h2 className="h3 editorial" id="external-browser-guidance-title">
            외부 브라우저에서 로그인해 주세요
          </h2>
          <p className="small auth-browser-guidance__copy">
            카카오톡 안의 브라우저에서는 Google 로그인이 제한될 수 있습니다. 카카오톡 메뉴에서 다른 브라우저로 열어 주세요.
          </p>
          <div className="auth-browser-guidance__actions">
            <button className="btn btn-primary btn-lg" type="button" onClick={() => void onCopyLoginUrl?.()}>
              로그인 주소 복사
            </button>
            <details className="nr-login-help">
              <summary>계정 복구</summary>
              <p>가입할 때 사용한 Google 계정으로 로그인하면 기존 기록을 이어서 볼 수 있어요.</p>
            </details>
            {browseAction}
            {joinClub && joinReturnTo ? (
              <MemberStartLink className="btn btn-ghost btn-lg" returnTo={joinReturnTo} clubSlug={joinClub} chooseAccount={chooseAccount}>
                {googleLoginLabel}
              </MemberStartLink>
            ) : <a className="btn btn-ghost btn-lg" href={googleLoginHref}>{googleLoginLabel}</a>}
          </div>
          {copyStatus ? (
            <p className="small auth-browser-guidance__status" role="status" aria-live="polite">
              {copyStatus}
            </p>
          ) : null}
        </aside>
      ) : (
        <div className="auth-card__actions auth-card__actions--primary">
          {joinClub && joinReturnTo ? (
            <MemberStartLink className="btn btn-primary btn-lg" returnTo={joinReturnTo} clubSlug={joinClub} chooseAccount={chooseAccount}>
              {googleLoginLabel}
            </MemberStartLink>
          ) : <a className="btn btn-primary btn-lg" href={googleLoginHref}>{googleLoginLabel}</a>}
          <InvitationGuide>
            <a href="/">클럽 둘러보기</a>
          </InvitationGuide>
          <details className="nr-login-help">
            <summary>계정 복구</summary>
            <p>가입할 때 사용한 Google 계정으로 로그인하면 기존 기록을 이어서 볼 수 있어요.</p>
          </details>
          {browseAction}
        </div>
      )}
      {showDevLogin ? (
        <details aria-label="로컬 개발 전용 로그인" className="auth-dev-panel" open={!showGoogleLogin}>
          <summary>개발 계정으로 로그인</summary>
          <div className="auth-card__actions auth-dev-panel__actions">
            {devAccounts.map((account) => (
              <button
                key={account.email}
                className="btn btn-ghost btn-sm"
                type="button"
                disabled={pendingEmail !== null}
                onClick={() => void loginAsDevAccount(account)}
              >
                {pendingEmail === account.email ? "로그인 중" : account.label}
              </button>
            ))}
          </div>
        </details>
      ) : null}
    </section>
  );
}
