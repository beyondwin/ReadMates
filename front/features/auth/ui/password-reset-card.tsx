import { Link } from "@/features/auth/ui/auth-link";

export function PasswordResetCard({ token }: { token: string }) {
  void token;

  return (
    <main className="auth-shell">
      <div className="container" style={{ maxWidth: 520 }}>
        <Link to="/login" className="btn btn-quiet btn-sm auth-back-link">
          ← 로그인으로
        </Link>
        <div className="surface auth-card auth-card--boundary">
          <div className="row-between auth-card__kicker">
            <div className="eyebrow">로그인 안내</div>
            <span className="badge badge-readonly">안내 전용</span>
          </div>
          <h1 className="h2 editorial auth-card__title">비밀번호 로그인은 종료되었습니다.</h1>
          <p className="body auth-card__lede">
            가입할 때 사용한 Google 계정으로 로그인하면 기존 기록을 이어서 볼 수 있어요.
          </p>
          <div className="auth-card__actions auth-card__actions--primary">
            <a className="btn btn-primary btn-lg" href="/oauth2/authorization/google">
              Google로 계속하기
            </a>
          </div>
          <p className="small auth-card__next-step">이 링크로는 비밀번호를 재설정할 수 없어요.</p>
        </div>
      </div>
    </main>
  );
}
