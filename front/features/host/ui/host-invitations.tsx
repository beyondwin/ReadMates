import { HostClubName } from "./host-club-name";
import { HostConfirmation } from "./host-confirmation";
import { type CSSProperties, type FormEvent, type InvalidEvent, useMemo, useRef, useState, useContext } from "react";
import type {
  CreateHostInvitationRequest,
  HostInvitationListPage,
  HostInvitationListItem,
  HostInvitationResponse,
  InvitationStatus,
} from "@/features/host/model/host-view-types";
import type { HostInvitationsActions } from "@/features/host/model/host-invitation-actions";
import { formatDateOnlyLabel } from "@/shared/ui/readmates-display";

const statusLabels: Record<InvitationStatus, string> = {
  PENDING: "대기",
  ACCEPTED: "수락됨",
  EXPIRED: "만료됨",
  REVOKED: "취소됨",
};

const statusDetailLabels: Record<InvitationStatus, string> = {
  PENDING: "수락 전입니다. 필요하면 취소하거나 새 링크를 발급하세요.",
  ACCEPTED: "이미 사용된 초대입니다. 멤버 목록에서 상태를 확인하세요.",
  EXPIRED: "만료된 링크입니다. 같은 대상에게 새 링크를 발급할 수 있습니다.",
  REVOKED: "취소된 링크입니다. 더 이상 사용할 수 없습니다.",
};

const CREATED_BUT_NOT_REFRESHED =
  "초대 링크는 만들었지만 목록을 새로 불러오지 못했습니다. 링크를 먼저 복사한 뒤 페이지를 새로고침해 주세요.";

const LIST_NOT_REFRESHED = "목록을 새로 불러오지 못했습니다. 페이지를 새로고침해 주세요.";

type HostMessage = {
  kind: "alert" | "status";
  text: string;
};

type PendingRowAction = "revoke" | "reissue";
type InvitationListState = {
  source: HostInvitationListItem[];
  basePage: HostInvitationListPage;
  appendedInvitations: HostInvitationListItem[];
  nextCursor: HostInvitationListPage["nextCursor"];
};

function inviteStatusClass(status: InvitationStatus) {
  if (status === "PENDING") {
    return "badge badge-accent badge-dot";
  }

  if (status === "ACCEPTED") {
    return "badge badge-ok badge-dot";
  }

  if (status === "EXPIRED") {
    return "badge badge-warn badge-dot";
  }

  return "badge";
}

function inviteCounts(invitations: HostInvitationListItem[]) {
  return {
    pending: invitations.filter((invitation) => invitation.effectiveStatus === "PENDING").length,
    used: invitations.filter((invitation) => invitation.effectiveStatus === "ACCEPTED").length,
    expired: invitations.filter((invitation) => invitation.effectiveStatus === "EXPIRED").length,
    revoked: invitations.filter((invitation) => invitation.effectiveStatus === "REVOKED").length,
  };
}

