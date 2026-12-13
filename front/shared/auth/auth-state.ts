import { createContext, useContext } from "react";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import type { SessionExpiryCause } from "@/shared/auth/session-expiry";

export type AuthState =
  | { status: "loading" }
  | { status: "ready"; auth: AuthMeResponse }
  | {
      status: "session_expired";
      lastAuth?: AuthMeResponse;
      cause?: SessionExpiryCause;
      episode?: number;
    };

export type AuthActions = {
  markLoggedOut: () => void;
  refreshAuth: () => Promise<void>;
};

export const anonymousAuth: AuthMeResponse = {
  authenticated: false,
  userId: null,
  membershipId: null,
  clubId: null,
  email: null,
  displayName: null,
  accountName: null,
  role: null,
  membershipStatus: null,
  approvalState: "ANONYMOUS",
};

export const AuthContext = createContext<AuthState>({ status: "loading" });
export const AuthActionsContext = createContext<AuthActions>({
  markLoggedOut: () => {},
  refreshAuth: async () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

export function useAuthActions() {
  return useContext(AuthActionsContext);
}

export function clubMembershipStatus(auth: AuthMeResponse | null, clubSlug: string) {
  if (!auth?.authenticated) return null;
  const membership = auth.joinedClubs?.find((club) => club.clubSlug === clubSlug);
  return membership?.status ??
    (auth.currentMembership?.clubSlug === clubSlug ? auth.currentMembership.membershipStatus : null);
}
