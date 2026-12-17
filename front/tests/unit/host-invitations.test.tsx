import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { HostInvitationsActions } from "@/features/host/model/host-invitation-actions";
import HostInvitations from "@/features/host/ui/host-invitations";
import { createHostInvitationsActions } from "@/features/host";
import type { HostInvitationListItem, HostInvitationListPage } from "@/features/host/api/host-contracts";
import { createTestQueryWrapper } from "./helpers/query-test-wrapper";

const invitations: HostInvitationListItem[] = [
  {
    invitationId: "invite-1",
    email: "pending@example.com",
    name: "대기 멤버",
    role: "MEMBER",
    status: "PENDING",
    effectiveStatus: "PENDING",
    expiresAt: "2026-05-20T12:00:00Z",
    acceptedAt: null,
    createdAt: "2026-04-20T12:00:00Z",
    canRevoke: true,
    canReissue: true,
    applyToCurrentSession: true,
  },
  {
    invitationId: "invite-2",
    email: "accepted@example.com",
    name: "수락 멤버",
    role: "MEMBER",
    status: "ACCEPTED",
    effectiveStatus: "ACCEPTED",
    expiresAt: "2026-05-20T12:00:00Z",
    acceptedAt: "2026-04-21T12:00:00Z",
    createdAt: "2026-04-20T12:00:00Z",
    canRevoke: false,
    canReissue: false,
    applyToCurrentSession: true,
  },
];

const hostInvitationsTestActions: HostInvitationsActions = {
  listInvitations: () => fetch("/api/bff/api/host/invitations", { cache: "no-store" }),
  createInvitation: (request) =>
    fetch("/api/bff/api/host/invitations", {
      method: "POST",
      headers: new Headers({ "Content-Type": "application/json" }),
      body: JSON.stringify(request),
      cache: "no-store",
    }),
  revokeInvitation: (invitationId) =>
    fetch(`/api/bff/api/host/invitations/${encodeURIComponent(invitationId)}/revoke`, {
      method: "POST",
      cache: "no-store",
    }),
  refreshInvitations: async (page) => {
    const response = await hostInvitationsTestActions.listInvitations(page);
    return hostInvitationsTestActions.parseInvitationList(response);
  },
  parseInvitation: async (response) => response.json(),
  parseInvitationList: async (response) => response.json(),
} satisfies HostInvitationsActions;

type HostInvitationsProps = Parameters<typeof HostInvitations>[0];

