import { redirect } from "react-router";
import { readmatesFetch } from "@/shared/api/client";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import { loginPathForReturnTo } from "@/shared/auth/login-return";
import { canUseMemberApp } from "@/shared/auth/member-app-access";

export type ClubScopedLoaderArgs = {
  clubSlug?: string;
  params?: {
    clubSlug?: string;
  };
  request?: Request;
};

export type MemberAppAccess = {
  auth: AuthMeResponse;
  allowed: boolean;
};

export function authMePath(clubSlug?: string) {
  return clubSlug ? `/api/auth/me?clubSlug=${encodeURIComponent(clubSlug)}` : "/api/auth/me";
}

export function scopedAppPath(clubSlug?: string) {
  return clubSlug ? `/clubs/${encodeURIComponent(clubSlug)}/app` : "/app";
}

export function clubSlugFromLoaderArgs(args?: ClubScopedLoaderArgs) {
  return args?.clubSlug ?? args?.params?.clubSlug;
}

export function returnToFromRequest(request?: Request) {
  if (!request) {
    return null;
  }

  const url = new URL(request.url);
  return `${url.pathname}${url.search}${url.hash}`;
}

/** Joins loads that are in flight for the same navigation request and club; settled results are never reused. */
export function createPendingRequestShare<T>() {
  const pendingByRequest = new WeakMap<Request, Map<string | undefined, Promise<T>>>();

  return (args: ClubScopedLoaderArgs | undefined, load: () => Promise<T>): Promise<T> => {
    const request = args?.request;
    if (!request) {
      return load();
    }

    const clubSlug = clubSlugFromLoaderArgs(args);
    const pendingByClub = pendingByRequest.get(request) ?? new Map<string | undefined, Promise<T>>();
    const existing = pendingByClub.get(clubSlug);
    if (existing) {
      return existing;
    }

    const pending = load();
    pendingByClub.set(clubSlug, pending);
    pendingByRequest.set(request, pendingByClub);
    const clear = () => pendingByClub.delete(clubSlug);
    void pending.then(clear, clear);
    return pending;
  };
}

const verifiedAuthByArgs = new WeakMap<ClubScopedLoaderArgs, AuthMeResponse>();

/**
 * Copies loader args for the data loader a guard is about to call, so that loader does not fetch the same auth again.
 * The auth belongs to this exact args object, is consumed by its first check, and still goes through that check's access rules.
 */
export function withVerifiedAuth<Args extends ClubScopedLoaderArgs>(args: Args, auth: AuthMeResponse): Args {
  const verifiedArgs = { ...args };
  if (args.request) {
    verifiedAuthByArgs.set(verifiedArgs, auth);
  }
  return verifiedArgs;
}

export function takeVerifiedAuth(args?: ClubScopedLoaderArgs): AuthMeResponse | undefined {
  if (!args) {
    return undefined;
  }
  const auth = verifiedAuthByArgs.get(args);
  verifiedAuthByArgs.delete(args);
  return auth;
}

const shareMemberAuth = createPendingRequestShare<AuthMeResponse>();

export async function loadMemberAppAuth(args?: ClubScopedLoaderArgs): Promise<MemberAppAccess> {
  const clubSlug = clubSlugFromLoaderArgs(args);
  const auth = takeVerifiedAuth(args)
    ?? await shareMemberAuth(args, () => readmatesFetch<AuthMeResponse>(authMePath(clubSlug), undefined, { clubSlug }));

  if (!auth.authenticated) {
    throw redirect(loginPathForReturnTo(returnToFromRequest(args?.request)));
  }

  return { auth, allowed: canUseMemberApp(auth) };
}
