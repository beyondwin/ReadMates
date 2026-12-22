import { apiErrorFromResponse } from "@/shared/api/errors";
import { parseReadmatesResponse } from "@/shared/api/response";
import { signalSessionExpired } from "@/shared/auth/session-expiry";
import { currentRelativeReturnTo, loginPathForReturnTo } from "@/shared/auth/login-return";
import { recordFrontendApiFailure } from "@/shared/observability/frontend-observability";

export class ReadMatesSessionExpiredError extends Error {
  constructor() {
    super("ReadMatesSessionExpiredError");
    this.name = "ReadMatesSessionExpiredError";
  }
}

export class ReadMatesWritesHeldError extends Error {
  constructor() {
    super("로그인 상태와 권한을 확인하지 못해 요청을 보내지 않았습니다. 확인 후 다시 시도해 주세요.");
    this.name = "ReadMatesWritesHeldError";
  }
}

type WriteHold = { rejected: boolean };
type WaitingWrite = { send: () => void; discard: (reason: unknown) => void };

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const writeHolds = new Set<WriteHold>();
const waitingWrites = new Set<WaitingWrite>();

function discardWaitingWrites() {
  for (const write of [...waitingWrites]) write.discard(new ReadMatesWritesHeldError());
}

/**
 * Keeps writes from readmatesFetchResponse waiting while access is being checked.
 * They are sent once every holder has released with `true`; any other release discards them for good.
 */
export function holdWorkspaceWrites(): (confirmed?: boolean) => void {
  const hold: WriteHold = { rejected: false };
  writeHolds.add(hold);
  return (confirmed = false) => {
    if (!writeHolds.delete(hold)) return;
    if (!confirmed) {
      discardWaitingWrites();
      return;
    }
    // Sent synchronously, so a hold taken in the meantime still stops the remaining writes.
    for (const write of waitingWrites) {
      if (writeHolds.size > 0) return;
      write.send();
    }
  };
}

/** Discards waiting writes and rejects new ones until the holds active now are released. */
export function rejectHeldWorkspaceWrites(): void {
  for (const hold of writeHolds) hold.rejected = true;
  discardWaitingWrites();
}

function sendWhenConfirmed(send: () => Promise<Response>, signal?: AbortSignal | null): Promise<Response> {
  if (writeHolds.size === 0) return send();

  return new Promise((resolve, reject) => {
    const settle = () => {
      waitingWrites.delete(write);
      signal?.removeEventListener("abort", onAbort);
    };
    const write: WaitingWrite = {
      send: () => {
        settle();
        resolve(send());
      },
      discard: (reason) => {
        settle();
        reject(reason);
      },
    };
    const onAbort = () => write.discard(signal?.reason);

    if (signal?.aborted) {
      onAbort();
    } else if ([...writeHolds].some((hold) => hold.rejected)) {
      write.discard(new ReadMatesWritesHeldError());
    } else {
      waitingWrites.add(write);
      signal?.addEventListener("abort", onAbort, { once: true });
    }
  });
}

let lastLoginRedirectAt = 0;
const REDIRECT_COOL_OFF_MS = 1500;
const HOST_WRITE_CLIENT_CONTRACT_HEADER = "X-Readmates-Client-Contract";
const HOST_WRITE_CLIENT_CONTRACT = "v2";

export function __resetRedirectGuardForTest() {
  lastLoginRedirectAt = 0;
}

export type ReadmatesApiContext = {
  clubSlug?: string;
};

export type ReadmatesRequestPolicy = {
  sessionExpiry: "recover-read" | "recover-write";
};

export const RECOVER_READ_SESSION_EXPIRY = {
  sessionExpiry: "recover-read",
} as const satisfies ReadmatesRequestPolicy;

export const RECOVER_WRITE_SESSION_EXPIRY = {
  sessionExpiry: "recover-write",
} as const satisfies ReadmatesRequestPolicy;

