import { afterEach, describe, expect, it, vi } from "vitest";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import { authorizeHostLoaderArgs, requireHostLoaderAuth } from "./host-loader-auth";

const hostAuth: AuthMeResponse = {
  authenticated: true,
  userId: "user-host",
  membershipId: "membership-host",
  clubId: "club-alpha",
  accountName: "Host",
  email: "host@example.test",
  displayName: "Host",
  role: "HOST",
  membershipStatus: "ACTIVE",
  approvalState: "ACTIVE",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("requireHostLoaderAuth", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shares scoped host authorization for concurrent loaders on the same request", async () => {
    const fetchMock = vi.fn(() => Promise.resolve(jsonResponse(hostAuth)));
    vi.stubGlobal("fetch", fetchMock);
    const request = new Request("https://readmates.local/clubs/alpha/app/host");
    const args = { params: { clubSlug: "alpha" }, request };

    const [parent, child, nested] = await Promise.all([
      requireHostLoaderAuth(args),
      requireHostLoaderAuth(args),
      requireHostLoaderAuth(args),
    ]);

    expect(parent).toBe(child);
    expect(child).toBe(nested);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("clears a failed scoped authorization attempt so the same request can retry", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse({ code: "TEMPORARY" }, 500)).mockResolvedValueOnce(jsonResponse(hostAuth));
    vi.stubGlobal("fetch", fetchMock);
    const request = new Request("https://readmates.local/clubs/alpha/app/host");
    const args = { params: { clubSlug: "alpha" }, request };

    const [first, second] = await Promise.allSettled([requireHostLoaderAuth(args), requireHostLoaderAuth(args)]);

    expect(first.status).toBe("rejected");
    expect(second.status).toBe("rejected");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await expect(requireHostLoaderAuth(args)).resolves.toEqual(hostAuth);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("keeps unscoped host authorization requests independent", async () => {
    const fetchMock = vi.fn(() => Promise.resolve(jsonResponse(hostAuth)));
    vi.stubGlobal("fetch", fetchMock);

    await Promise.all([requireHostLoaderAuth(), requireHostLoaderAuth()]);

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("shares unscoped authorization only within one navigation request", async () => {
    const fetchMock = vi.fn(() => Promise.resolve(jsonResponse(hostAuth)));
    vi.stubGlobal("fetch", fetchMock);
    const request = new Request("https://readmates.local/app/host");

    await Promise.all([requireHostLoaderAuth({ params: {}, request }), requireHostLoaderAuth({ params: {}, request })]);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await requireHostLoaderAuth({ params: {}, request });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("never shares a pending authorization with another club or another request", async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) =>
      Promise.resolve(jsonResponse(String(input).endsWith("clubSlug=alpha") ? hostAuth : { ...hostAuth, role: "MEMBER" })),
    );
    vi.stubGlobal("fetch", fetchMock);
    const request = new Request("https://readmates.local/clubs/alpha/app/host");

    const [alpha, beta, otherRequest] = await Promise.allSettled([
      requireHostLoaderAuth({ params: { clubSlug: "alpha" }, request }),
      requireHostLoaderAuth({ params: { clubSlug: "beta" }, request }),
      requireHostLoaderAuth({ params: { clubSlug: "alpha" }, request: new Request(request.url) }),
    ]);

    expect(alpha.status).toBe("fulfilled");
    expect(otherRequest.status).toBe("fulfilled");
    expect(beta.status).toBe("rejected");
    expect(((beta as PromiseRejectedResult).reason as Response).headers.get("Location")).toBe("/clubs/beta/app");
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("re-authenticates after a completed check so a host downgrade redirects", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(hostAuth))
      .mockResolvedValueOnce(jsonResponse({ ...hostAuth, role: "MEMBER" }));
    vi.stubGlobal("fetch", fetchMock);
    const args = {
      params: { clubSlug: "alpha" },
      request: new Request("https://readmates.local/clubs/alpha/app/host"),
    };

    await expect(requireHostLoaderAuth(args)).resolves.toEqual(hostAuth);
    await expect(requireHostLoaderAuth(args)).rejects.toMatchObject({ status: 302 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("authorizeHostLoaderArgs", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("hands one completed authorization to the data loader without a second auth request", async () => {
    const fetchMock = vi.fn(() => Promise.resolve(jsonResponse(hostAuth)));
    vi.stubGlobal("fetch", fetchMock);
    const args = {
      params: { clubSlug: "alpha" },
      request: new Request("https://readmates.local/clubs/alpha/app/host"),
    };

    const authorizedArgs = await authorizeHostLoaderArgs(args);
    await expect(requireHostLoaderAuth(authorizedArgs)).resolves.toEqual(hostAuth);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await requireHostLoaderAuth(authorizedArgs);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await requireHostLoaderAuth(args);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("does not carry an authorization over to args for another club", async () => {
    const fetchMock = vi.fn(() => Promise.resolve(jsonResponse(hostAuth)));
    vi.stubGlobal("fetch", fetchMock);
    const authorizedArgs = await authorizeHostLoaderArgs({
      params: { clubSlug: "alpha" },
      request: new Request("https://readmates.local/clubs/alpha/app/host"),
    });

    await requireHostLoaderAuth({ ...authorizedArgs, params: { clubSlug: "beta" } });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenLastCalledWith("/api/bff/api/auth/me?clubSlug=beta", expect.anything());
  });

  it("rejects a non-host before producing authorized args", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(jsonResponse({ ...hostAuth, role: "MEMBER" }))));

    await expect(
      authorizeHostLoaderArgs({
        params: { clubSlug: "alpha" },
        request: new Request("https://readmates.local/clubs/alpha/app/host"),
      }),
    ).rejects.toMatchObject({ status: 302 });
  });
});
