import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InviteAcceptanceRouteContent } from "@/features/auth/route/invite-route";
import { googleInviteHref } from "@/features/auth/model/invite-oauth";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const pendingPreview = {
  clubName: "읽는사이",
  clubSlug: "reading-sai",
  canonicalPath: "/clubs/reading-sai/invite/raw-token",
  email: "member@example.com",
  name: "새멤버",
  emailHint: "me****@example.com",
  status: "PENDING" as const,
  expiresAt: "2026-05-20T12:00:00Z",
  canAccept: true,
};

describe("InviteAcceptanceRouteContent", () => {
  it("shows pending invitation details after the legacy password endpoint is gone", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse({
        clubName: "읽는사이",
        clubSlug: "reading-sai",
        canonicalPath: "/clubs/reading-sai/invite/raw-token",
        email: "member@example.com",
        name: "새멤버",
        emailHint: "me****@example.com",
        status: "PENDING",
        expiresAt: "2026-05-20T12:00:00Z",
        canAccept: true,
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<InviteAcceptanceRouteContent token="raw-token" />);

    expect(await screen.findByText("me****@example.com")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "읽는사이에 초대합니다." })).toBeVisible();
    expect(screen.getByText("새멤버")).toBeVisible();
    expect(screen.getByRole("link", { name: "모임 소개 보기" })).toHaveAttribute("href", "/clubs/reading-sai/about");
    expect(screen.queryByText("member@example.com")).toBeNull();
    expect(screen.getByText("만료 2026.05.20")).toBeVisible();
    expect(screen.getByText(/초대받은 Google 계정/)).toBeVisible();
    expect(screen.getByRole("link", { name: "Google로 초대 수락" })).toHaveAttribute(
      "href",
      `/oauth2/authorization/google?inviteToken=raw-token&returnTo=${encodeURIComponent("/clubs/reading-sai/invite/raw-token")}`,
    );
    expect(screen.queryByLabelText("비밀번호")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("비밀번호 확인")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "초대 수락" })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("loads invitation previews from the token prop", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse({
        clubName: "읽는사이",
        clubSlug: "reading-sai",
        canonicalPath: "/clubs/reading-sai/invite/raw-token",
        email: "member@example.com",
        name: "새멤버",
        emailHint: "me****@example.com",
        status: "PENDING",
        expiresAt: "2026-05-20T12:00:00Z",
        canAccept: true,
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<InviteAcceptanceRouteContent token="raw-token" />);

    expect(await screen.findByText("me****@example.com")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Google로 초대 수락" })).toHaveAttribute(
      "href",
      `/oauth2/authorization/google?inviteToken=raw-token&returnTo=${encodeURIComponent("/clubs/reading-sai/invite/raw-token")}`,
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("loads club-scoped invitation previews from the route slug", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse({
        clubName: "읽는사이",
        clubSlug: "reading-sai",
        canonicalPath: "/clubs/reading-sai/invite/raw-token",
        email: "member@example.com",
        name: "새멤버",
        emailHint: "me****@example.com",
        status: "PENDING",
        expiresAt: "2026-05-20T12:00:00Z",
        canAccept: true,
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<InviteAcceptanceRouteContent clubSlug="reading-sai" token="raw-token" />);

    expect(await screen.findByText("me****@example.com")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/bff/api/clubs/reading-sai/invitations/raw-token",
      expect.objectContaining({ cache: "no-store" }),
    );
    expect(screen.getByRole("link", { name: "Google로 초대 수락" })).toHaveAttribute(
      "href",
      `/oauth2/authorization/google?inviteToken=raw-token&returnTo=${encodeURIComponent("/clubs/reading-sai/invite/raw-token")}`,
    );
  });

  it("keeps invitation preview 401 responses in the invite flow instead of redirecting", async () => {
    const assignMock = vi.fn();
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(null, { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("location", {
      assign: assignMock,
      hash: "",
      pathname: "/clubs/reading-sai/invite/raw-token",
      search: "",
    });

    render(<InviteAcceptanceRouteContent clubSlug="reading-sai" token="raw-token" />);

    expect(await screen.findByRole("alert")).toHaveTextContent("초대 링크를 찾을 수 없습니다.");
    expect(assignMock).not.toHaveBeenCalled();
  });

  it.each([429, 503, "offline"])("retries the same invitation after %s", async (reason) => {
    const request = vi.fn();
    if (reason === "offline") request.mockRejectedValueOnce(new TypeError("offline"));
    else request.mockResolvedValueOnce(jsonResponse({}, Number(reason)));
    request.mockResolvedValueOnce(jsonResponse(pendingPreview));
    vi.stubGlobal("fetch", request);
    render(<InviteAcceptanceRouteContent token="preview" clubSlug="reading-sai" />);
    const retry = await screen.findByRole("button", { name: "다시 불러오기" });
    expect(screen.queryByRole("link", { name: "Google로 초대 수락" })).toBeNull();
    retry.focus();
    fireEvent.click(retry);
    expect(await screen.findByText(pendingPreview.emailHint)).toBeVisible();
    expect(screen.getByRole("heading", { name: "읽는사이에 초대합니다." })).toHaveFocus();
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1][0]).toBe(request.mock.calls[0][0]);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each([404, 410])("does not offer retry for a closed invite (%s)", async (status) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(jsonResponse({}, status)));
    render(<InviteAcceptanceRouteContent token="preview" clubSlug="reading-sai" />);
    expect(await screen.findByText("이 초대는 끝났어요.")).toBeVisible();
    expect(screen.queryByRole("button", { name: "다시 불러오기" })).toBeNull();
  });

  it("renders expired invitation state", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          jsonResponse({
            clubName: "읽는사이",
            clubSlug: "reading-sai",
            canonicalPath: "/clubs/reading-sai/invite/expired-token",
            email: "expired@example.com",
            name: "만료 멤버",
            emailHint: "ex****@example.com",
            status: "EXPIRED",
            expiresAt: "2026-04-01T12:00:00Z",
            canAccept: false,
          }),
        ),
    );

    render(<InviteAcceptanceRouteContent token="raw-token" />);

    expect(await screen.findByText("이 초대는 끝났어요.")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("호스트에게 새 초대장을 요청해 주세요.");
    expect(screen.getByRole("link", { name: "클럽 소개로" })).toHaveAttribute("href", "/clubs/reading-sai/about");
    expect(screen.queryByText("만료 멤버")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "초대 수락" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Google로 초대 수락" })).not.toBeInTheDocument();
  });

  it("shows a login action for an accepted invitation", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          jsonResponse({
            clubName: "읽는사이",
            clubSlug: "reading-sai",
            canonicalPath: "/clubs/reading-sai/invite/accepted-token",
            email: "accepted@example.com",
            name: "수락 멤버",
            emailHint: "ac****@example.com",
            status: "ACCEPTED",
            expiresAt: "2026-05-20T12:00:00Z",
            canAccept: false,
          }),
        ),
    );

    render(<InviteAcceptanceRouteContent token="accepted-token" />);

    expect(await screen.findByText("이미 사용된 초대입니다.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "로그인하기" })).toHaveAttribute("href", "/login?returnTo=%2Fclubs%2Freading-sai%2Fapp");
  });

  it("clears previous invitation details while a new token is loading", async () => {
    let resolveSecondPreview: (response: Response) => void = () => {};
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          clubName: "읽는사이",
          clubSlug: "reading-sai",
          canonicalPath: "/clubs/reading-sai/invite/old-token",
          email: "old-member@example.com",
          name: "이전멤버",
          emailHint: "ol****@example.com",
          status: "PENDING",
          expiresAt: "2026-05-20T12:00:00Z",
          canAccept: true,
        }),
      )
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            resolveSecondPreview = resolve;
          }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const { rerender } = render(<InviteAcceptanceRouteContent token="old-token" />);

    expect(await screen.findByText("ol****@example.com")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Google로 초대 수락" })).toHaveAttribute(
      "href",
      `/oauth2/authorization/google?inviteToken=old-token&returnTo=${encodeURIComponent("/clubs/reading-sai/invite/old-token")}`,
    );

    rerender(<InviteAcceptanceRouteContent token="new-token" />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByText("ol****@example.com")).not.toBeInTheDocument());
    expect(screen.queryByRole("link", { name: "Google로 초대 수락" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "초대장을 확인하는 중입니다." })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("초대장을 확인하는 중입니다.");

    resolveSecondPreview(
      jsonResponse({
        clubName: "읽는사이",
        clubSlug: "reading-sai",
        canonicalPath: "/clubs/reading-sai/invite/new-token",
        email: "new-member@example.com",
        name: "새멤버",
        emailHint: "ne****@example.com",
        status: "PENDING",
        expiresAt: "2026-05-21T12:00:00Z",
        canAccept: true,
      }),
    );

    expect(await screen.findByText("ne****@example.com")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Google로 초대 수락" })).toHaveAttribute(
      "href",
      `/oauth2/authorization/google?inviteToken=new-token&returnTo=${encodeURIComponent("/clubs/reading-sai/invite/new-token")}`,
    );
  });

  it("clears previous invitation details when the route slug changes for the same token", async () => {
    let resolveSecondPreview: (response: Response) => void = () => {};
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          clubName: "읽는사이",
          clubSlug: "reading-sai",
          canonicalPath: "/clubs/reading-sai/invite/shared-token",
          email: "reading-member@example.com",
          name: "읽는 멤버",
          emailHint: "re****@example.com",
          status: "PENDING",
          expiresAt: "2026-05-20T12:00:00Z",
          canAccept: true,
        }),
      )
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            resolveSecondPreview = resolve;
          }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const { rerender } = render(<InviteAcceptanceRouteContent clubSlug="reading-sai" token="shared-token" />);

    expect(await screen.findByText("re****@example.com")).toBeInTheDocument();

    rerender(<InviteAcceptanceRouteContent clubSlug="sample-book-club" token="shared-token" />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByText("re****@example.com")).not.toBeInTheDocument());
    expect(screen.queryByRole("link", { name: "Google로 초대 수락" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "초대장을 확인하는 중입니다." })).toBeInTheDocument();

    resolveSecondPreview(
      jsonResponse({
        clubName: "샘플 독서클럽",
        clubSlug: "sample-book-club",
        canonicalPath: "/clubs/sample-book-club/invite/shared-token",
        email: "sample-member@example.com",
        name: "샘플 멤버",
        emailHint: "sa****@example.com",
        status: "PENDING",
        expiresAt: "2026-05-21T12:00:00Z",
        canAccept: true,
      }),
    );

    expect(await screen.findByText("sa****@example.com")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "모임 소개 보기" })).toHaveAttribute("href", "/clubs/sample-book-club/about");
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/bff/api/clubs/sample-book-club/invitations/shared-token",
      expect.objectContaining({ cache: "no-store" }),
    );
  });
});

describe("googleInviteHref", () => {
  it("uses the canonical club path on local development origins", () => {
    expect(
      googleInviteHref("raw-token", pendingPreview, {
        origin: "http://localhost:3100",
        hostname: "localhost",
        pathname: "/invite/raw-token",
      }),
    ).toBe(
      `/oauth2/authorization/google?inviteToken=raw-token&returnTo=${encodeURIComponent("/clubs/reading-sai/invite/raw-token")}`,
    );
  });

  it("preserves the current custom-domain invite URL as OAuth returnTo", () => {
    expect(
      googleInviteHref("raw-token", pendingPreview, {
        origin: "https://reading.example.test",
        hostname: "reading.example.test",
        pathname: "/invite/raw-token",
      }),
    ).toBe(
      `/oauth2/authorization/google?inviteToken=raw-token&returnTo=${encodeURIComponent("https://reading.example.test/invite/raw-token")}`,
    );
  });
});
