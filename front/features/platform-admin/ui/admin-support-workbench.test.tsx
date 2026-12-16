import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import { AdminSupportWorkbench } from "@/features/platform-admin/ui/admin-support-workbench";
import type { AdminSupportSearchResult } from "@/features/platform-admin/model/platform-admin-support-model";

const result: AdminSupportSearchResult = {
  subjectId: "user-1",
  displayName: "지원관리자",
  maskedEmail: "a***@example.com",
  kind: "PLATFORM_ADMIN",
  platformAdminRole: "SUPPORT",
  platformAdminStatus: "ACTIVE",
  clubMembershipSummary: [],
  grantEligible: true,
  grantBlockedReason: null,
};

function renderWorkbench(overrides: Partial<ComponentProps<typeof AdminSupportWorkbench>> = {}) {
  return render(
    <AdminSupportWorkbench
      clubs={[{ clubId: "club-1", name: "읽는사이" }]}
      selectedClubId="club-1"
      query=""
      results={[]}
      selectedResult={null}
      hasSearched={false}
      ledger={[]}
      reason=""
      expiresAt="2026-05-27T11:00"
      busy={false}
      error={null}
      canCreateGrant
      onQueryChange={vi.fn()}
      onSearch={vi.fn()}
      onSelectResult={vi.fn()}
      onClubChange={vi.fn()}
      onReasonChange={vi.fn()}
      onExpiresAtChange={vi.fn()}
      onCreateGrant={vi.fn()}
      onRevokeGrant={vi.fn()}
      {...overrides}
    />,
  );
}