function HostInvitationsForTest({
  actions,
  ...props
}: Omit<HostInvitationsProps, "actions"> & { actions?: HostInvitationsActions }) {
  return <HostInvitations {...props} actions={actions ?? hostInvitationsTestActions} />;
}

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("HostInvitations", () => {
  it("renders the loader-provided invitation page without a Query provider", () => {
    render(<HostInvitationsForTest initialInvitations={{ items: invitations, nextCursor: null }} />);

    expect(screen.getByText("대기 멤버")).toBeInTheDocument();
    expect(screen.getByText("수락 멤버")).toBeInTheDocument();
  });

  it("renders invitation list statuses and actions", () => {
    render(<HostInvitationsForTest initialInvitations={invitations} />);

    expect(screen.getByText("초대장")).toBeInTheDocument();
    expect(screen.getByText("초대받을 사람에게만 링크를 보내세요.")).toBeInTheDocument();
    expect(screen.getByText("대기 멤버")).toBeInTheDocument();
    expect(screen.getByText("수락 멤버")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /운영 대시보드/ })).not.toBeInTheDocument();
    expect(screen.getByText("pending@example.com · 만료 2026.05.20")).toBeInTheDocument();
    expect(screen.getByText("accepted@example.com · 만료 2026.05.20")).toBeInTheDocument();
    expect(screen.getByLabelText("수락하면 이번 모임에도 추가")).toBeChecked();
    expect(screen.getByRole("button", { name: "pending@example.com 초대 취소" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "pending@example.com 초대 취소" })).toHaveTextContent(/^초대 취소$/);
    expect(screen.getByRole("button", { name: "pending@example.com 새 링크 발급" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "pending@example.com 새 링크 발급" })).toHaveTextContent(/^새 링크 발급$/);
    expect(screen.queryByRole("button", { name: "accepted@example.com 새 링크 발급" })).not.toBeInTheDocument();
  });

  it("loads the next invitation page and appends it", async () => {
    const nextInvitation = {
      ...invitations[1],
      invitationId: "invite-3",
      email: "next@example.com",
      name: "다음 멤버",
    } satisfies HostInvitationListItem;
    const actions = {
      ...hostInvitationsTestActions,
      listInvitations: vi.fn(async () => new Response(JSON.stringify({ items: [nextInvitation], nextCursor: null }))),
      refreshInvitations: vi.fn(async () => ({ items: [], nextCursor: null })),
    } satisfies HostInvitationsActions;

    render(
      <HostInvitationsForTest
        initialInvitations={{ items: [invitations[0]], nextCursor: "cursor-1" }}
        actions={actions}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "더 보기" }));

    expect(actions.listInvitations).toHaveBeenCalledWith({ limit: 50, cursor: "cursor-1" });
    expect(await screen.findByText("다음 멤버")).toBeInTheDocument();
    expect(screen.getByText("대기 멤버")).toBeInTheDocument();
  });

  it("keeps load-more pagination on the route action URL", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ items: [], nextCursor: null })));
    vi.stubGlobal("fetch", fetchMock);
    const { client } = createTestQueryWrapper();

    await createHostInvitationsActions(client, {}).listInvitations({ limit: 50, cursor: "cursor-1" });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/bff/api/host/invitations?limit=50&cursor=cursor-1",
      expect.objectContaining({ cache: "no-store" }),
    );
  });

  it("creates an invitation and copies the returned link", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            invitationId: "invite-3",
            email: "new@example.com",
            name: "새멤버",
            role: "MEMBER",
            status: "PENDING",
            effectiveStatus: "PENDING",
            expiresAt: "2026-05-20T12:00:00Z",
            acceptedAt: null,
            createdAt: "2026-04-20T12:00:00Z",
            canRevoke: true,
            canReissue: true,
            applyToCurrentSession: true,
            acceptUrl: "http://localhost:3000/invite/raw-token",
          }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            {
              invitationId: "invite-3",
              email: "new@example.com",
              name: "새멤버",
              role: "MEMBER",
              status: "PENDING",
              effectiveStatus: "PENDING",
              expiresAt: "2026-05-20T12:00:00Z",
              acceptedAt: null,
              createdAt: "2026-04-20T12:00:00Z",
              canRevoke: true,
              canReissue: true,
              applyToCurrentSession: true,
            },
          ]),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("fetch", fetchMock);
    Object.assign(navigator, { clipboard: { writeText } });
    const user = userEvent.setup();
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(<HostInvitationsForTest initialInvitations={[]} />);
    expect(screen.queryByText(/초대 현황/)).toBeNull();
    expect(screen.queryByText("초대 목록")).toBeNull();
    await user.type(screen.getByLabelText("이름"), "새멤버");
    expect(screen.getByText("초대장 미리보기").closest("details")).not.toHaveAttribute("open");
    await user.type(screen.getByLabelText("초대 이메일"), "new@example.com");
    await user.click(screen.getByRole("button", { name: "초대 링크 만들기" }));

    await waitFor(() => expect(screen.getByDisplayValue("http://localhost:3000/invite/raw-token")).toBeInTheDocument());
    expect(screen.getByLabelText("생성된 초대 링크")).toBeVisible();
    expect(screen.getByLabelText("생성된 초대 링크")).toHaveFocus();
    expect(screen.getByRole("link", { name: "메일로 공유" })).toHaveAttribute(
      "href",
      expect.stringContaining("mailto:new%40example.com"),
    );
    await user.click(screen.getByRole("button", { name: "초대 링크 복사" }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/bff/api/host/invitations",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ email: "new@example.com", name: "새멤버", applyToCurrentSession: true }),
        cache: "no-store",
      }),
    );
    const createHeaders = fetchMock.mock.calls[0]?.[1]?.headers;
    expect(createHeaders).toBeInstanceOf(Headers);
    expect((createHeaders as Headers).get("Content-Type")).toBe("application/json");
    expect(writeText).toHaveBeenCalledWith("http://localhost:3000/invite/raw-token");
    expect(await screen.findByRole("status")).toHaveTextContent("초대 링크를 복사했습니다.");
  });

  it("sends false when the current session checkbox is unchecked", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            invitationId: "invite-3",
            email: "new@example.com",
            name: "새멤버",
            role: "MEMBER",
            status: "PENDING",
            effectiveStatus: "PENDING",
            expiresAt: "2026-05-20T12:00:00Z",
            acceptedAt: null,
            createdAt: "2026-04-20T12:00:00Z",
            canRevoke: true,
            canReissue: true,
            applyToCurrentSession: false,
            acceptUrl: "http://localhost:3000/invite/raw-token",
          }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify([]), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    render(<HostInvitationsForTest initialInvitations={[]} />);
    await user.type(screen.getByLabelText("이름"), "새멤버");
    await user.type(screen.getByLabelText("초대 이메일"), "new@example.com");
    await user.click(screen.getByLabelText("수락하면 이번 모임에도 추가"));
    await user.click(screen.getByRole("button", { name: "초대 링크 만들기" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/bff/api/host/invitations",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ email: "new@example.com", name: "새멤버", applyToCurrentSession: false }),
      }),
    );
  });

  it("requires an accessible name before creating an invitation", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({}), { status: 201 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([]), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    render(<HostInvitationsForTest initialInvitations={[]} />);
    await user.type(screen.getByLabelText("초대 이메일"), "new@example.com");
    await user.click(screen.getByRole("button", { name: "초대 링크 만들기" }));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByLabelText("이름")).toBeRequired();
    expect(screen.getByLabelText("이름")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("이름을 입력해 주세요.");
  });

  it("keeps create submit disabled while an invitation create request is pending", async () => {
    const createResponse = deferred<Response>();
    const fetchMock = vi.fn().mockReturnValueOnce(createResponse.promise);
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    render(<HostInvitationsForTest initialInvitations={[]} />);
    await user.type(screen.getByLabelText("이름"), "새멤버");
    await user.type(screen.getByLabelText("초대 이메일"), "new@example.com");

    const submitButton = screen.getByRole("button", { name: "초대 링크 만들기" });
    await user.click(submitButton);

    expect(submitButton).toBeDisabled();
    expect(submitButton).toHaveTextContent("초대 링크를 만드는 중");
    expect(screen.getByText("초대 링크를 만드는 중입니다.")).toBeInTheDocument();
    await user.click(submitButton);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("keeps row reissue disabled while a new invitation link is pending", async () => {
    const createResponse = deferred<Response>();
    const fetchMock = vi.fn().mockReturnValueOnce(createResponse.promise);
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    render(<HostInvitationsForTest initialInvitations={[invitations[0]]} />);

    const reissueButton = screen.getByRole("button", { name: "pending@example.com 새 링크 발급" });
    await user.click(reissueButton);

    expect(reissueButton).toBeDisabled();
    expect(reissueButton).toHaveTextContent("새 링크 발급 중");
    expect(screen.getByText("목록 작업이 끝난 뒤 새 초대 링크를 만들 수 있습니다.")).toBeInTheDocument();
    await user.click(reissueButton);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("shows feedback when copying the latest invite link fails", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            invitationId: "invite-3",
            email: "new@example.com",
            name: "새멤버",
            role: "MEMBER",
            status: "PENDING",
            effectiveStatus: "PENDING",
            expiresAt: "2026-05-20T12:00:00Z",
            acceptedAt: null,
            createdAt: "2026-04-20T12:00:00Z",
            canRevoke: true,
            canReissue: true,
            applyToCurrentSession: true,
            acceptUrl: "http://localhost:3000/invite/raw-token",
          }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify([]), { status: 200, headers: { "Content-Type": "application/json" } }));
    const writeText = vi.fn().mockRejectedValue(new Error("clipboard denied"));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(<HostInvitationsForTest initialInvitations={[]} />);
    await user.type(screen.getByLabelText("이름"), "새멤버");
    await user.type(screen.getByLabelText("초대 이메일"), "new@example.com");
    await user.click(screen.getByRole("button", { name: "초대 링크 만들기" }));
    await screen.findByDisplayValue("http://localhost:3000/invite/raw-token");

    await user.click(screen.getByRole("button", { name: "초대 링크 복사" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("초대 링크 복사에 실패했습니다.");
  });

  it("clears the displayed invite link when a new create attempt fails", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            invitationId: "invite-old",
            email: "old@example.com",
            name: "기존 멤버",
            role: "MEMBER",
            status: "PENDING",
            effectiveStatus: "PENDING",
            expiresAt: "2026-05-20T12:00:00Z",
            acceptedAt: null,
            createdAt: "2026-04-20T12:00:00Z",
            canRevoke: true,
            canReissue: true,
            applyToCurrentSession: true,
            acceptUrl: "http://localhost:3000/invite/old-token",
          }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify([]), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ code: "CREATE_FAILED" }), { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    render(<HostInvitationsForTest initialInvitations={[]} />);
    await user.type(screen.getByLabelText("이름"), "기존 멤버");
    await user.type(screen.getByLabelText("초대 이메일"), "old@example.com");
    await user.click(screen.getByRole("button", { name: "초대 링크 만들기" }));
    await screen.findByDisplayValue("http://localhost:3000/invite/old-token");

    await user.type(screen.getByLabelText("이름"), "새 멤버");
    await user.type(screen.getByLabelText("초대 이메일"), "new@example.com");
    await user.click(screen.getByRole("button", { name: "초대 링크 만들기" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("초대 생성에 실패했습니다.");
    expect(screen.queryByDisplayValue("http://localhost:3000/invite/old-token")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "초대 링크 복사" })).not.toBeInTheDocument();
  });

  it("clears the displayed invite link when reissue fails for a different target", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            invitationId: "invite-old",
            email: "old@example.com",
            name: "기존 멤버",
            role: "MEMBER",
            status: "PENDING",
            effectiveStatus: "PENDING",
            expiresAt: "2026-05-20T12:00:00Z",
            acceptedAt: null,
            createdAt: "2026-04-20T12:00:00Z",
            canRevoke: true,
            canReissue: true,
            applyToCurrentSession: true,
            acceptUrl: "http://localhost:3000/invite/old-token",
          }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify([invitations[0]]), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ code: "REISSUE_FAILED" }), { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    render(<HostInvitationsForTest initialInvitations={[]} />);
    await user.type(screen.getByLabelText("이름"), "기존 멤버");
    await user.type(screen.getByLabelText("초대 이메일"), "old@example.com");
    await user.click(screen.getByRole("button", { name: "초대 링크 만들기" }));
    await screen.findByDisplayValue("http://localhost:3000/invite/old-token");
    await screen.findByText("pending@example.com · 만료 2026.05.20");

    await user.click(screen.getByRole("button", { name: "pending@example.com 새 링크 발급" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("새 링크 발급에 실패했습니다.");
    expect(screen.queryByDisplayValue("http://localhost:3000/invite/old-token")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "초대 링크 복사" })).not.toBeInTheDocument();
  });

  it("clears the displayed invite link when that invitation is revoked", async () => {
    const displayedInvitation = {
      invitationId: "invite-displayed",
      email: "displayed@example.com",
      name: "표시 멤버",
      role: "MEMBER" as const,
      status: "PENDING" as const,
      effectiveStatus: "PENDING" as const,
      expiresAt: "2026-05-20T12:00:00Z",
      acceptedAt: null,
      createdAt: "2026-04-20T12:00:00Z",
      canRevoke: true,
      canReissue: true,
      applyToCurrentSession: true,
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ...displayedInvitation,
            acceptUrl: "http://localhost:3000/invite/displayed-token",
          }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify([displayedInvitation]), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ revoked: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([]), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    render(<HostInvitationsForTest initialInvitations={[]} />);
    await user.type(screen.getByLabelText("이름"), "표시 멤버");
    await user.type(screen.getByLabelText("초대 이메일"), "displayed@example.com");
    await user.click(screen.getByRole("button", { name: "초대 링크 만들기" }));
    await screen.findByDisplayValue("http://localhost:3000/invite/displayed-token");

    await user.click(screen.getByRole("button", { name: "displayed@example.com 초대 취소" }));
    await user.click(screen.getByRole("button", { name: "변경 확인" }));

    await waitFor(() => expect(screen.queryByText("displayed@example.com · 만료 2026.05.20")).not.toBeInTheDocument());
    expect(screen.queryByDisplayValue("http://localhost:3000/invite/displayed-token")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "초대 링크 복사" })).not.toBeInTheDocument();
  });

  it("refreshes the first invitation page after successful revoke", async () => {
    const pendingInvitation: HostInvitationListItem = {
      invitationId: "invite-revoke-1",
      email: "revoke-target@example.com",
      name: "취소 대상",
      role: "MEMBER",
      status: "PENDING",
      effectiveStatus: "PENDING",
      expiresAt: "2026-05-20T12:00:00Z",
      acceptedAt: null,
      createdAt: "2026-04-20T12:00:00Z",
      canRevoke: true,
      canReissue: true,
      applyToCurrentSession: true,
    };
    const refreshedPage = { items: [], nextCursor: null } satisfies HostInvitationListPage;
    const revokeInvitation = vi.fn(async () =>
      new Response(JSON.stringify({ ...pendingInvitation, status: "REVOKED", effectiveStatus: "REVOKED" }), { status: 200 }),
    );
    const refreshInvitations = vi.fn(async () => refreshedPage);
    const actions = {
      ...hostInvitationsTestActions,
      revokeInvitation,
      refreshInvitations,
    } satisfies HostInvitationsActions;

    render(<HostInvitationsForTest initialInvitations={{ items: [pendingInvitation], nextCursor: null }} actions={actions} />);

    await userEvent.click(
      screen.getByRole("button", { name: "revoke-target@example.com 초대 취소" }),
    );

    await userEvent.click(screen.getByRole("button", { name: "돌아가기" }));
    expect(revokeInvitation).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "revoke-target@example.com 초대 취소" }));
    await userEvent.click(screen.getByRole("button", { name: "변경 확인" }));
    await waitFor(() => expect(revokeInvitation).toHaveBeenCalledTimes(1));
    expect(refreshInvitations).toHaveBeenCalledWith({ limit: 50 });
    await waitFor(() => expect(screen.queryByText("취소 대상")).not.toBeInTheDocument());
  });

  it("refreshes invitations after reissue and keeps historical rows", async () => {
    const revokedInvitation = {
      ...invitations[1],
      invitationId: "invite-2",
      status: "REVOKED" as const,
      effectiveStatus: "REVOKED" as const,
      acceptedAt: null,
      canReissue: true,
      applyToCurrentSession: true,
    };
    const reissuedInvitation = {
      invitationId: "invite-3",
      email: "accepted@example.com",
      name: "수락 멤버",
      role: "MEMBER",
      status: "PENDING",
      effectiveStatus: "PENDING",
      expiresAt: "2026-05-25T12:00:00Z",
      acceptedAt: null,
      createdAt: "2026-04-25T12:00:00Z",
      canRevoke: true,
      canReissue: true,
      applyToCurrentSession: true,
      acceptUrl: "http://localhost:3000/invite/reissued-token",
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify(reissuedInvitation), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            {
              ...reissuedInvitation,
              acceptUrl: undefined,
            },
            revokedInvitation,
          ]),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    render(<HostInvitationsForTest initialInvitations={[revokedInvitation]} />);
    await user.click(screen.getByRole("button", { name: "accepted@example.com 새 링크 발급" }));

    await waitFor(() => expect(screen.getByText("accepted@example.com · 만료 2026.05.25")).toBeInTheDocument());
    expect(screen.getByText("accepted@example.com · 만료 2026.05.20")).toBeInTheDocument();
    expect(screen.getByLabelText("생성된 초대 링크")).toBeVisible();
    expect(screen.getByRole("button", { name: "초대 링크 복사" })).toBeVisible();
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "/api/bff/api/host/invitations",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ email: "accepted@example.com", name: "수락 멤버", applyToCurrentSession: true }),
        cache: "no-store",
      }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/bff/api/host/invitations",
      expect.objectContaining({ cache: "no-store" }),
    );
  });

  it("shows the created link before the list reload finishes", async () => {
    const reload = deferred<HostInvitationListPage>();
    const created = { ...invitations[0], invitationId: "invite-new", acceptUrl: "http://localhost:3000/invite/new-token" };
    const actions = {
      ...hostInvitationsTestActions,
      createInvitation: vi.fn(async () => new Response(JSON.stringify(created), { status: 201 })),
      refreshInvitations: vi.fn(() => reload.promise),
    } satisfies HostInvitationsActions;
    const user = userEvent.setup();

    render(<HostInvitationsForTest initialInvitations={[]} actions={actions} />);
    await user.type(screen.getByLabelText("이름"), "새멤버");
    await user.type(screen.getByLabelText("초대 이메일"), "new@example.com");
    await user.click(screen.getByRole("button", { name: "초대 링크 만들기" }));

    expect(await screen.findByDisplayValue("http://localhost:3000/invite/new-token")).toBeVisible();
    expect(screen.getByRole("button", { name: "초대 링크 복사" })).toBeEnabled();
    reload.resolve({ items: [invitations[0]], nextCursor: null });
    expect(await screen.findByText("대기 멤버")).toBeInTheDocument();
  });

  it.each([
    ["creating", "pending@example.com 새 링크 발급", /초대 링크는 만들었지만 목록을/],
    ["revoking", "pending@example.com 초대 취소", /초대는 취소했지만 목록을/],
  ])("does not report %s as failed when only the list reload fails", async (_label, buttonName, expected) => {
    const result = { ...invitations[0], acceptUrl: "http://localhost:3000/invite/new-token" };
    const actions = {
      ...hostInvitationsTestActions,
      createInvitation: vi.fn(async () => new Response(JSON.stringify(result), { status: 201 })),
      revokeInvitation: vi.fn(async () => new Response(JSON.stringify(result), { status: 200 })),
      refreshInvitations: vi.fn(async () => { throw new Error("offline"); }),
    } satisfies HostInvitationsActions;
    const user = userEvent.setup();

    render(<HostInvitationsForTest initialInvitations={[invitations[0]]} actions={actions} />);
    await user.click(screen.getByRole("button", { name: buttonName }));
    const confirm = screen.queryByRole("button", { name: "변경 확인" });
    if (confirm) await user.click(confirm);

    expect(await screen.findByRole("alert")).toHaveTextContent(expected);
    expect(screen.queryAllByDisplayValue("http://localhost:3000/invite/new-token")).toHaveLength(confirm ? 0 : 1);
    if (confirm) return;

    vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    await user.click(screen.getByRole("button", { name: "초대 링크 복사" }));
    expect(await screen.findByRole("status")).toHaveTextContent("초대 링크를 복사했습니다.");
    expect(screen.getByRole("alert")).toHaveTextContent(expected);
  });

  it("keeps the newest reload when an older one finishes last", async () => {
    const older = deferred<HostInvitationListPage>();
    const newer = deferred<HostInvitationListPage>();
    const actions = {
      ...hostInvitationsTestActions,
      createInvitation: vi.fn(async () =>
        new Response(JSON.stringify({ ...invitations[0], acceptUrl: "http://localhost:3000/invite/new-token" }), { status: 201 })),
      refreshInvitations: vi.fn().mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise),
    } satisfies HostInvitationsActions;
    const user = userEvent.setup();

    render(<HostInvitationsForTest initialInvitations={[invitations[0]]} actions={actions} />);
    const reissueButton = screen.getByRole("button", { name: "pending@example.com 새 링크 발급" });
    await user.click(reissueButton);
    await waitFor(() => expect(actions.refreshInvitations).toHaveBeenCalledTimes(1));
    await user.click(reissueButton);
    await waitFor(() => expect(actions.refreshInvitations).toHaveBeenCalledTimes(2));

    newer.resolve({ items: [{ ...invitations[0], name: "최신 목록" }], nextCursor: null });
    expect(await screen.findByText("최신 목록")).toBeInTheDocument();
    older.resolve({ items: [{ ...invitations[0], name: "이전 목록" }], nextCursor: null });
    await waitFor(() => expect(screen.queryByText("이전 목록")).not.toBeInTheDocument());
    expect(screen.getByText("최신 목록")).toBeInTheDocument();
  });

  it("drops a further page that was requested before the list was reloaded", async () => {
    const olderPage = deferred<Response>();
    const actions = {
      ...hostInvitationsTestActions,
      listInvitations: vi.fn()
        .mockReturnValueOnce(olderPage.promise)
        .mockResolvedValueOnce(new Response(JSON.stringify({ items: [{ ...invitations[1], name: "새 다음 행" }], nextCursor: null }))),
      createInvitation: vi.fn(async () =>
        new Response(JSON.stringify({ ...invitations[0], acceptUrl: "http://localhost:3000/invite/new-token" }), { status: 201 })),
      refreshInvitations: vi.fn(async () => ({ items: [{ ...invitations[0], name: "새 첫 행" }], nextCursor: "new-cursor" })),
    } satisfies HostInvitationsActions;
    const user = userEvent.setup();

    render(<HostInvitationsForTest initialInvitations={{ items: [invitations[0]], nextCursor: "old-cursor" }} actions={actions} />);
    await user.click(screen.getByRole("button", { name: "더 보기" }));
    await user.click(screen.getByRole("button", { name: "pending@example.com 새 링크 발급" }));
    expect(await screen.findByText("새 첫 행")).toBeInTheDocument();
    olderPage.resolve(new Response(JSON.stringify({ items: [{ ...invitations[1], name: "옛 다음 행" }], nextCursor: null })));

    await waitFor(() => expect(screen.getByRole("button", { name: "더 보기" })).toBeEnabled());
    expect(screen.queryByText("옛 다음 행")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "더 보기" }));
    expect(actions.listInvitations).toHaveBeenLastCalledWith({ limit: 50, cursor: "new-cursor" });
    expect(await screen.findByText("새 다음 행")).toBeInTheDocument();
  });

  it("issues one link at a time so an issued link is never discarded", async () => {
    const first = deferred<Response>();
    const other = { ...invitations[0], invitationId: "invite-9", email: "other@example.com", name: "다른 멤버" };
    const actions = {
      ...hostInvitationsTestActions,
      createInvitation: vi.fn(() => first.promise),
      refreshInvitations: vi.fn(async () => ({ items: [invitations[0], other], nextCursor: null })),
    } satisfies HostInvitationsActions;
    const user = userEvent.setup();

    render(<HostInvitationsForTest initialInvitations={[invitations[0], other]} actions={actions} />);
    await user.click(screen.getByRole("button", { name: "pending@example.com 새 링크 발급" }));
    expect(screen.getByRole("button", { name: "other@example.com 새 링크 발급" })).toBeDisabled();
    first.resolve(new Response(JSON.stringify({ ...invitations[0], acceptUrl: "http://localhost:3000/invite/first" }), { status: 201 }));

    expect(await screen.findByDisplayValue("http://localhost:3000/invite/first")).toBeVisible();
    expect(screen.getByRole("button", { name: "other@example.com 새 링크 발급" })).toBeEnabled();
  });

  it("does not ask to copy a link that is no longer shown", async () => {
    const olderPage = deferred<Response>();
    const actions = {
      ...hostInvitationsTestActions,
      listInvitations: vi.fn(() => olderPage.promise),
      createInvitation: vi.fn()
        .mockResolvedValueOnce(new Response(JSON.stringify({ ...invitations[0], acceptUrl: "http://localhost:3000/invite/a" }), { status: 201 }))
        .mockResolvedValue(new Response("{}", { status: 500 })),
      refreshInvitations: vi.fn(async () => { throw new Error("offline"); }),
    } satisfies HostInvitationsActions;
    const user = userEvent.setup();

    render(<HostInvitationsForTest initialInvitations={{ items: [invitations[0]], nextCursor: "next" }} actions={actions} />);
    const reissue = screen.getByRole("button", { name: "pending@example.com 새 링크 발급" });
    await user.click(reissue);
    expect(await screen.findByRole("alert")).toHaveTextContent(/링크를 먼저 복사/);
    await user.click(reissue);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/새 링크 발급에 실패/));

    await user.click(screen.getByRole("button", { name: "더 보기" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/^목록을 새로 불러오지 못했습니다/);
    await user.click(reissue);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/새 링크 발급에 실패/));
    await act(async () => olderPage.reject(new Error("offline")));
    expect(screen.getByRole("alert")).toHaveTextContent(/새 링크 발급에 실패/);
  });

  it("keeps a newer failure visible when an older list reload fails later", async () => {
    const reload = deferred<HostInvitationListPage>();
    const actions = {
      ...hostInvitationsTestActions,
      createInvitation: vi.fn()
        .mockResolvedValueOnce(new Response(JSON.stringify({ ...invitations[0], acceptUrl: "http://localhost:3000/invite/a" }), { status: 201 }))
        .mockResolvedValueOnce(new Response("{}", { status: 409 })),
      refreshInvitations: vi.fn(() => reload.promise),
    } satisfies HostInvitationsActions;
    const user = userEvent.setup();

    render(<HostInvitationsForTest initialInvitations={[]} actions={actions} />);
    for (const email of ["a@example.com", "b@example.com"]) {
      await user.type(screen.getByLabelText("이름"), "새멤버");
      await user.type(screen.getByLabelText("초대 이메일"), email);
      await user.click(screen.getByRole("button", { name: "초대 링크 만들기" }));
    }
    expect(await screen.findByRole("alert")).toHaveTextContent(/이미 활성 멤버/);
    await act(async () => reload.reject(new Error("offline")));
    expect(screen.getByRole("alert")).toHaveTextContent(/이미 활성 멤버/);
  });
});
