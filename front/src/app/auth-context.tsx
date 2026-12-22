import { useCallback, useEffect, useMemo, useRef, useState, type PropsWithChildren } from "react";
import { isReadmatesApiError } from "@/shared/api/errors";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import {
  READMATES_SESSION_EXPIRED_EVENT,
  sessionExpiryCause,
} from "@/shared/auth/session-expiry";
import { purgeAigenDrafts } from "@/features/host/aigen/storage/aigen-draft-storage";
import { anonymousAuth, AuthActionsContext, AuthContext, type AuthState } from "@/src/app/auth-state";

type FetchAuthMeOutcome =
  | { kind: "ok"; auth: AuthMeResponse }
  | { kind: "expired" }
  | { kind: "error" };

async function fetchAuthMeOutcome(): Promise<FetchAuthMeOutcome> {
  try {
    const response = await fetch("/api/bff/api/auth/me", { cache: "no-store" });
    if (response.status === 401) return { kind: "expired" };
    if (!response.ok) return { kind: "error" };
    return { kind: "ok", auth: (await response.json()) as AuthMeResponse };
  } catch {
    return { kind: "error" };
  }
}

/** fetch rejects with a TypeError when the network fails. */
function isTemporaryFailure(error: unknown) {
  return isReadmatesApiError(error) ? error.status >= 500 : error instanceof TypeError;
}

/**
 * The provider never repeats its first check, so sharing a temporary failure with the router would leave it anonymous
 * after the page recovers. It checks once more by itself. The router keeps its own error.
 */
async function initialAuthOutcome(
  read: Promise<AuthMeResponse>,
  isCurrent: () => boolean,
): Promise<FetchAuthMeOutcome> {
  try {
    return { kind: "ok", auth: await read };
  } catch (error) {
    return isTemporaryFailure(error) && isCurrent() ? fetchAuthMeOutcome() : { kind: "error" };
  }
}

type AuthProviderProps = PropsWithChildren<{
  /** Returns the account read that the router already started for the first page, at most once. */
  takeInitialAuth?: () => Promise<AuthMeResponse> | undefined;
}>;

export function AuthProvider({ children, takeInitialAuth }: AuthProviderProps) {
  const [state, setState] = useState<AuthState>({ status: "loading" });
  const latestAuthRequestId = useRef(0);
  const latestExpiryEpisode = useRef(0);
  const account = useRef<string | null>(null);

  useEffect(() => {
    if (state.status !== "ready") return;
    const nextAccount = state.auth.userId;
    if (account.current && account.current !== nextAccount) purgeAigenDrafts(null);
    account.current = nextAccount;
  }, [state]);

  useEffect(() => {
    let cancelled = false;
    const requestId = latestAuthRequestId.current + 1;
    latestAuthRequestId.current = requestId;

    const isCurrent = () => !cancelled && latestAuthRequestId.current === requestId;

    const initialAuth = takeInitialAuth?.();
    (initialAuth ? initialAuthOutcome(initialAuth, isCurrent) : fetchAuthMeOutcome()).then((outcome) => {
      if (isCurrent()) {
        if (outcome.kind === "ok") {
          setState({ status: "ready", auth: outcome.auth });
        } else if (outcome.kind === "expired") {
          setState({ status: "ready", auth: anonymousAuth });
        } else {
          setState({ status: "ready", auth: anonymousAuth });
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [takeInitialAuth]);

  useEffect(() => {
    const onSessionExpired = (event: Event) => {
      const cause = sessionExpiryCause(event);
      if (!cause) {
        return;
      }

      latestAuthRequestId.current += 1;
      latestExpiryEpisode.current += 1;
      const episode = latestExpiryEpisode.current;
      setState((previous) => ({
        status: "session_expired",
        episode,
        cause:
          previous.status === "session_expired" && previous.cause === "write"
            ? "write"
            : cause,
        lastAuth:
          previous.status === "ready"
            ? previous.auth
            : previous.status === "session_expired"
              ? previous.lastAuth
              : undefined,
      }));
    };

    globalThis.addEventListener(READMATES_SESSION_EXPIRED_EVENT, onSessionExpired);
    return () => globalThis.removeEventListener(READMATES_SESSION_EXPIRED_EVENT, onSessionExpired);
  }, []);

  const markLoggedOut = useCallback(() => {
    latestAuthRequestId.current += 1;
    setState({ status: "ready", auth: anonymousAuth });
  }, []);

  const refreshAuth = useCallback(async () => {
    const requestId = latestAuthRequestId.current + 1;
    latestAuthRequestId.current = requestId;

    const outcome = await fetchAuthMeOutcome();
    if (latestAuthRequestId.current === requestId) {
      if (outcome.kind === "ok") {
        setState((prev) =>
          prev.status === "session_expired"
          && prev.cause === "write"
          && !outcome.auth.authenticated
            ? prev
            : { status: "ready", auth: outcome.auth },
        );
      } else if (outcome.kind === "expired") {
        latestExpiryEpisode.current += 1;
        const episode = latestExpiryEpisode.current;
        setState((prev) => ({
          ...(prev.status === "session_expired"
            ? prev
            : prev.status === "ready" && prev.auth.authenticated
              ? {
                  status: "session_expired" as const,
                  cause: "read" as const,
                  episode,
                  lastAuth: prev.auth,
                }
              : { status: "ready" as const, auth: anonymousAuth }),
        }));
      } else {
        setState((prev) =>
          prev.status === "session_expired"
            ? prev
            : { status: "ready", auth: anonymousAuth },
        );
      }
    }
  }, []);

  const actions = useMemo(
    () => ({
      markLoggedOut,
      refreshAuth,
    }),
    [markLoggedOut, refreshAuth],
  );

  return (
    <AuthActionsContext.Provider value={actions}>
      <AuthContext.Provider value={state}>{children}</AuthContext.Provider>
    </AuthActionsContext.Provider>
  );
}
