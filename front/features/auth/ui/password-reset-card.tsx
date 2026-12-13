import { useRef } from "react";
import { ReaderIcon } from "@readmates/design-system";
import { Link } from "@/features/auth/ui/auth-link";

export function PasswordResetCard({ token }: { token: string }) {
  void token;
  const guide = useRef<HTMLDialogElement>(null);
  return (
    <main className="nr-quiet nr-recovery">
      <h1>계정을 찾고 있나요?</h1>
      <p>가입할 때 사용한 Google 계정으로 기존 기록을 이어서 볼 수 있어요.</p>
      <button type="button" className="nr-write" aria-haspopup="dialog" onClick={() => guide.current?.showModal()}>
        복구 안내 보기
      </button>
      <Link to="/login" className="nr-quiet-link">로그인으로 <ReaderIcon name="next" size={20} /></Link>
      <dialog ref={guide} className="nr-dialog" aria-labelledby="recovery-title">
        <h2 id="recovery-title">비밀번호 로그인은 종료되었습니다.</h2>
        <p>이 링크로는 비밀번호를 재설정할 수 없어요. 이전에 사용한 Google 계정으로 로그인해 주세요.</p>
        <a className="nr-write" href="/oauth2/authorization/google">Google로 계속하기</a>
        <form method="dialog"><button className="nr-quiet-link">닫기</button></form>
      </dialog>
    </main>
  );
}
