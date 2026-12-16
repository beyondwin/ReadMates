import { expect, test } from "@playwright/experimental-ct-react";
import type { Locator } from "@playwright/test";
import { AdminSupportWorkbench, type AdminSupportWorkbenchProps } from "./admin-support-workbench";

test.use({ timezoneId: "UTC" });

const sizeOf = (locator: Locator) =>
  locator.evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));

const selectedSupportProps: AdminSupportWorkbenchProps = {
  clubs: [
    { clubId: "00000000-0000-0000-0000-000000000001", name: "읽는사이" },
    { clubId: "00000000-0000-0000-0000-000000000002", name: "밤의 독서실" },
  ],
  selectedClubId: "00000000-0000-0000-0000-000000000001",
  query: "지원 대상",
  results: [
    {
      subjectId: "00000000-0000-0000-0000-00000000a001",
      displayName: "지원 대상",
      maskedEmail: "su***@example.com",
      kind: "USER",
      platformAdminRole: null,
      platformAdminStatus: null,
      clubMembershipSummary: [
        {
          clubId: "00000000-0000-0000-0000-000000000001",
          clubName: "읽는사이",
          role: "HOST",
          status: "ACTIVE",
        },
      ],
      grantEligible: true,
      grantBlockedReason: null,
    },
  ],
  selectedResult: {
    subjectId: "00000000-0000-0000-0000-00000000a001",
    displayName: "지원 대상",
    maskedEmail: "su***@example.com",
    kind: "USER",
    platformAdminRole: null,
    platformAdminStatus: null,
    clubMembershipSummary: [
      {
        clubId: "00000000-0000-0000-0000-000000000001",
        clubName: "읽는사이",
        role: "HOST",
        status: "ACTIVE",
      },
    ],
    grantEligible: true,
    grantBlockedReason: null,
  },
  hasSearched: true,
  ledger: [
    {
      grantId: "00000000-0000-0000-0000-00000000b001",
      clubId: "00000000-0000-0000-0000-000000000001",
      clubName: "읽는사이",
      granteeUserId: "00000000-0000-0000-0000-00000000a001",
      granteeDisplayName: "지원 대상",
      granteeMaskedEmail: "su***@example.com",
      scope: "HOST_SUPPORT_READ",
      reason: "고객 문의 재현 지원",
      expiresAt: "2026-06-25T12:00:00Z",
      createdAt: "2026-06-25T09:00:00Z",
      revokedAt: null,
      status: "ACTIVE",
      createdByRole: "OWNER",
    },
  ],
  reason: "고객 문의 재현 지원",
  expiresAt: "2026-06-25T18:00",
  busy: false,
  error: null,
  canCreateGrant: true,
  onQueryChange: () => undefined,
  onSearch: async () => undefined,
  onSelectResult: () => undefined,
  onClubChange: () => undefined,
  onReasonChange: () => undefined,
  onExpiresAtChange: () => undefined,
  onCreateGrant: async () => undefined,
  onRevokeGrant: async () => undefined,
};

test("AdminSupportWorkbench renders selected support grant risk review", async ({ mount, page }) => {
  await page.setViewportSize({ width: 480, height: 900 });
  await page.clock.setFixedTime(new Date("2026-06-25T09:30:00Z"));

  const component = await mount(
    <div className="nr-reader nr-admin" style={{ paddingInline: 20 }}>
      <main className="admin-shell__main">
        <AdminSupportWorkbench {...selectedSupportProps} />
      </main>
    </div>,
  );

  await expect(component.getByText("지원 접근 권한을 발급할 준비가 되었습니다.")).toBeVisible();
  await expect(component.getByRole("button", { name: "발급" })).toBeEnabled();
  expect(await component.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  expect(await sizeOf(component.locator(".label").first())).toBeGreaterThanOrEqual(14);
  expect(await sizeOf(component.locator(".admin-support-workbench__results em").first())).toBeGreaterThanOrEqual(14);
  expect(await sizeOf(component.locator(".admin-support-workbench__ledger-row .small").first())).toBeGreaterThanOrEqual(14);
  expect(await sizeOf(component.getByRole("button", { name: "발급" }))).toBeGreaterThanOrEqual(14);
  await expect(component).toHaveScreenshot("admin-support-workbench-selected.png");
});
