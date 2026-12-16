import { test, expect } from "@playwright/test";
import { loginWithGoogleFixture, resetSeedGoogleLogins } from "./readmates-e2e-db";

test("return from the exact archived question to the reader's filtered, expanded book", async ({ page }, info) => {
  const reader = "member1@example.com";
  const app = "/clubs/reading-sai/app";
  resetSeedGoogleLogins([reader]);
  try {
    await loginWithGoogleFixture(page, reader);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(app + "/me/reading?view=books");
    const keyword = page.getByRole("searchbox", { name: "내 기록 검색" });
    const kind = page.getByLabel("기록 종류");
    const year = page.getByLabel("모임 연도");
    await keyword.fill("팩트풀니스");
    await kind.selectOption("질문");
    const book = page.getByRole("button", { name: /팩트풀니스/ });
    const date = await book.locator("time").getAttribute("datetime");
    const selectedYear = date!.slice(0, 4);
    await year.selectOption(selectedYear);
    await book.click();
    const original = page.getByRole("link", { name: "2번째 질문 원문 보기" });
    const href = await original.getAttribute("href");
    expect(href).toMatch(/^\/clubs\/reading-sai\/app\/sessions\/[^?]+\?session=[^&]+&qid=[^&]+$/);
    await original.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("book.png") });
    for (const viaBrowser of [true, false]) {
      await original.click();
      const target = page.locator("#questions h3:focus");
      await expect(target).toContainText("다시 읽는다면 어느 부분부터");
      await expect(target).toBeInViewport();
      expect(page.url()).not.toContain(encodeURIComponent("팩트풀니스"));
      await page.screenshot({ path: info.outputPath("original.png") });
      if (viaBrowser) await page.goBack();
      else await page.getByRole("link", { name: "책으로 보기 돌아가기" }).click();
      await expect(original).toBeFocused();
      await expect(original).toBeInViewport();
      await expect(year).toHaveValue(selectedYear);
      await expect(kind).toHaveValue("질문");
      await expect(keyword).toHaveValue("팩트풀니스");
      await expect(book).toHaveAttribute("aria-expanded", "true");
    }
    await page.goto(href!.replace(/qid=.*/, "qid=missing"));
    await expect(page.getByText("이 질문의 원문을 찾을 수 없어요.")).toBeVisible();
  } finally {
    resetSeedGoogleLogins([reader]);
  }
});
