import { expect, test } from "@playwright/experimental-ct-react";
import type { PublicClubView } from "@/features/public/model/public-display-model";
import PublicRecordsPage from "./public-records-page";

const publicRecordsView: PublicClubView = {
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
      bookTitle: "물고기는 존재하지 않는다",
      bookAuthor: "룰루 밀러",
      bookImageUrl: null,
      date: "2026-06-18",
      summary: "분류하려는 마음과 무너지는 질서 사이에서 우리가 서로를 어떻게 이해할 수 있는지 길게 이야기했습니다.",
      highlightCount: 5,
      oneLinerCount: 7,
    },
    {
      sessionId: "00000000-0000-0000-0000-000000000302",
      sessionNumber: 7,
      bookTitle: "가난한 찰리의 연감",
      bookAuthor: "찰리 멍거",
      bookImageUrl: null,
      date: "2026-05-21",
      summary: "판단의 습관, 오래 버티는 배움, 투자보다 넓은 삶의 태도를 함께 정리했습니다.",
      highlightCount: 3,
      oneLinerCount: 4,
    },
    {
      sessionId: "00000000-0000-0000-0000-000000000303",
      sessionNumber: 6,
      bookTitle: "팩트풀니스",
      bookAuthor: "한스 로슬링",
      bookImageUrl: null,
      date: "2026-04-16",
      summary: "데이터를 보는 습관과 불안을 줄이는 질문을 공개 가능한 요약으로 남겼습니다.",
      highlightCount: 2,
      oneLinerCount: 3,
    },
  ],
};

test("PublicRecordsPage renders public record index", async ({ mount, page }) => {
  await page.setViewportSize({ width: 480, height: 860 });
  const component = await mount(
    <div className="nr-reader nr-public" style={{ width: 480 }}>
      <PublicRecordsPage
        data={publicRecordsView}
        publicBasePath="/clubs/reading-sai"
        routePathname="/clubs/reading-sai/records"
        routeSearch=""
      />
    </div>,
  );

  await expect(component).toHaveScreenshot("public-records-index.png");
});

for (const viewport of [
  { name: "desktop", width: 1200 },
  { name: "mobile", width: 320 },
]) {
  test(`PublicRecordsPage keeps public record typography readable on ${viewport.name}`, async ({ mount, page }) => {
    await page.setViewportSize({ width: viewport.width, height: 800 });
    const component = await mount(
      <div className="nr-reader nr-public">
        <PublicRecordsPage
          data={publicRecordsView}
          publicBasePath="/clubs/reading-sai"
          routePathname="/clubs/reading-sai/records"
          routeSearch=""
        />
      </div>,
    );
    const title = component.locator(".public-record-index-row__title").first();
    await expect(component.locator(".public-record-index-row__summary, .public-record-index-row__counts")).toHaveCount(0);
    await expect(component.locator(".public-record-index-row__meta").first()).toHaveText(/회.*월.*일/);
    const author = component.locator(".public-record-index-row__author").first();
    const interfaceHeading = component.getByRole("heading", { name: "발행된 기록" });

    await expect(title).toHaveClass(/editorial/);
    await expect(title).not.toHaveClass(/reading-editorial/);
    await expect(author).toHaveClass(/body/);
    await expect(author).not.toHaveClass(/reading-editorial/);
    await expect(interfaceHeading).not.toHaveClass(/reading-editorial/);

    const publicCopyMetrics = await Promise.all(
      (
        [
          ["title", title],
          ["author", author],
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
    for (const metrics of publicCopyMetrics) {
      expect(metrics.fontFamily, metrics.name).toContain("Pretendard");
      expect(metrics.fontFamily, metrics.name).not.toContain("Iowan Old Style");
      expect(metrics.fontSize, metrics.name).toBeGreaterThanOrEqual(16);
      if (metrics.name === "author") {
        expect(metrics.fontSize, metrics.name).toBeLessThanOrEqual(17);
      }
      const ratio = metrics.name === "title" ? 1.16 : 1.46;
      expect(metrics.lineHeightRatio, metrics.name).toBeCloseTo(ratio, 2);
      expect(metrics.scrollWidth, metrics.name).toBeLessThanOrEqual(metrics.clientWidth);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}
