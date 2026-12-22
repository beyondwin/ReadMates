import { afterEach, describe, expect, it, vi } from "vitest";
import { holdWorkspaceWrites, readmatesApiPath, readmatesFetch, readmatesFetchResponse, readmatesPublicFetchResponse, ReadMatesSessionExpiredError, ReadMatesWritesHeldError, rejectHeldWorkspaceWrites, __resetRedirectGuardForTest } from "@/shared/api/client";
import { isReadmatesApiError } from "@/shared/api/errors";
import { logoutCurrentSession } from "@/shared/auth/session-api";
import { frontendObservability } from "@/shared/observability/frontend-observability";
import { normalizedClubSlug } from "@/shared/security/club-slug";

afterEach(() => {
  __resetRedirectGuardForTest();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.pushState({}, "", "/");
});

describe("holdWorkspaceWrites", () => {
  const releases: Array<(confirmed?: boolean) => void> = [];
  function hold() {
    const release = holdWorkspaceWrites();
    releases.push(release);
    return release;
  }

  afterEach(() => {
    releases.splice(0).forEach((release) => release());
  });

  function stubFetch(status = 204) {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(new Response(null, { status })));
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  /** Starts a write and exposes its outcome without leaving a rejection unhandled. */
  function startWrite(path = "/api/example", init?: RequestInit) {
    const settled = vi.fn();
    const outcome = readmatesFetchResponse(path, { method: "POST", ...init }).then(
      (response) => response.status,
      (error: unknown) => error,
    );
    void outcome.then(settled);
    return { outcome, settled };
  }

  function flush() {
    return new Promise((resolve) => setTimeout(resolve, 0));
  }

  it.each(["POST", "PUT", "PATCH", "DELETE", "post"])("keeps %s waiting and sends it once after confirmation", async (method) => {
    const fetchMock = stubFetch();
    const release = hold();

    const { outcome, settled } = startWrite("/api/sessions/current/rsvp", { method });
    await flush();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(settled).not.toHaveBeenCalled();

    release(true);
    await expect(outcome).resolves.toBe(204);
    release(true);
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each(["POST", "PUT", "PATCH", "DELETE", "post"])("rejects %s before fetch and never replays it", async (method) => {
    const fetchMock = stubFetch();
    const release = hold();

    const rejected = readmatesFetchResponse("/api/sessions/current/rsvp", { method });
    release();
    await expect(rejected).rejects.toBeInstanceOf(ReadMatesWritesHeldError);
    await expect(rejected).rejects.toThrow("요청을 보내지 않았습니다");

    release(true);
    await flush();
    expect(fetchMock).not.toHaveBeenCalled();

    await readmatesFetchResponse("/api/sessions/current/rsvp", { method });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not claim that the account changed when a write is discarded", () => {
    const { message } = new ReadMatesWritesHeldError();
    expect(message).toContain("요청을 보내지 않았습니다");
    expect(message).not.toContain("바뀌");
  });

  it("sends the original request in order even if the page moved to another club", async () => {
    const fetchMock = stubFetch();
    window.history.pushState({}, "", "/clubs/alpha/app/host/sessions/new");
    const release = hold();
    const init: RequestInit = { method: "POST", body: "{\"name\":\"first\"}" };
    const first = readmatesFetchResponse("/api/host/first", init);
    init.body = "{\"name\":\"edited\"}";
    const second = readmatesFetchResponse("/api/host/second", { method: "PUT" });

    window.history.pushState({}, "", "/clubs/beta/app");
    release(true);
    await Promise.all([first, second]);

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "/api/bff/api/host/first?clubSlug=alpha",
      "/api/bff/api/host/second?clubSlug=alpha",
    ]);
    const sent = fetchMock.mock.calls[0]?.[1];
    expect(sent).toMatchObject({ method: "POST", body: "{\"name\":\"first\"}", cache: "no-store" });
    expect((sent?.headers as Headers).get("Content-Type")).toBe("application/json");
    expect((sent?.headers as Headers).get("X-Readmates-Client-Contract")).toBe("v2");
  });

  it("stays held until every holder releases, counting each release once", async () => {
    const fetchMock = stubFetch();
    const releaseFirst = hold();
    const { outcome, settled } = startWrite();
    const releaseSecond = hold();

    releaseFirst(true);
    releaseFirst(true);
    await flush();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(settled).not.toHaveBeenCalled();

    releaseSecond(true);
    await expect(outcome).resolves.toBe(204);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const releaseThird = hold();
    const next = startWrite();
    releaseSecond(true);
    releaseSecond();
    await flush();
    expect(next.settled).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    releaseThird(true);
    await expect(next.outcome).resolves.toBe(204);
  });

  it("discards a write when any overlapping check is not confirmed", async () => {
    const fetchMock = stubFetch();
    const releaseFirst = hold();
    const releaseSecond = hold();
    const { outcome } = startWrite();

    releaseFirst(false);
    await expect(outcome).resolves.toBeInstanceOf(ReadMatesWritesHeldError);

    releaseSecond(true);
    await flush();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects waiting and new writes at once after a failed check, then recovers with a new hold", async () => {
    const fetchMock = stubFetch();
    const releaseFailed = hold();
    const waiting = startWrite("/api/waiting");

    rejectHeldWorkspaceWrites();
    await expect(waiting.outcome).resolves.toBeInstanceOf(ReadMatesWritesHeldError);
    await expect(startWrite("/api/while-failed").outcome).resolves.toBeInstanceOf(ReadMatesWritesHeldError);

    const releaseRetry = hold();
    await expect(startWrite("/api/before-cleanup").outcome).resolves.toBeInstanceOf(ReadMatesWritesHeldError);
    releaseFailed(false);

    const retried = startWrite("/api/retried");
    await flush();
    expect(retried.settled).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();

    releaseRetry(true);
    await expect(retried.outcome).resolves.toBe(204);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(["/api/bff/api/retried"]);
  });

  it("leaves later writes alone when nothing is held", async () => {
    const fetchMock = stubFetch();
    rejectHeldWorkspaceWrites();

    await readmatesFetchResponse("/api/example", { method: "POST" });
    const release = hold();
    const { outcome } = startWrite();
    release(true);

    await expect(outcome).resolves.toBe(204);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not send a write that was aborted while waiting", async () => {
    const fetchMock = stubFetch();
    const release = hold();
    const controller = new AbortController();
    const reason = new Error("left the page");
    const aborted = startWrite("/api/aborted", { signal: controller.signal });
    const kept = startWrite("/api/kept");

    controller.abort(reason);
    await expect(aborted.outcome).resolves.toBe(reason);
    await expect(startWrite("/api/already-aborted", { signal: controller.signal }).outcome).resolves.toBe(reason);

    release(true);
    await expect(kept.outcome).resolves.toBe(204);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(["/api/bff/api/kept"]);
  });

  it("does not let a confirmed write slip past a hold taken right after the release", async () => {
    const fetchMock = stubFetch();
    let releaseNext: ((confirmed?: boolean) => void) | undefined;
    fetchMock.mockImplementationOnce(() => {
      releaseNext = hold();
      return Promise.resolve(new Response(null, { status: 204 }));
    });
    const release = hold();
    const first = startWrite("/api/first");
    const second = startWrite("/api/second");

    release(true);
    await expect(first.outcome).resolves.toBe(204);
    await flush();
    expect(second.settled).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    releaseNext?.(false);
    await expect(second.outcome).resolves.toBeInstanceOf(ReadMatesWritesHeldError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("reports a network failure of a confirmed write without sending it again", async () => {
    const fetchMock = stubFetch();
    const failure = new TypeError("Failed to fetch");
    fetchMock.mockRejectedValueOnce(failure);
    const release = hold();
    const { outcome } = startWrite();

    release(true);
    await expect(outcome).resolves.toBe(failure);
    hold()(true);
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("keeps session recovery for a confirmed write", async () => {
    stubFetch(401);
    const release = hold();
    const causes: string[] = [];
    window.addEventListener("readmates:session-expired", ((event: CustomEvent) => {
      causes.push(event.detail.cause);
    }) as EventListener, { once: true });

    const write = readmatesFetchResponse("/api/example", { method: "POST" }, undefined, { sessionExpiry: "recover-write" });
    release(true);

    await expect(write).rejects.toBeInstanceOf(ReadMatesSessionExpiredError);
    expect(causes).toEqual(["write"]);
  });

  it("keeps reads, public requests, and logout available", async () => {
    const fetchMock = stubFetch();
    hold();

    await readmatesFetchResponse("/api/example");
    await readmatesPublicFetchResponse("/api/public/example", { method: "POST" });
    await logoutCurrentSession();

    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("keeps session recovery for reads", async () => {
    stubFetch(401);
    hold();
    const listener = vi.fn();
    window.addEventListener("readmates:session-expired", listener, { once: true });

    await expect(
      readmatesFetchResponse("/api/example", undefined, undefined, { sessionExpiry: "recover-read" }),
    ).rejects.toBeInstanceOf(ReadMatesSessionExpiredError);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe("readmatesFetchResponse", () => {
  it("normalizes club slugs through the shared BFF helper contract", () => {
    expect(normalizedClubSlug(" Reading-Sai ")).toBe("reading-sai");
    expect(normalizedClubSlug("bad--slug")).toBe("");
    expect(normalizedClubSlug("bad_slug")).toBe("");
    expect(normalizedClubSlug(null)).toBe("");
  });

  it("redirects to login with the exact return target by default when the BFF returns 401", async () => {
    const assignMock = vi.fn();
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 401 }));
    const causes: string[] = [];
    window.addEventListener("readmates:session-expired", ((event: CustomEvent) => {
      causes.push(event.detail.cause);
    }) as EventListener, { once: true });
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("location", {
      assign: assignMock,
      hash: "",
      pathname: "/clubs/reading-sai/app/feedback/session-1",
      search: "?from=email",
    });

    await expect(readmatesFetchResponse("/api/app/me", undefined, { clubSlug: undefined })).rejects.toThrow(
      ReadMatesSessionExpiredError,
    );

    expect(fetch).toHaveBeenCalledWith(
      "/api/bff/api/app/me",
      expect.objectContaining({
        cache: "no-store",
      }),
    );
    const headers = fetchMock.mock.calls[0]?.[1]?.headers;
    expect(headers).toBeInstanceOf(Headers);
    expect((headers as Headers).get("Content-Type")).toBe("application/json");
    expect(assignMock).toHaveBeenCalledWith(
      "/login?returnTo=%2Fclubs%2Freading-sai%2Fapp%2Ffeedback%2Fsession-1%3Ffrom%3Demail",
    );
    expect(causes).toEqual([]);
  });

  it("preserves FormData uploads by leaving Content-Type unset", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    const formData = new FormData();
    formData.append("file", new File(["feedback"], "feedback.md", { type: "text/markdown" }));
    vi.stubGlobal("fetch", fetchMock);

    await readmatesFetchResponse("/api/host/sessions/session-1/feedback-document", {
      method: "POST",
      body: formData,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/bff/api/host/sessions/session-1/feedback-document",
      expect.objectContaining({
        body: formData,
        cache: "no-store",
        method: "POST",
      }),
    );
    const headers = fetchMock.mock.calls[0]?.[1]?.headers;
    expect(headers).toBeInstanceOf(Headers);
    expect((headers as Headers).has("Content-Type")).toBe(false);
    expect((headers as Headers).get("X-Readmates-Client-Contract")).toBe("v2");
  });

  it("declares the v2 client contract only for host mutations", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    await readmatesFetchResponse("/api/host/sessions/session-1", { method: "PATCH" });
    await readmatesFetchResponse("/api/host/sessions/session-1");
    await readmatesFetchResponse("/api/sessions/current/rsvp", { method: "POST" });

    const hostMutationHeaders = fetchMock.mock.calls[0]?.[1]?.headers as Headers;
    const hostReadHeaders = fetchMock.mock.calls[1]?.[1]?.headers as Headers;
    const memberMutationHeaders = fetchMock.mock.calls[2]?.[1]?.headers as Headers;
    expect(hostMutationHeaders.get("X-Readmates-Client-Contract")).toBe("v2");
    expect(hostReadHeaders.get("X-Readmates-Client-Contract")).toBeNull();
    expect(memberMutationHeaders.get("X-Readmates-Client-Contract")).toBeNull();
  });

  it("adds the current scoped app club slug to BFF API requests", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    window.history.pushState({}, "", "/clubs/reading-sai/app/host/sessions/new");

    await readmatesFetchResponse("/api/host/dashboard?draft=true");

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/bff/api/host/dashboard?draft=true&clubSlug=reading-sai",
      expect.objectContaining({ cache: "no-store" }),
    );
  });

  it("does not overwrite an explicit club slug on BFF API requests", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    window.history.pushState({}, "", "/clubs/reading-sai/app");

    await readmatesFetchResponse("/api/auth/me?clubSlug=sample-book-club");

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/bff/api/auth/me?clubSlug=sample-book-club",
      expect.objectContaining({ cache: "no-store" }),
    );
  });

  it("adds an explicit club context to club-scoped auth preview requests", () => {
    expect(
      readmatesApiPath("/api/clubs/reading-sai/invitations/raw-token", {
        clubSlug: "reading-sai",
      }),
    ).toBe("/api/clubs/reading-sai/invitations/raw-token?clubSlug=reading-sai");
  });

  it("does not use browser location fallback when an explicit empty API context is provided", () => {
    window.history.pushState({}, "", "/clubs/reading-sai/app");

    expect(readmatesApiPath("/api/host/dashboard", { clubSlug: undefined })).toBe("/api/host/dashboard");
  });

  it("keeps explicit empty API context through readmatesFetchResponse", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    window.history.pushState({}, "", "/clubs/reading-sai/app");

    await readmatesFetchResponse("/api/host/dashboard", undefined, { clubSlug: undefined });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/bff/api/host/dashboard",
      expect.objectContaining({ cache: "no-store" }),
    );
  });

  it("returns undefined for 204 responses", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(readmatesFetch("/api/app/logout", { method: "POST" })).resolves.toBeUndefined();
  });

  it("throws API errors with parsed server code message and status", async () => {
    const response = new Response(
      JSON.stringify({
        code: "SESSION_NOT_FOUND",
        message: "요청한 모임을 찾을 수 없습니다.",
        status: 404,
      }),
      {
        status: 404,
        statusText: "Not Found",
        headers: { "Content-Type": "application/json" },
      },
    );
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));

    await expect(readmatesFetch("/api/archive/sessions/missing")).rejects.toMatchObject({
      name: "ReadmatesApiError",
      message: "요청한 모임을 찾을 수 없습니다.",
      status: 404,
      code: "SESSION_NOT_FOUND",
      fallback: false,
    });
  });

  it("throws API errors with parsed RFC 7807 problem detail", async () => {
    const response = new Response(
      JSON.stringify({
        type: "/problems/aigen/cost-cap-exceeded",
        title: "Cost cap exceeded",
        status: 429,
        detail: "이번 달 AI 생성 비용 한도를 초과했습니다.",
        code: "COST_CAP_EXCEEDED",
      }),
      {
        status: 429,
        statusText: "Too Many Requests",
        headers: { "Content-Type": "application/problem+json" },
      },
    );
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));

    await expect(readmatesFetch("/api/host/sessions/s1/ai-generate/jobs")).rejects.toMatchObject({
      name: "ReadmatesApiError",
      message: "이번 달 AI 생성 비용 한도를 초과했습니다.",
      status: 429,
      code: "COST_CAP_EXCEEDED",
      fallback: false,
    });
  });

  it("throws API errors with safe fallback body when the response body is empty", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 403 })));

    await expect(readmatesFetch("/api/host/dashboard")).rejects.toMatchObject({
      name: "ReadmatesApiError",
      message: "이 작업을 수행할 권한이 없습니다.",
      status: 403,
      code: "PERMISSION_DENIED",
      fallback: true,
    });
  });

  it("throws API errors with safe fallback body when the response body is malformed", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response("{not-json", {
          status: 500,
          statusText: "Internal Server Error",
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    await expect(readmatesFetch("/api/app/me")).rejects.toMatchObject({
      name: "ReadmatesApiError",
      status: 500,
      code: "INTERNAL_ERROR",
      fallback: true,
    });
  });

  it("records frontend API failure telemetry with safe path grouping", async () => {
    const recordSpy = vi.spyOn(frontendObservability, "record");
    const flushSpy = vi.spyOn(frontendObservability, "flush").mockResolvedValue(undefined);
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ code: "INTERNAL_ERROR", message: "server failed", status: 500 }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(readmatesFetch("/api/host/sessions/session-7?clubSlug=reading-sai")).rejects.toMatchObject({
      code: "INTERNAL_ERROR",
    });

    expect(recordSpy).toHaveBeenCalledWith({
      type: "API_FAILURE",
      routePattern: expect.any(String),
      apiGroup: "host-session",
      statusClass: "5xx",
      errorCode: "INTERNAL_ERROR",
    });
    expect(JSON.stringify(recordSpy.mock.calls)).not.toContain("reading-sai");
    expect(JSON.stringify(recordSpy.mock.calls)).not.toContain("session-7");
    expect(flushSpy).toHaveBeenCalled();
  });

  it("throws API errors with safe fallback body when body status disagrees with HTTP status", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            code: "SESSION_NOT_FOUND",
            message: "요청한 모임을 찾을 수 없습니다.",
            status: 404,
          }),
          {
            status: 500,
            statusText: "Internal Server Error",
            headers: { "Content-Type": "application/json" },
          },
        ),
      ),
    );

    await expect(readmatesFetch("/api/archive/sessions/missing")).rejects.toMatchObject({
      name: "ReadmatesApiError",
      message: "서비스 오류가 발생했습니다.",
      status: 500,
      code: "INTERNAL_ERROR",
      fallback: true,
    });
  });

  it("throws a typed API error while preserving the existing failure message", async () => {
    const response = new Response(JSON.stringify({ message: "failed" }), {
      status: 500,
      statusText: "Internal Server Error",
    });
    const fetchMock = vi.fn().mockResolvedValue(response);
    vi.stubGlobal("fetch", fetchMock);

    try {
      await readmatesFetch("/api/app/me");
      throw new Error("Expected readmatesFetch to reject");
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect(error).toHaveProperty("message", "서비스 오류가 발생했습니다.");
      expect(isReadmatesApiError(error)).toBe(true);

      if (isReadmatesApiError(error)) {
        expect(error.status).toBe(500);
        expect(error.metadata).toMatchObject({
          status: 500,
          statusText: "Internal Server Error",
        });
        expect(error.response).toBe(response);
      }
    }
  });
});