export default function HostInvitations({
  initialInvitations,
  actions,
}: {
  initialInvitations: HostInvitationListPage | HostInvitationListItem[];
  actions: HostInvitationsActions;
}) {
  const initialPage = useMemo(() => normalizeInvitationPage(initialInvitations), [initialInvitations]);
  const initialPageItems = initialPage.items;
  const initialListState = (): InvitationListState => ({
    source: initialPageItems,
    basePage: initialPage,
    appendedInvitations: [],
    nextCursor: initialPage.nextCursor,
  });
  const [revoking, setRevoking] = useState<HostInvitationListItem | null>(null);
  const club = useContext(HostClubName);
  const listVersionRef = useRef(0);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [applyToCurrentSession, setApplyToCurrentSession] = useState(true);
  const [listState, setListState] = useState<InvitationListState>(() => initialListState());
  const visibleListState = listState.source === initialPageItems ? listState : initialListState();
  const queryItems = visibleListState.basePage.items;
  const appendedInvitations = visibleListState.appendedInvitations;
  const nextCursor = visibleListState.nextCursor;
  const resetPagination = (page?: HostInvitationListPage | HostInvitationListItem[] | null) => {
    const nextPage = page ? normalizeInvitationPage(page) : visibleListState.basePage;
    listVersionRef.current += 1;
    setListState({
      source: initialPageItems,
      basePage: nextPage,
      appendedInvitations: [],
      nextCursor: nextPage.nextCursor,
    });
  };
  const createInvitation = async (request: CreateHostInvitationRequest) => {
    const response = await actions.createInvitation(request);
    if (!response.ok) {
      const error = new Error("create-failed") as Error & { status?: number };
      error.status = response.status;
      throw error;
    }
    return actions.parseInvitation(response);
  };
  const revokeInvitation = async (invitationId: string) => {
    const response = await actions.revokeInvitation(invitationId);
    if (!response.ok) {
      throw new Error("revoke-failed");
    }
  };
  const invitations = appendedInvitations.length > 0 ? [...queryItems, ...appendedInvitations] : queryItems;
  const [lastCreated, setLastCreated] = useState<HostInvitationResponse | null>(null);
  const [message, setMessage] = useState<HostMessage | null>(null);
  const [reloadFailure, setReloadFailure] = useState<string | null>(null);
  const [nameTouched, setNameTouched] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [copyPending, setCopyPending] = useState(false);
  const [pendingRows, setPendingRows] = useState<Record<string, PendingRowAction>>({});
  const lastCreatedRequestRef = useRef(0);
  const lastRefreshRequestRef = useRef(0);

  const hasPendingRow = Object.keys(pendingRows).length > 0;
  const disableCreate = isCreating || hasPendingRow;
  const createDisabledReason = isCreating
    ? "초대 링크를 만드는 중입니다."
    : hasPendingRow
      ? "목록 작업이 끝난 뒤 새 초대 링크를 만들 수 있습니다."
      : null;
  const copyDisabledReason = copyPending
    ? "초대 링크를 복사하는 중입니다."
    : isCreating
      ? "초대 링크 생성이 끝난 뒤 복사할 수 있습니다."
      : hasPendingRow
        ? "목록 작업이 끝난 뒤 생성된 링크를 복사할 수 있습니다."
        : null;
  const nameInvalid = nameTouched && name.trim().length === 0;
  const counts = inviteCounts(invitations);
  const shareHref = lastCreated?.acceptUrl
    ? `mailto:${encodeURIComponent(lastCreated.email)}?subject=${encodeURIComponent("ReadMates 초대 링크")}&body=${encodeURIComponent(
        `${lastCreated.name}님, ReadMates 초대 링크입니다.\n\n${lastCreated.acceptUrl}`,
      )}`
    : null;

  // A stale list stays reported until a reload succeeds, but never hides a failed action.
  const staleListText =
    reloadFailure === CREATED_BUT_NOT_REFRESHED && !lastCreated ? LIST_NOT_REFRESHED : reloadFailure;
  const shownMessages: HostMessage[] = [
    ...(staleListText && message?.kind !== "alert" ? [{ kind: "alert" as const, text: staleListText }] : []),
    ...(message ? [message] : []),
  ];
  const showAlert = (text: string) => setMessage({ kind: "alert", text });
  const showStatus = (text: string) => setMessage({ kind: "status", text });

  const setRowPending = (invitationId: string, action: PendingRowAction | null) => {
    setPendingRows((current) => {
      const next = { ...current };
      if (action) {
        next[invitationId] = action;
      } else {
        delete next[invitationId];
      }
      return next;
    });
  };

  // The write already succeeded here, so a failed reload must not report it as failed.
  const refreshAfterChange = async (failureText: string) => {
    const requestId = ++lastRefreshRequestRef.current;
    try {
      const page = await actions.refreshInvitations({ limit: 50 });
      if (requestId === lastRefreshRequestRef.current) {
        resetPagination(page);
        setReloadFailure(null);
      }
    } catch {
      if (requestId === lastRefreshRequestRef.current) {
        setReloadFailure(failureText);
      }
    }
  };

  // The message was cleared when this request began, so an alert shown now is newer.
  const showLoadMoreFailure = () =>
    setMessage((current) =>
      current?.kind === "alert" ? current : { kind: "alert", text: "초대 목록을 더 불러오지 못했습니다." },
    );

  const loadMoreInvitations = async () => {
    if (!nextCursor || isLoadingMore) {
      return;
    }

    const listVersion = listVersionRef.current;
    setIsLoadingMore(true);
    setMessage(null);
    try {
      const response = await actions.listInvitations({ limit: 50, cursor: nextCursor });
      if (!response.ok) {
        showLoadMoreFailure();
        return;
      }
      const page = normalizeInvitationPage(await actions.parseInvitationList(response));
      // A reload replaced the first page, so this page no longer follows it.
      if (listVersion !== listVersionRef.current) return;
      setListState((current) => {
        const activeState = current.source === initialPageItems ? current : initialListState();

        return {
          ...activeState,
          appendedInvitations: [...activeState.appendedInvitations, ...page.items],
          nextCursor: page.nextCursor,
        };
      });
    } catch {
      showLoadMoreFailure();
    } finally {
      setIsLoadingMore(false);
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage(null);
    setNameTouched(true);

    if (disableCreate) {
      return;
    }

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    if (!trimmedName) {
      showAlert("이름을 입력해 주세요.");
      return;
    }

    setLastCreated(null);
    const requestId = ++lastCreatedRequestRef.current;
    setIsCreating(true);

    try {
      const created = await createInvitation({
        email: trimmedEmail,
        name: trimmedName,
        applyToCurrentSession,
      });
      if (requestId === lastCreatedRequestRef.current) {
        setLastCreated(created);
        setName("");
        setEmail("");
        setNameTouched(false);
      }
    } catch (error) {
      const status = (error as { status?: number } | null)?.status;
      showAlert(
        status === 409
          ? "이미 활성 멤버인 이메일입니다. 멤버 목록에서 상태를 확인해 주세요."
          : "초대 생성에 실패했습니다. 이메일과 이름을 확인한 뒤 다시 시도해 주세요.",
      );
      return;
    } finally {
      setIsCreating(false);
    }
    await refreshAfterChange(CREATED_BUT_NOT_REFRESHED);
  };

  const handleNameInvalid = (event: InvalidEvent<HTMLInputElement>) => {
    event.preventDefault();
    setNameTouched(true);
    showAlert("이름을 입력해 주세요.");
  };

  const copyLastCreated = async () => {
    if (!lastCreated?.acceptUrl || copyPending || isCreating || hasPendingRow) {
      return;
    }

    setCopyPending(true);
    setMessage(null);
    try {
      await navigator.clipboard.writeText(lastCreated.acceptUrl);
      showStatus("초대 링크를 복사했습니다.");
    } catch {
      showAlert("초대 링크 복사에 실패했습니다. 브라우저 권한을 허용하거나 URL을 직접 선택해 복사해 주세요.");
    } finally {
      setCopyPending(false);
    }
  };

  const revoke = async (invitation: HostInvitationListItem) => {
    if (pendingRows[invitation.invitationId] || isCreating) {
      return;
    }

    setMessage(null);
    setRowPending(invitation.invitationId, "revoke");
    try {
      await revokeInvitation(invitation.invitationId);
      setLastCreated((current) => (current?.invitationId === invitation.invitationId ? null : current));
      await refreshAfterChange("초대는 취소했지만 목록을 새로 불러오지 못했습니다. 페이지를 새로고침해 주세요.");
    } catch {
      showAlert("초대 취소에 실패했습니다. 목록을 새로고침한 뒤 다시 시도해 주세요.");
    } finally {
      setRowPending(invitation.invitationId, null);
    }
  };

  const reissue = async (invitation: HostInvitationListItem) => {
    // Only one new link can be shown, and it cannot be read again later.
    if (disableCreate) {
      return;
    }

    setName(invitation.name);
    setEmail(invitation.email);
    setApplyToCurrentSession(invitation.applyToCurrentSession);
    setMessage(null);
    setLastCreated(null);
    setRowPending(invitation.invitationId, "reissue");
    const requestId = ++lastCreatedRequestRef.current;

    try {
      const created = await createInvitation({
        email: invitation.email,
        name: invitation.name,
        applyToCurrentSession: invitation.applyToCurrentSession,
      });
      if (requestId === lastCreatedRequestRef.current) {
        setLastCreated(created);
      }
    } catch {
      showAlert("새 링크 발급에 실패했습니다. 대상 이메일을 확인한 뒤 다시 시도해 주세요.");
      return;
    } finally {
      setRowPending(invitation.invitationId, null);
    }
    await refreshAfterChange(CREATED_BUT_NOT_REFRESHED);
  };

  return (
    <main className="nr-invitations">
      {revoking && (
        <HostConfirmation
          title="초대를 취소할까요?"
          target={revoking.email}
          impact="아직 수락하지 않은 초대 링크를 더 이상 사용할 수 없게 됩니다."
          onCancel={() => setRevoking(null)}
          onConfirm={() => {
            setRevoking(null);
            void revoke(revoking);
          }}
        />
      )}
      <section className="page-header-compact">
        <div className="container">
          <div className="eyebrow">호스트</div>
          <h1 className="h1 editorial" style={{ margin: "6px 0 4px" }}>
            초대장
          </h1>

        </div>
      </section>

      <section className="rm-host-invitations-content">
        <div className="container">
          {club && <h2 className="nr-inviting-club">{club}</h2>}
          <details className="nr-host-extra nr-invite-preview">
            <summary>초대장 미리보기</summary>
            <strong>{name.trim() || "독자"}님, ReadMates 초대 링크입니다.</strong>
            <p>초대받을 사람에게만 링크를 보내세요.</p>
          </details>
          <details className="nr-host-extra nr-invite-create" open={counts.pending === 0}>
            <summary>새 초대장 만들기</summary>
          <form className="surface" onSubmit={submit} style={{ padding: 24, marginBottom: 24 }}>
            <p className="small" style={{ margin: "0 0 16px" }}>
              링크를 만든 뒤 복사하거나 메일로 공유하세요.
            </p>
            {createDisabledReason ? (
              <p
                id="invite-create-disabled-reason"
                className="small"
                style={{ margin: "-8px 0 12px", color: "var(--text-3)" }}
              >
                {createDisabledReason}
              </p>
            ) : null}
            <div className="row" style={{ gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
              <div style={{ minWidth: 180, flex: "1 1 180px" }}>
                <label className="label" htmlFor="invite-name">
                  이름
                </label>
                <input
                  id="invite-name"
                  className="input"
                  type="text"
                  value={name}
                  onBlur={() => setNameTouched(true)}
                  onChange={(event) => {
                    setName(event.target.value);
                    if (event.target.value.trim()) {
                      setNameTouched(false);
                    }
                  }}
                  onInvalid={handleNameInvalid}
                  placeholder="새멤버"
                  autoComplete="name"
                  required
                  aria-invalid={nameInvalid ? "true" : undefined}
                />
              </div>
              <div style={{ minWidth: 240, flex: "1 1 240px" }}>
                <label className="label" htmlFor="invite-email">
                  초대 이메일
                </label>
                <input
                  id="invite-email"
                  className="input"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="member@example.com"
                  autoComplete="email"
                  required
                />
              </div>
              <label className="row" style={{ gap: 8, alignItems: "center", minHeight: 42 }}>
                <input
                  type="checkbox"
                  checked={applyToCurrentSession}
                  onChange={(event) => setApplyToCurrentSession(event.currentTarget.checked)}
                />
                <span className="small">수락하면 이번 모임에도 추가</span>
              </label>
            </div>
            <div style={{ marginTop: 16 }}>
              <button
                className="btn btn-primary"
                type="submit"
                disabled={disableCreate}
                aria-describedby={createDisabledReason ? "invite-create-disabled-reason" : undefined}
              >
                {isCreating ? "초대 링크를 만드는 중" : "초대 링크 만들기"}
              </button>
            </div>
          </form>
          </details>
          {lastCreated?.acceptUrl ? (
              <div className="nr-issued-invite">
                <strong>{lastCreated.name}님께 보낼 초대장</strong>
                <label className="label" htmlFor="created-invite-url">
                  생성된 초대 링크
                </label>
                <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
                  <input
                    id="created-invite-url"
                    autoFocus
                    onFocus={(event) => event.currentTarget.select()}
                    className="input"
                    readOnly
                    value={lastCreated.acceptUrl}
                    style={{ maxWidth: 520 }}
                  />
                  <button
                    className="btn btn-ghost"
                    type="button"
                    disabled={copyPending || isCreating || hasPendingRow}
                    aria-describedby={copyDisabledReason ? "invite-copy-disabled-reason" : undefined}
                    onClick={() => void copyLastCreated()}
                  >
                    {copyPending ? "복사하는 중" : "초대 링크 복사"}
                  </button>
                  {shareHref ? (
                    <a className="btn btn-quiet" href={shareHref}>
                      메일로 공유
                    </a>
                  ) : null}
                </div>
                <p className="small" style={{ margin: "8px 0 0", color: "var(--text-3)" }}>
                  이 링크는 지금만 보여요. 나중에 다시 보내려면 새 링크를 발급하세요.
                </p>
                {copyDisabledReason ? (
                  <p
                    id="invite-copy-disabled-reason"
                    className="small"
                    style={{ margin: "4px 0 0", color: "var(--text-3)" }}
                  >
                    {copyDisabledReason}
                  </p>
                ) : null}
              </div>
            ) : null}
            {shownMessages.map((shownMessage) => (
              <p
                key={shownMessage.kind}
                className="small"
                role={shownMessage.kind}
                style={{ margin: "12px 0 0", color: shownMessage.kind === "alert" ? "var(--danger)" : undefined }}
              >
                {shownMessage.text}
              </p>
            ))}
          {invitations.length > 0 && (
          <details className="nr-host-extra">
            <summary>
              초대 현황 · 대기 {counts.pending}명 · 만료 {counts.expired}명
            </summary>
            <section
              className="rm-document-panel"
              aria-label="초대 상태 요약"
              style={{ padding: "18px 22px", marginBottom: 24 }}
            >
              <div className="eyebrow" style={{ marginBottom: 12 }}>
                초대 상태
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
                  gap: 12,
                }}
              >
                <InviteCount
                  label="대기"
                  value={counts.pending}
                  helper="아직 수락 전"
                  tone={counts.pending > 0 ? "accent" : "default"}
                />
                <InviteCount label="사용됨" value={counts.used} helper="수락 완료" tone="ok" />
                <InviteCount
                  label="만료"
                  value={counts.expired}
                  helper="새 링크 필요"
                  tone={counts.expired > 0 ? "warn" : "default"}
                />
                <InviteCount label="취소" value={counts.revoked} helper="사용 불가" tone="default" />
              </div>
            </section>
          </details>
          )}
          <div className="surface" style={{ padding: 24 }}>
            {invitations.length > 0 && (
            <div className="row-between" style={{ gap: 16, flexWrap: "wrap", marginBottom: 16 }}>
              <div>
                <h2 className="h3 editorial" style={{ margin: 0 }}>
                  보낸 초대장
                </h2>
              </div>
              <span className="badge">{invitations.length}개</span>
            </div>
            )}
            <div className="stack" style={{ "--stack": "12px" } as CSSProperties}>
              {invitations.length === 0 ? (
                <p className="small" style={{ color: "var(--text-2)", margin: 0 }}>
                  아직 만든 초대가 없습니다.
                </p>
              ) : (
                invitations.map((invitation) => (
                  <div
                    key={invitation.invitationId}
                    className="rm-ledger-row nr-sent-invite"
                    style={{
                      padding: "16px 0",
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "flex-start",
                      gap: 16,
                    }}
                  >
                    <div style={{ flex: "1 1 320px", minWidth: 0 }}>
                      <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                        <strong className="body">
                          {invitation.name}
                        </strong>
                        <span className={inviteStatusClass(invitation.effectiveStatus)}>
                          {statusLabels[invitation.effectiveStatus]}
                        </span>
                        {invitation.applyToCurrentSession ? <span className="badge">이번 모임 포함</span> : null}
                      </div>
                      <div className="small" style={{ marginTop: 2 }}>
                        {invitation.email} · 만료 {formatDateOnlyLabel(invitation.expiresAt)}
                      </div>
                      <div className="small" style={{ marginTop: 4, color: "var(--text-3)" }}>
                        {statusDetailLabels[invitation.effectiveStatus]}
                      </div>
                      {invitation.effectiveStatus === "PENDING" ? (
                        <div className="small" style={{ marginTop: 4, color: "var(--text-3)" }}>
                          보안을 위해 기존 초대 링크는 다시 표시하지 않습니다. 새 공유가 필요하면 새 링크 발급을
                          사용하세요.
                        </div>
                      ) : null}
                    </div>
                    <div
                      className="row"
                      style={{ gap: 8, flex: "0 1 auto", flexWrap: "wrap", justifyContent: "flex-end" }}
                    >
                      {invitation.canRevoke ? (
                        <button
                          aria-label={`${invitation.email} 초대 취소`}
                          className="btn btn-ghost btn-sm"
                          type="button"
                          disabled={isCreating || Boolean(pendingRows[invitation.invitationId])}
                          onClick={() => setRevoking(invitation)}
                        >
                          초대 취소
                        </button>
                      ) : null}
                      {invitation.canReissue ? (
                        <button
                          aria-label={`${invitation.email} 새 링크 발급`}
                          className="btn btn-ghost btn-sm"
                          type="button"
                          disabled={disableCreate}
                          onClick={() => void reissue(invitation)}
                        >
                          {pendingRows[invitation.invitationId] === "reissue" ? "새 링크 발급 중" : "새 링크 발급"}
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))
              )}
              {nextCursor ? (
                <button
                  type="button"
                  className="btn btn-quiet btn-sm"
                  disabled={isLoadingMore}
                  onClick={() => void loadMoreInvitations()}
                >
                  {isLoadingMore ? "불러오는 중" : "더 보기"}
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

function normalizeInvitationPage(value: HostInvitationListPage | HostInvitationListItem[]): HostInvitationListPage {
  return Array.isArray(value) ? { items: value, nextCursor: null } : value;
}

function InviteCount({
  label,
  value,
  helper,
  tone,
}: {
  label: string;
  value: number;
  helper: string;
  tone: "ok" | "warn" | "accent" | "default";
}) {
  const className =
    tone === "ok"
      ? "badge badge-ok badge-dot"
      : tone === "warn"
        ? "badge badge-warn badge-dot"
        : tone === "accent"
          ? "badge badge-accent badge-dot"
          : "badge";

  return (
    <div className="surface-quiet" style={{ padding: "12px 14px" }}>
      <div className="row-between" style={{ gap: 8 }}>
        <span className="tiny" style={{ color: "var(--text)", fontWeight: 600 }}>
          {label}
        </span>
        <span className={`${className} ledger-number`}>{value}</span>
      </div>
      <div className="small" style={{ marginTop: 4 }}>
        {helper}
      </div>
    </div>
  );
}
