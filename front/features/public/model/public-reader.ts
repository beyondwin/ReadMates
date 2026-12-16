import { clubEntryPath } from "@/shared/routing/scoped-app-link-target";
import { clubMembershipStatus, useAuth } from "@/shared/auth/auth-state";
import { publicClubAppEntry } from "./public-paths";

export function usePublicReader(publicBasePath: string) {
  const state = useAuth();
  const auth = state.status === "ready" && state.auth.authenticated ? state.auth : null;
  const { clubSlug } = publicClubAppEntry(publicBasePath);
  const status = clubMembershipStatus(auth, clubSlug);
  const label = status === "ACTIVE" ? "모임으로 가기"
    : status === "VIEWER" ? "승인 전 둘러보기"
    : status === "SUSPENDED" ? "멤버십 확인" : "게스트로 둘러보기";
  return {
    appHref: clubEntryPath(clubSlug, status),
    clubSlug,
    label,
    signedIn: Boolean(auth),
    status,
  };
}
