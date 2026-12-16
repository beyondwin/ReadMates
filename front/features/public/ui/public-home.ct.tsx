import { expect, test } from "@playwright/experimental-ct-react";
import type { PublicClubView, PublicSessionDetailView } from "@/features/public/model/public-display-model";
import PublicHome from "./public-home";
import PublicSession from "./public-session";

const publicHomeView: PublicClubView = {
  clubName: "읽는사이",
  tagline: "작게 읽고 깊게 나누는 독서모임",
  about: "서로의 질문과 문장을 따라 천천히 읽는 모임입니다.",
  stats: {
    sessions: 8,
    books: 8,
    members: 12,
  },
  recentSessions: [
    {
      sessionId: "00000000-0000-0000-0000-000000000301",
      sessionNumber: 8,
      bookTitle: "긴 한국어 제목과 An Expansive English Title",
      bookAuthor: "테스트 저자",
      bookImageUrl: null,
      date: "2026-06-18",
      summary:
        "기록의 문장이 작은 화면에서도 잘리지 않고 자연스럽게 이어지도록 충분히 긴 한국어와 English words를 함께 둡니다.",
      highlightCount: 5,
      oneLinerCount: 7,
    },
  ],
};

const publicSessionView: PublicSessionDetailView = {
  sessionId: "00000000-0000-0000-0000-000000000301",
  sessionNumber: 8,
  bookTitle: "긴 한국어 제목과 An Expansive English Title",
  bookAuthor: "테스트 저자",
  bookImageUrl: null,
  date: "2026-06-18",
  summary: "회차 전체를 아우르는 긴 요약은 공공 기록에서 다른 본문과 같은 읽기 크기를 유지해야 합니다.",
  highlights: [
    {
      text: "긴 하이라이트 문장도 독자가 작은 화면과 큰 화면에서 부담 없이 읽을 수 있는 본문 크기를 유지해야 합니다.",
      sortOrder: 1,
      authorName: "테스트 독자",
      authorShortName: "테",
      avatarKey: "cloud-green-book",
    },
  ],
  oneLiners: [
    {
      text: "긴 한줄평도 같은 본문 크기 범위 안에서 자연스럽게 줄바꿈됩니다.",
      authorName: "테스트 멤버",
      authorShortName: "테",
      avatarKey: "cloud-green-book",
    },
  ],
};

test("PublicSession keeps long public copy within the body scale", async ({ mount, page }) => {
  await page.setViewportSize({ width: 1200, height: 900 });
  const component = await mount(<div className="nr-reader nr-public"><PublicSession session={publicSessionView} /></div>);
  await component.locator(".nr-public-extras > summary").click();
  const longCopyMetrics = await Promise.all(
    (
      [
        ["session summary", component.locator(".public-session-summary-text")],
        ["highlight quote", component.locator(".public-note-highlight-row__quote")],
        ["one-liner quote", component.locator(".public-note-oneliner-card__quote")],
      ] as const
    ).map(async ([name, locator]) => ({
      name,
      ...(await locator.evaluate((element) => {
        const node = element as HTMLElement;
        const style = getComputedStyle(node);
        return {
          fontFamily: style.fontFamily,
          fontSize: Number.parseFloat(style.fontSize),
          lineHeightRatio: Number.parseFloat(style.lineHeight) / Number.parseFloat(style.fontSize),
          clientWidth: node.clientWidth,
          scrollWidth: node.scrollWidth,
        };
      })),
    })),
  );

  for (const metrics of longCopyMetrics) {
    expect(metrics.fontFamily, metrics.name).toContain("Pretendard");
    expect(metrics.fontSize, metrics.name).toBeGreaterThanOrEqual(16);
    expect(metrics.fontSize, metrics.name).toBeLessThanOrEqual(17);
    expect(metrics.lineHeightRatio, metrics.name).toBeGreaterThanOrEqual(1.6);
    expect(metrics.scrollWidth, metrics.name).toBeLessThanOrEqual(metrics.clientWidth);
  }
});

for (const width of [320, 390, 1360]) {
  test(`PublicHome shows long names and restores invitation focus at ${width}px`, async ({ mount, page }) => {
    await page.setViewportSize({ width, height: 844 });
    const club = { name: publicHomeView.clubName, description: publicHomeView.tagline, basePath: "" };
    const component = await mount(
      <div className="nr-reader">
        <PublicHome clubs={[club, { ...club, name: "긴 이름 " + "Reading".repeat(25), basePath: "/clubs/second" }]} />
      </div>,
    );
    const trigger = component.getByRole("button", { name: "받은 초대장 열기" });
    await trigger.click();
    await expect(component.getByRole("dialog")).toContainText("받은 메시지에서 초대 링크를 열어 주세요.");
    await component.getByRole("button", { name: "닫기" }).click();
    await expect(trigger).toBeFocused();
    await trigger.press("Enter");
    await expect(component.getByRole("dialog")).toBeVisible();
    const login = component.getByRole("dialog").getByRole("link", { name: "기존 멤버 로그인" });
    await expect(login).toBeFocused();
    await expect(login).toHaveCSS("text-decoration-line", "underline");
    await expect(login).toHaveCSS("border-top-width", "0px");
    await expect(login).toHaveCSS("color", "rgb(195, 46, 22)");
    await expect(login).toHaveCSS("outline-color", "rgb(195, 46, 22)");
    await expect(login).toHaveCSS("box-shadow", "none");
    await page.keyboard.press("Tab");
    await expect(component.getByRole("button", { name: "닫기" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(component.locator(".nr-clubs a").first()).toBeFocused();
    await expect(component.getByRole("heading", { level: 3 })).toHaveCount(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect(await trigger.evaluate((node) => getComputedStyle(node).backgroundColor)).toBe("rgb(195, 46, 22)");
  });
}
