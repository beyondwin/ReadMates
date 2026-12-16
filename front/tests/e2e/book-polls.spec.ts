import { test, expect } from "@playwright/test";
import { loginWithGoogleFixture, resetSeedGoogleLogins, runMysql } from "./readmates-e2e-db";

const home = "/clubs/reading-sai/app";
const host = "host@example.com";
const reader = "member1@example.com";
const url = home + "/book-polls";
const clearPolls = () => runMysql("delete from book_polls where club_id='00000000-0000-0000-0000-000000000001'");

test("members recommend without voting, change votes and the host chooses without creating a meeting", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(90_000);
  clearPolls();
  resetSeedGoogleLogins([host, reader]);
  const member = await browser.newPage({ viewport: { width: 390, height: 844 } });
  try {
    await loginWithGoogleFixture(page, host);
    await page.goto(home + "/host/sessions");
    await page.getByRole("link", { name: "다음 책 고르기" }).first().click();
    await expect(page).toHaveURL(new RegExp(url + "$"));
    await page.getByLabel("독서 예정일").fill("2098-11-30");
    await page.getByLabel(/투표 마감/).fill("2098-11-20T16:00");
    for (const [i, title, author] of [
      [0, "어린 왕자", "생텍쥐페리"],
      [1, "모순", "양귀자"],
    ] as const) {
      await page.getByLabel("책 제목").nth(i).fill(title);
      await page.getByLabel("저자").nth(i).fill(author);
    }
    await page.getByRole("button", { name: "투표 시작" }).click();
    await expect(page.getByRole("button", { name: /모순/ })).toBeVisible();
    await loginWithGoogleFixture(member, reader);
    await member.goto(home + "/notes");
    await member.getByRole("link", { name: "다음 책 고르기" }).first().click();
    const first = member.getByRole("button", { name: /어린 왕자/ });
    const second = member.getByRole("button", { name: /모순/ });
    await first.click();
    await expect(first).toContainText("내 선택 · 1표");
    await second.click();
    await expect(first).toContainText("0표");
    await second.click();
    await expect(second).toHaveAttribute("aria-pressed", "false");
    await first.click();
    await expect(first).toContainText("내 선택 · 1표");
    const recommend = member.getByRole("button", { name: "추천", exact: true });
    const dialog = member.getByRole("dialog", { name: "다음 책 추천" });
    const add = dialog.getByRole("button", { name: "후보에 추가" });
    const title = dialog.getByLabel("책 제목");
    const author = dialog.getByLabel("저자");
    const candidates = (target: URL) => /^\/api\/bff\/api\/book-polls\/[^/]+\/candidates$/.test(target.pathname);
    const writes: string[] = [];
    member.on("request", request => {
      const path = new URL(request.url());
      if (path.pathname.startsWith("/api/bff/api/book-polls/") && request.method() !== "GET")
        writes.push(request.method() + " " + path.pathname.split("/").at(-1));
    });
    await recommend.click();
    await title.fill("어린왕자");
    await author.fill("생텍쥐페리");
    await add.click();
    await expect(dialog.getByRole("alert")).toContainText("이미 후보");
    expect(writes).toEqual([]);
    await title.fill("여행의 이유");
    await author.fill("김영하");
    await member.route(candidates, route => route.fulfill({ status: 503, json: { code: "UNAVAILABLE" } }), { times: 1 });
    await add.click();
    await expect(dialog.getByRole("alert")).toContainText("저장 결과");
    await expect(title).toHaveValue("여행의 이유");
    await expect(author).toHaveValue("김영하");
    const sent = member.waitForResponse(res => candidates(new URL(res.url())));
    await add.click();
    const result = await sent;
    expect(result.ok()).toBe(true);
    expect(new URL(result.url()).searchParams.get("clubSlug")).toBe("reading-sai");
    expect(result.request().postDataJSON()).toEqual({ title: "여행의 이유", author: "김영하" });
    expect((await result.json()).poll.books[2]).toEqual({ title: "여행의 이유", author: "김영하", position: 3, votes: 0 });
    await expect(recommend).toBeFocused();
    await expect(first).toContainText("내 선택 · 1표");
    await expect(member.getByRole("button", { name: /여행의 이유/ })).toHaveAttribute("aria-pressed", "false");
    expect(writes).toEqual(["POST candidates", "POST candidates"]);
    await member.reload();
    for (const width of [320, 390, 1360]) {
      await member.setViewportSize({ width, height: width === 1360 ? 880 : 844 });
      await expect(first).toBeVisible();
      await member.evaluate(() => document.fonts.ready);
      expect(await member.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      await member.screenshot({ path: info.outputPath("ballot-" + width + ".png") });
      await recommend.click();
      await expect(title).toBeFocused();
      expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
      await member.screenshot({ path: info.outputPath("recommend-" + width + ".png") });
      await title.fill("취소할 책");
      await member.keyboard.press("Escape");
      await expect(recommend).toBeFocused();
    }
    await recommend.click();
    await expect(title).toHaveValue("");
    await dialog.getByRole("button", { name: "닫기" }).click();
    await expect(recommend).toBeFocused();
    await page.reload();
    await expect(page.getByRole("button", { name: /어린 왕자/ })).toContainText("1표");
    await expect(page.getByText(/내 선택/)).toHaveCount(0);
    await expect(page.getByRole("button", { name: /여행의 이유/ })).toContainText("0표");
    await page.getByRole("button", { name: "추천", exact: true }).click();
    await page.getByLabel("책 제목").fill("방랑자들");
    await page.getByLabel("저자").fill("올가 토카르추크");
    await page.getByRole("button", { name: "후보에 추가" }).click();
    await expect(page.getByRole("button", { name: /방랑자들/ })).toContainText("0표");
    // A second reader's recommendation dialog can remain open while the host closes the poll.
    await recommend.click();
    await title.fill("늦은 추천");
    await author.fill("독자");
    await page.getByRole("button", { name: "투표 마감하기" }).click();
    await page.getByRole("button", { name: "지금 마감" }).click();
    await expect(page.getByText(/결과를 보고 한 권/)).toBeVisible();
    await expect(page.getByRole("button", { name: "추천", exact: true })).toHaveCount(0);
    if (await add.isVisible()) await add.click();
    await expect(dialog.getByRole("alert")).toContainText("마감");
    await dialog.getByRole("button", { name: "닫기" }).click();
    await expect(recommend).toHaveCount(0);
    await expect(member.getByRole("heading", { name: /11월 30일/ })).toBeFocused();
    await expect(member.getByText("늦은 추천")).toHaveCount(0);
    await page.getByRole("button", { name: /모순/ }).click();
    const choose = page.getByRole("button", { name: "이 책으로 결정" });
    await expect(choose).toBeDisabled();
    await page.getByLabel(/이 책을 고른 이유/).fill("함께 빌릴 수 있는 책이에요.");
    await choose.click();
    await page.getByRole("link", { name: "다음 모임에 입력" }).click();
    await expect(page).toHaveURL(new RegExp(home + "/host/sessions/new"));
    await expect(page.getByRole("heading", { name: "새 모임 만들기" })).toBeVisible();
    await expect(page.getByLabel("책 제목")).toHaveValue("모순");
    await expect(page.getByLabel("저자")).toHaveValue("양귀자");
  } finally {
    await member.close();
    clearPolls();
    resetSeedGoogleLogins([host, reader]);
  }
});
