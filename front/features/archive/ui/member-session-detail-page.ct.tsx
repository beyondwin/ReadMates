import { expect, test } from "@playwright/experimental-ct-react";
import { archiveSessionDetailContractFixture } from "@/tests/unit/api-contract-fixtures";
import MemberSessionDetailPage from "./member-session-detail-page";

for (const viewport of [
  { name: "desktop", width: 1200, scope: ".desktop-only", expectedLineHeight: 1.65 },
  { name: "mobile", width: 320, scope: ".mobile-only", expectedLineHeight: 1.7 },
]) {
  test(`MemberSessionDetailPage scopes reading typography on ${viewport.name}`, async ({ mount, page }) => {
    await page.setViewportSize({ width: viewport.width, height: 900 });
    const component = await mount(
      <MemberSessionDetailPage session={archiveSessionDetailContractFixture} />,
    );
    const scope = component.locator(viewport.scope);
    const summary = scope.getByText("데이터로 세상을 더 정확하게 보는 태도를 이야기했습니다.");
    const question = scope.getByRole("heading", {
      name: "이 책에서 가장 먼저 밑줄을 그은 문장은 무엇이었나요?",
    });
    const interfaceHeading = scope.getByRole("heading", { name: "함께 남긴 질문", exact: true });

    await expect(scope).toBeVisible();
    await expect(summary).toHaveClass(/reading-editorial/);
    await expect(question).toHaveClass(/reading-editorial/);
    await expect(interfaceHeading).not.toHaveClass(/reading-editorial/);

    const typography = await question.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        fontFamily: style.fontFamily,
        fontSize: Number.parseFloat(style.fontSize),
        lineHeight: Number.parseFloat(style.lineHeight),
      };
    });
    expect(typography.fontFamily).toContain("ui-serif");
    expect(typography.lineHeight / typography.fontSize).toBeCloseTo(viewport.expectedLineHeight, 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}