describe("AdminSupportWorkbench", () => {
  it("shows an initial search prompt before the first submitted search", () => {
    renderWorkbench({ hasSearched: false, results: [], busy: false });

    expect(screen.getByText("이름 또는 이메일로 지원 대상을 검색하세요.")).toBeInTheDocument();
    expect(screen.queryByText("검색 결과가 없습니다.")).not.toBeInTheDocument();
  });

  it("shows no-results copy only after a submitted search returns no results", () => {
    renderWorkbench({ hasSearched: true, query: "없는 사용자", results: [], busy: false });

    expect(screen.getByText("검색 결과가 없습니다.")).toBeInTheDocument();
    expect(screen.queryByText("이름 또는 이메일로 지원 대상을 검색하세요.")).not.toBeInTheDocument();
  });

  it("shows a loading state while a submitted search is running", () => {
    renderWorkbench({ hasSearched: true, query: "지원", results: [], busy: true });

    expect(screen.getByText("지원 대상을 검색하는 중입니다.")).toBeInTheDocument();
    expect(screen.queryByText("검색 결과가 없습니다.")).not.toBeInTheDocument();
  });

  it("renders search before grant form", () => {
    renderWorkbench();

    expect(screen.getByRole("heading", { name: "지원 대상 검색" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "지원 접근 권한 발급" })).not.toBeInTheDocument();
  });

  it("selecting an eligible result reveals grant form without raw id label", async () => {
    const onSelectResult = vi.fn();
    const user = userEvent.setup();
    renderWorkbench({ results: [result], onSelectResult });

    await user.click(screen.getByRole("button", { name: /지원관리자/ }));
    expect(onSelectResult).toHaveBeenCalledWith(result);

    renderWorkbench({ selectedResult: result });
    expect(screen.getByRole("heading", { name: "지원 접근 권한 발급" })).toBeInTheDocument();
    expect(screen.queryByText("Grantee User ID")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "발급" })).toBeDisabled();
  });

  it("revoke button calls callback with grant id", async () => {
    const onRevokeGrant = vi.fn();
    const user = userEvent.setup();
    renderWorkbench({
      onRevokeGrant,
      ledger: [{
        grantId: "grant-1",
        clubId: "club-1",
        clubName: "읽는사이",
        granteeUserId: "user-1",
        granteeDisplayName: "지원관리자",
        granteeMaskedEmail: "a***@example.com",
        scope: "HOST_SUPPORT_READ",
        reason: "ticket",
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
        createdAt: "2026-05-27T10:00:00Z",
        revokedAt: null,
        status: "ACTIVE",
        createdByRole: "OWNER",
      }],
    });

    await user.click(screen.getByRole("button", { name: "권한 취소" }));

    expect(onRevokeGrant).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "권한 취소 확정" }));
    expect(onRevokeGrant).toHaveBeenCalledWith("grant-1");
  });

  it("uses supporting copy for the selected target and ledger metadata", () => {
    renderWorkbench({
      selectedResult: result,
      ledger: [{
        grantId: "grant-1",
        clubId: "club-1",
        clubName: "읽는사이",
        granteeUserId: "user-1",
        granteeDisplayName: "지원관리자",
        granteeMaskedEmail: "a***@example.com",
        scope: "HOST_SUPPORT_READ",
        reason: "고객 문의 재현 지원",
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
        createdAt: "2026-05-27T10:00:00Z",
        revokedAt: null,
        status: "ACTIVE",
        createdByRole: "OWNER",
      }],
    });

    expect(screen.getByText(/^대상: 지원관리자/)).toHaveClass("small");
    expect(screen.getByText(/사용 중 · 고객 문의 재현 지원/)).toHaveClass("small");
  });

  it("renders support risk summary and reason presets for a selected result", async () => {
    const onReasonChange = vi.fn();
    const user = userEvent.setup();
    renderWorkbench({ selectedResult: result, onReasonChange });

    expect(screen.getByRole("heading", { name: "지원 접근 검토" })).toBeInTheDocument();
    const reason = screen.getByRole("textbox", { name: "사유" });
    const review = screen.getByRole("heading", { name: "지원 접근 검토" });
    const issue = screen.getByRole("button", { name: "발급" });
    expect(reason.compareDocumentPosition(review) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(review.compareDocumentPosition(issue) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(issue).toBeDisabled();
    expect(screen.getByText("지원 사유를 입력하세요.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "고객 문의 재현 지원" }));

    expect(onReasonChange).toHaveBeenCalledWith("고객 문의 재현 지원");
  });

  it("keeps grant creation disabled when the risk summary is blocked", () => {
    renderWorkbench({ selectedResult: result, reason: "", expiresAt: "2026-05-27T11:00" });

    expect(screen.getByText("지원 사유를 입력하세요.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "발급" })).toBeDisabled();
  });

  it("shows ready risk summary when reason and expiry are valid", () => {
    const oneHourFromNowDate = new Date(Date.now() + 60 * 60 * 1000);
    const pad = (value: number) => String(value).padStart(2, "0");
    const oneHourFromNow = `${oneHourFromNowDate.getFullYear()}-${pad(oneHourFromNowDate.getMonth() + 1)}-${pad(oneHourFromNowDate.getDate())}T${pad(oneHourFromNowDate.getHours())}:${pad(oneHourFromNowDate.getMinutes())}`;
    renderWorkbench({ selectedResult: result, reason: "고객 문의 재현 지원", expiresAt: oneHourFromNow });

    expect(screen.getByText("지원 접근 권한을 발급할 준비가 되었습니다.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "발급" })).not.toBeDisabled();
  });
});

it.each([
  { owner: false, expiry: 3600000, status: "ACTIVE" },
  { owner: true, expiry: -3600000, status: "ACTIVE" },
  { owner: true, expiry: 3600000, status: "REVOKED" },
])("does not offer an invalid revocation for %o", ({owner, expiry, status}) => {
  renderWorkbench({ canCreateGrant: owner, ledger: [{
    grantId: "grant-1", clubId: "club-1", clubName: "읽는사이", granteeUserId: "user-1",
    granteeDisplayName: "지원 담당", granteeMaskedEmail: "a***@example.com", scope: "HOST_SUPPORT_READ",
    reason: "문의 확인", expiresAt: new Date(Date.now() + expiry).toISOString(),
    createdAt: "2026-05-27T10:00:00Z", revokedAt: null, status, createdByRole: "OWNER",
  }] });
  expect(screen.queryByRole("button", { name: "권한 취소" })).not.toBeInTheDocument();
});
