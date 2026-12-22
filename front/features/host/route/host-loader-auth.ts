import { redirect } from "react-router";
import { readmatesFetch, readmatesPublicFetch } from "@/shared/api/client";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import { loginPathForReturnTo } from "@/shared/auth/login-return";
import { canUseHostApp } from "@/shared/auth/member-app-access";
import {
  authMePath,
  clubSlugFromLoaderArgs,
  createPendingRequestShare,
  returnToFromRequest,
  scopedAppPath,
  takeVerifiedAuth,
  withVerifiedAuth,
  type ClubScopedLoaderArgs,
} from "@/shared/auth/member-app-loader";

const shareHostAuth = createPendingRequestShare<AuthMeResponse>();

function fetchHostAuth(clubSlug?: string) {
  return clubSlug
    ? readmatesPublicFetch<AuthMeResponse>(authMePath(clubSlug))
    : readmatesFetch<AuthMeResponse>(authMePath(clubSlug), undefined, { clubSlug });
}

export async function requireHostLoaderAuth(args?: ClubScopedLoaderArgs): Promise<AuthMeResponse> {
  const clubSlug = clubSlugFromLoaderArgs(args);
  const auth = takeVerifiedAuth(args) ?? await shareHostAuth(args, () => fetchHostAuth(clubSlug));

  if (!clubSlug && !auth.authenticated) {
    throw redirect(loginPathForReturnTo(returnToFromRequest(args?.request)));
  }

  if (!canUseHostApp(auth)) {
    throw redirect(scopedAppPath(clubSlug));
  }

  return auth;
}

/** Requires host access, then returns the args to pass on to the data loader behind this guard. */
export async function authorizeHostLoaderArgs<Args extends ClubScopedLoaderArgs>(args: Args): Promise<Args> {
  return withVerifiedAuth(args, await requireHostLoaderAuth(args));
}