function currentAppClubSlug() {
  if (typeof globalThis.location?.pathname !== "string") {
    return null;
  }

  const match = /^\/clubs\/([^/]+)\/app(?:\/|$)/.exec(globalThis.location.pathname);
  return match?.[1] ?? null;
}

export function readmatesApiPath(path: string, context?: ReadmatesApiContext) {
  const clubSlug =
    context && Object.prototype.hasOwnProperty.call(context, "clubSlug")
      ? context.clubSlug
      : currentAppClubSlug();
  if (!clubSlug || !path.startsWith("/api/")) {
    return path;
  }

  const url = new URL(path, "https://readmates.local");
  if (!url.searchParams.has("clubSlug")) {
    url.searchParams.set("clubSlug", clubSlug);
  }

  return `${url.pathname}${url.search}${url.hash}`;
}

export async function readmatesFetchResponse(
  path: string,
  init?: RequestInit,
  context?: ReadmatesApiContext,
  policy?: ReadmatesRequestPolicy,
): Promise<Response> {
  const headers = new Headers(init?.headers);
  const bodyIsFormData = typeof FormData !== "undefined" && init?.body instanceof FormData;
  const method = init?.method?.toUpperCase() ?? "GET";

  if (!headers.has("Content-Type") && !bodyIsFormData) {
    headers.set("Content-Type", "application/json");
  }

  if (MUTATING_METHODS.has(method) && path.startsWith("/api/host/")) {
    headers.set(HOST_WRITE_CLIENT_CONTRACT_HEADER, HOST_WRITE_CLIENT_CONTRACT);
  } else {
    headers.delete(HOST_WRITE_CLIENT_CONTRACT_HEADER);
  }

  // Fixed before any wait: the page may move to another club while the write is held.
  const url = `/api/bff${readmatesApiPath(path, context)}`;
  const request: RequestInit = { ...init, headers, cache: "no-store" };
  const send = () => fetch(url, request);
  const response = await (MUTATING_METHODS.has(method) ? sendWhenConfirmed(send, init?.signal) : send());

  if (response.status === 401) {
    if (policy?.sessionExpiry) {
      signalSessionExpired(policy.sessionExpiry === "recover-write" ? "write" : "read");
    } else {
      const now = Date.now();
      const inCoolOff = now - lastLoginRedirectAt < REDIRECT_COOL_OFF_MS;
      if (typeof window !== "undefined" && !inCoolOff) {
        lastLoginRedirectAt = now;
        window.location.assign(loginPathForReturnTo(currentRelativeReturnTo()));
      }
    }
    throw new ReadMatesSessionExpiredError();
  }

  return response;
}

export async function readmatesFetch<T>(
  path: string,
  init?: RequestInit,
  context?: ReadmatesApiContext,
  policy?: ReadmatesRequestPolicy,
): Promise<T> {
  const response = await readmatesFetchResponse(path, init, context, policy);

  if (!response.ok) {
    const error = await apiErrorFromResponse(response);
    recordFrontendApiFailure({ path, status: error.status, errorCode: error.code });
    throw error;
  }

  return parseReadmatesResponse<T>(response);
}

/**
 * Fetches an anonymous-safe endpoint without treating a 401 as a session-expiry
 * redirect. Public callers must provide their own path context explicitly.
 */
export async function readmatesPublicFetchResponse(path: string, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers);
  const bodyIsFormData = typeof FormData !== "undefined" && init?.body instanceof FormData;

  if (!headers.has("Content-Type") && !bodyIsFormData) {
    headers.set("Content-Type", "application/json");
  }

  return fetch(`/api/bff${readmatesApiPath(path, { clubSlug: undefined })}`, {
    ...init,
    headers,
    cache: "no-store",
  });
}

export async function readmatesPublicFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await readmatesPublicFetchResponse(path, init);

  if (!response.ok) {
    const error = await apiErrorFromResponse(response);
    recordFrontendApiFailure({ path, status: error.status, errorCode: error.code });
    throw error;
  }

  return parseReadmatesResponse<T>(response);
}
