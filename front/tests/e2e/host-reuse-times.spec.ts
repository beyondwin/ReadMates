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
    await page.getByRole("button", { name: "지난 모임 일정 가져오기" }).click();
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
    await expect(page.getByRole("button", { name: "지난 모임 일정 가져오기" })).toHaveCount(0);
  } finally {
    cleanupGeneratedSessions();
    resetSeedGoogleLogins([host]);
  }
});

test("choosing a previous weekday changes one draft and recomputes its deadline", async ({ page }, info) => {
  cleanupGeneratedSessions();
  resetSeedGoogleLogins([host]);
  try {
    await loginWithGoogleFixture(page, host);
    await page.goto(app + "/new");
    await page.getByLabel("모임 제목").fill("다시 만나는 저녁");
    await page.getByLabel("책 제목").fill("시간의 지도");
    await page.getByLabel("저자", { exact: true }).fill("봄");
    const initialDate = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    await page.getByLabel("모임 날짜").fill(initialDate);
    await page.getByLabel("장소", { exact: true }).fill("이번 모임 장소");
    await page.getByRole("button", { name: "지난 모임 일정 가져오기" }).click();
    const first = page.locator(".nr-previous-time button").filter({ hasText: /회 ·/ }).first();
    const original = await first.innerText();
    const past = original.match(/\d{4}-\d{2}-\d{2}/)![0];
    const times = original.match(/\d{2}:\d{2}/g)!;
    await first.click();
    const preview = page.getByRole("region", { name: "지난 모임 일정 확인" });
    const days = preview.getByRole("radio");
    await expect(days).toHaveCount(5);
    await expect(days.first()).toBeChecked();
    await days.nth(2).check();
    const chosen = await days.nth(2).inputValue();
    expect(new Date(chosen).getUTCDay()).toBe(new Date(past).getUTCDay());
    const limit = new Date(Date.parse(chosen) - 86400000).toISOString().slice(0, 10);
    await expect(preview).toContainText(limit.slice(5) + " 23:59");
    await expect(page.getByLabel("모임 날짜")).toHaveValue(initialDate);
    for (const width of [320, 390, 1360]) {
      await page.setViewportSize({ width, height: 920 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await preview.evaluate(element => element.scrollIntoView({ block: "center", behavior: "instant" }));
      await preview.screenshot({ path: info.outputPath("weekday-" + width + ".png") });
    }
    await page.setViewportSize({width:390,height:844});
    await preview.getByRole("button", { name: "날짜와 시간 적용" }).click();
    await expect(page.getByLabel("모임 날짜")).toHaveValue(chosen);
    await expect(page.getByLabel("질문 제출 마감")).toHaveValue(limit.slice(5) + " 23:59까지");
    const save = page.getByRole("button", { name: "모임 정보 저장" });
    await save.evaluate(element => element.scrollIntoView({ block: "center", behavior: "instant" }));
    await expect(save).toBeInViewport({ ratio: 1 });
    await save.click({ trial: true });
    await page.screenshot({ path: info.outputPath("applied.png"), fullPage: true });
    const saving = page.waitForResponse(r => r.request().method() === "POST" && r.url().includes("/host/sessions?"));
    await save.click();
    const response = await saving;
    expect(response.status()).toBe(201);
    expect(response.request().postDataJSON()).toMatchObject({
      date: chosen, questionDeadlineAt: limit + "T23:59:00+09:00", startTime: times[0], endTime: times[1],
      bookTitle: "시간의 지도", bookAuthor: "봄", title: "다시 만나는 저녁", locationLabel: "이번 모임 장소",
      meetingUrl: "", meetingPasscode: "",
    });
    await expect(page).toHaveURL(/\/host\/sessions\/[^/]+\/edit/);
    await page.reload();
    await page.getByRole("tab", { name: "기본 정보" }).click();
    await expect(page.getByLabel("모임 날짜")).toHaveValue(chosen);
    await expect(page.getByLabel("질문 제출 마감")).toHaveValue(limit.slice(5) + " 23:59까지");
    expect(runMysql("select state,access_scope from sessions where number>=7 and title='다시 만나는 저녁'"))
      .toContain("DRAFT\tHOST_ONLY");
  } finally {
    cleanupGeneratedSessions();
    resetSeedGoogleLogins([host]);
  }
});
