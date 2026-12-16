import { expect, test } from "@playwright/experimental-ct-react";
import { archiveSessionDetailContractFixture } from "@/tests/unit/api-contract-fixtures";
import { memberSessionDetailReadView } from "@/features/archive/model/session-detail-read-view";
import { MEMBER_READ_SURFACE_CAPABILITIES } from "@/shared/model/read-surface-capabilities";
import MemberSessionDetailPage from "./member-session-detail-page";

const session = memberSessionDetailReadView(
  archiveSessionDetailContractFixture,
  MEMBER_READ_SURFACE_CAPABILITIES,
);

for (const viewport of [
  { name: "desktop", width: 1200 },
  { name: "mobile", width: 320 },
]) {
  test(`MemberSessionDetailPage scopes reading typography on ${viewport.name}`, async ({ mount, page }) => {
    await page.setViewportSize({ width: viewport.width, height: 900 });
    const component = await mount(
      <div className="nr-reader"><MemberSessionDetailPage session={session} /></div>,
    );
    const scope = component.locator(".nr-record");
    const summary = scope.getByText("데이터로 세상을 더 정확하게 보는 태도를 이야기했습니다.");
    const question = scope.getByRole("heading", {
      name: "이 책에서 가장 먼저 밑줄을 그은 문장은 무엇이었나요?",
    });
    const interfaceHeading = scope.getByRole("heading", { name: "그날의 질문", exact: true });
    await scope.getByText("모임 정보와 함께 남긴 글").click();
    const recordHeading = scope.getByRole("heading", { name: "그날의 하이라이트" });

    await expect(scope).toBeVisible();
    await expect(summary).not.toHaveClass(/reading-editorial/);
    await expect(question).not.toHaveClass(/reading-editorial/);
    await expect(interfaceHeading).not.toHaveClass(/reading-editorial/);
    await expect(recordHeading).not.toHaveClass(/mono/);

    if (viewport.name === "mobile") {
      const recordHeadingTypography = await recordHeading.evaluate((element) => {
        const style = getComputedStyle(element);
        return {
          fontFamily: style.fontFamily,
          fontSize: Number.parseFloat(style.fontSize),
        };
      });
      expect(recordHeadingTypography.fontFamily).toContain("Pretendard");
      expect(recordHeadingTypography.fontFamily).not.toContain("JetBrains Mono");
      expect(recordHeadingTypography.fontSize).toBeGreaterThanOrEqual(19);
    }

    const typography = await question.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        fontFamily: style.fontFamily,
        fontSize: Number.parseFloat(style.fontSize),
        lineHeight: Number.parseFloat(style.lineHeight),
        clientWidth: (element as HTMLElement).clientWidth,
        scrollWidth: (element as HTMLElement).scrollWidth,
      };
    });
    expect(typography.fontFamily).toContain("Pretendard");
    expect(typography.fontFamily).not.toContain("Iowan Old Style");
    expect(typography.fontSize).toBeGreaterThanOrEqual(16);
    expect(typography.lineHeight / typography.fontSize).toBeGreaterThanOrEqual(1.6);
    expect(typography.scrollWidth).toBeLessThanOrEqual(typography.clientWidth);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}
