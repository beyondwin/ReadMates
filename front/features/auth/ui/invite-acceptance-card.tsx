import { useLayoutEffect, useRef } from "react";
import { Link } from "@/features/auth/ui/auth-link";
import type { InvitationPreviewView } from "@/features/auth/model/auth-model";
import { googleInviteHref } from "@/features/auth/model/invite-oauth";
import { formatDateOnlyLabel } from "@/shared/ui/readmates-display";

export type InvitePreviewState = {
  clubSlug: string | null;
  token: string;
  preview: InvitationPreviewView | null;
  error: string | null;
  ended?: boolean;
  retryable?: boolean;
  isLoading: boolean;
};

export default function InviteAcceptanceCard({
  clubSlug,
  token,
  previewState,
  onRetry,
}: {
  clubSlug?: string;
  token: string;
  previewState: InvitePreviewState;
  onRetry: () => void;
}) {
  const currentClubSlug = clubSlug ?? null;
  const isCurrentPreview = previewState.token === token && previewState.clubSlug === currentClubSlug;
  const preview = isCurrentPreview ? previewState.preview : null;
  const error = isCurrentPreview ? previewState.error : null;
  const isLoading = !isCurrentPreview || previewState.isLoading;
  const result = useRef<HTMLHeadingElement>(null);
  const retrying = useRef(false);
  // Layout effect: focus moves with the commit that shows the result, before paint.
  useLayoutEffect(() => {
    if (!retrying.current || isLoading) return;
    retrying.current = false;
    if (document.activeElement === document.body) result.current?.focus();
  }, [isLoading]);

  const slug = clubSlug ?? preview?.clubSlug;
  const about = slug ? `/clubs/${encodeURIComponent(slug)}/about` : "/";

  if (!isLoading && (error || preview?.status === "EXPIRED" || preview?.status === "REVOKED")) {
    const ended = previewState.ended || preview?.status === "EXPIRED" || preview?.status === "REVOKED";
    const retryable = !ended && previewState.retryable;
    return (
      <main className="nr-quiet">
        <h1 ref={result} tabIndex={-1}>{ended ? "이 초대는 끝났어요." : "초대장을 열 수 없어요."}</h1>
        <p role="alert">{ended ? "호스트에게 새 초대장을 요청해 주세요." : error}</p>
        {retryable && <button type="button" className="nr-write" onClick={() => { retrying.current = true; onRetry(); }}>다시 불러오기</button>}
        <Link className={retryable ? "nr-quiet-link" : "nr-write"} to={about}>
          {slug ? "클럽 소개로" : "클럽 둘러보기"} <i className="nr-icon nr-next" aria-hidden="true" />
        </Link>
      </main>
    );
  }

  if (isLoading || !preview) {
    return (
      <main className="nr-quiet nr-invitation" aria-busy="true">
        <div role="status"><h1>초대장을 확인하는 중입니다.</h1></div>
      </main>
    );
  }

  if (preview.status === "ACCEPTED") {
    const login = slug ? "/login?returnTo=" + encodeURIComponent("/clubs/" + encodeURIComponent(slug) + "/app") : "/login";
    return (
      <main className="nr-quiet">
        <h1 ref={result} tabIndex={-1}>이미 사용된 초대입니다.</h1>
        <p>초대를 수락한 계정으로 로그인해 주세요.</p>
        <Link className="nr-write" to={login}>로그인하기</Link>
      </main>
    );
  }

  return (
    <main className="nr-quiet nr-invitation">
      <h1 ref={result} tabIndex={-1}>{preview.clubName}에 초대합니다.</h1>
      <p>{preview.canAccept
        ? "함께 읽고 이야기를 나눠요. 초대받은 Google 계정으로 수락하면 정식 멤버로 참여해요."
        : "지금은 초대를 수락할 수 없어요. 호스트에게 초대장을 확인해 주세요."}</p>
      <p className="nr-invite-account">
        {preview.name && <><strong>{preview.name}</strong> 님 · </>}
        <span>{preview.emailHint || preview.email}</span>
      </p>
      {preview.canAccept && preview.status === "PENDING" && (
        <a className="nr-write" href={googleInviteHref(token, preview)}>
          Google로 초대 수락 <i className="nr-icon nr-next" aria-hidden="true" />
        </a>
      )}
      <Link className="nr-quiet-link" to={about}>
        모임 소개 보기 <i className="nr-icon nr-next" aria-hidden="true" />
      </Link>
      <p className="nr-quiet-help">만료 {formatDateOnlyLabel(preview.expiresAt)}</p>
    </main>
  );
}
