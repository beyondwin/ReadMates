import { expect, test } from "@playwright/test";
import { cleanupGeneratedSessions, loginWithGoogleFixture, resetSeedGoogleLogins, runMysql } from "./readmates-e2e-db";

const app = "/clubs/reading-sai/app/host/sessions";
const host = "host@example.com";

test("the host imports just the times, can cancel, and saves a new private draft", async ({ page }, info) => {
  cleanupGeneratedSessions();
  resetSeedGoogleLogins([host]);
  try {
    await loginWithGoogleFixture(page, host);
    await page.goto(app + "/new");
    await page.getByLabel("모임 제목").fill("달빛 독서");
    await page.getByLabel("책 제목").fill("어린 왕자");
    await page.getByLabel("저자", { exact: true }).fill("생텍쥐페리");
    await page.getByLabel("시작 시간").fill("17:00");
    await page.getByLabel("종료 시간").fill("18:30");
    const date = await page.getByLabel("모임 날짜").inputValue();
    const deadline = await page.getByLabel("질문 제출 마감").inputValue();
    await page.getByRole("button", { name: "지난 모임 시간 가져오기" }).click();
    const first = page.locator(".nr-previous-time button").filter({ hasText: /회 ·/ }).first();
    await expect(first).toBeVisible();
    const times = (await first.innerText()).match(/\d{2}:\d{2}/g)!;
    expect(times).toHaveLength(2);
    await first.click();
    await page.locator(".nr-previous-time").getByRole("button", { name: "취소" }).click();
    await expect(page.getByLabel("시작 시간")).toHaveValue("17:00");
    await expect(page.getByLabel("종료 시간")).toHaveValue("18:30");
    await first.click();
    for (const width of [320, 390, 1360]) {
      await page.setViewportSize({ width, height: width === 1360 ? 880 : 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
      await page.screenshot({ path: info.outputPath("take-times-" + width + ".png"), fullPage: true });
    }
    await page.getByRole("button", { name: "시간만 적용" }).click();
    await expect(page.getByLabel("시작 시간")).toHaveValue(times[0]);
    await expect(page.getByLabel("종료 시간")).toHaveValue(times[1]);
    await expect(page.getByLabel("모임 날짜")).toHaveValue(date);
    await expect(page.getByLabel("질문 제출 마감")).toHaveValue(deadline);
    const saved = page.waitForResponse((res) => res.request().method() === "POST" && res.url().includes("/host/sessions?"));
    await page.getByRole("button", { name: "모임 정보 저장" }).click();
    const result = await saved;
    expect(result.ok()).toBe(true);
    expect(result.request().postDataJSON()).toMatchObject({
      bookTitle: "어린 왕자", bookAuthor: "생텍쥐페리", title: "달빛 독서", date, startTime: times[0], endTime: times[1],
      meetingUrl: "", meetingPasscode: "",
    });
    await expect(page).toHaveURL(/\/host\/sessions\/[^/]+\/edit/);
    expect(runMysql("select state,access_scope from sessions where number >= 7 and title='달빛 독서'"))
      .toContain("DRAFT\tHOST_ONLY");
    await page.getByRole("tab", { name: "기본 정보" }).click();
    await expect(page.getByLabel("종료 시간")).toHaveValue(times[1]);
    await expect(page.getByRole("button", { name: "지난 모임 시간 가져오기" })).toHaveCount(0);
  } finally {
    cleanupGeneratedSessions();
    resetSeedGoogleLogins([host]);
  }
});
