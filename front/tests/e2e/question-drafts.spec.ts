import { test, expect, type Page } from "@playwright/test";
import {
  cleanupGeneratedSessions, createOpenSessionFixture, loginWithGoogleFixture, resetSeedGoogleLogins, runMysql,
} from "./readmates-e2e-db";

const home = "/clubs/reading-sai/app";
const editor = home + "/session/current?panel=write";
const field = (page: Page) => page.getByRole("textbox", { name: "질문 1 내용" });
const reader = "member1@example.com";

test.beforeEach(async ({ page }) => {
  cleanupGeneratedSessions();
  resetSeedGoogleLogins([reader]);
  const sessionId = createOpenSessionFixture({ accessScope: "GUEST_READABLE", bookTitle: "어린 왕자" });
  runMysql(`insert into session_participants (id,club_id,session_id,membership_id,rsvp_status,attendance_status,participation_status)
    select uuid(),s.club_id,s.id,m.id,'GOING','UNKNOWN','ACTIVE'
    from sessions s join memberships m on s.club_id=m.club_id
    where s.id='${sessionId}' and m.status='ACTIVE'`);
  await loginWithGoogleFixture(page, reader);
  await page.setViewportSize({ width: 390, height: 844 });
});

test.afterEach(() => {
  cleanupGeneratedSessions();
  resetSeedGoogleLogins([reader]);
});

test("비공개 질문을 복원하고 두 창의 충돌을 확인한 뒤 한 번만 등록한다", async ({ page }, info) => {
  const other = await page.context().newPage();
  const original = "어떤 말이 여우의 마음을 바꾸었을까요?";
  const revised = "어른이 되면 왜 별을 세고 싶어질까요?";
  try {
    await page.goto(editor);
    await field(page).fill(original);
    await expect(page.getByText("나만 볼 수 있게 임시 저장했어요.")).toBeVisible();
    await page.reload();
    await expect(field(page)).toHaveValue(original);
    await page.goto(home);
    await expect(page.getByText(original)).toHaveCount(0);
    const resume = page.getByRole("link", { name: "질문 이어 쓰기" });
    await expect(resume).toBeVisible();
    await expect(page.getByText("나만 보는 초안")).toBeVisible();
    await expect(page.locator(".nr-draft-progress")).toContainText("등록");
    await expect(page.locator("html")).toHaveJSProperty("scrollWidth", 390);
    await page.screenshot({ path: info.outputPath("resume390.png"), fullPage: true });
    await resume.click();
    await expect(field(page)).toHaveValue(original);
    await other.goto(editor);
    await expect(field(other)).toHaveValue(original);
    await field(other).fill(revised);
    await expect(other.getByText("나만 볼 수 있게 임시 저장했어요.")).toBeVisible();
    await field(page).fill("다른 결말도 가능했을까요?");
    const comparison = page.locator(".nr-draft-compare");
    await expect(comparison).toContainText(revised);
    await expect(comparison).toContainText("다른 결말");
    for (const width of [320, 390, 1360]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      await page.screenshot({ path: info.outputPath("conflict" + width + ".png"), fullPage: true });
    }
    await comparison.getByRole("button", { name: "다른 곳의 글 열기" }).click();
    await expect(field(page)).toHaveValue(revised);
    await page.getByRole("button", { name: "질문 남기기" }).click();
    await expect(page.getByText("질문 저장됨")).toBeVisible();
    await page.reload();
    await expect(field(page)).toHaveValue(revised);
    await expect(page.getByRole("button", { name: "초안 지우기" })).toHaveCount(0);
    await page.getByRole("link", { name: /모임 질문 보기/ }).click();
    await expect(page.locator(".nr-question-pick").filter({ hasText: revised })).toHaveCount(1);
  } finally {
    await other.close();
  }
});

test("저장 실패를 표시하고 재시도한 초안을 지우면 다시 불러오지 않는다", async ({ page }) => {
  await page.goto(editor);
  await expect(field(page)).toBeVisible();
  const path = "**/me/preparation-drafts/questions**";
  await page.route(path, route => route.abort(), { times: 1 });
  await field(page).fill("원고를 다시 읽을까요?");
  await expect(page.getByRole("alert")).toContainText("저장하지 못했어요");
  await page.getByRole("button", { name: "초안으로 다시 저장" }).click();
  await expect(page.getByText("나만 볼 수 있게 임시 저장했어요.")).toBeVisible();
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "초안 지우기" }).click();
  await expect(field(page)).toHaveValue("");
  await page.reload();
  await expect(field(page)).toHaveValue("");
  await expect(page.getByRole("button", { name: "초안 지우기" })).toHaveCount(0);
});

test("질문판은 원고를 요청하지 않고 같은 문장의 순서를 바꿔도 ID와 생각이 함께 이동한다", async ({ page, baseURL }) => {
  const current = "/api/bff/api/sessions/current";
  const slug = "?clubSlug=reading-sai";
  const text = "여우에게 길들인다는 말은 어떤 뜻이었을까요?";
  for (let priority = 1; priority <= 5; priority++) {
    const response = await page.request.post(current + "/questions" + slug, {
      headers: { Origin: new URL(baseURL!).origin },
      data: { priority, text, draftThought: "처음 쓴 생각 " + priority },
    });
    expect(response.status()).toBe(201);
  }
  async function list() {
    const result = await (await page.request.get(current + slug)).json();
    return result.currentSession.myQuestions as Array<{ questionId: string; draftThought: string; questionVersion: number }>;
  }
  const before = await list();
  expect(before).toHaveLength(5);
  let reads = 0;
  page.on("request", request => {
    if (request.url().includes("/me/preparation-drafts/questions") && request.method() === "GET") reads++;
  });
  await page.goto(home + "/session/current?panel=board");
  await expect(page.locator(".nr-question-pick")).toHaveCount(5);
  expect(reads).toBe(0);
  await page.getByRole("link", { name: "질문 쓰기" }).click();
  await expect(field(page)).toHaveValue(text);
  expect(reads).toBe(1);
  for (let last = 5; last > 1; last--) {
    await page.getByRole("button", { name: "질문 1", exact: true }).click();
    for (let i = 1; i < last; i++) {
      await page.getByRole("button", { name: "뒤로 옮기기" }).click();
    }
  }
  const reversed = [...before].reverse();
  let sends = 0;
  await page.route("**/api/sessions/current/questions**", async route => {
    if (route.request().method() !== "PUT") return route.continue();
    sends++;
    const response = await route.fetch();
    expect(response.status()).toBe(200);
    await route.abort("failed");
  });
  await page.getByRole("button", { name: "질문 남기기" }).click();
  await expect(page.getByText("질문 저장됨")).toBeVisible();
  expect(sends).toBe(1);
  const after = await list();
  expect(after.map(q => q.questionId)).toEqual(reversed.map(q => q.questionId));
  expect(after.map(q => q.draftThought)).toEqual(reversed.map(q => q.draftThought));
  expect(after.map(q => q.questionVersion)).toEqual(reversed.map(q => q.questionVersion));
});
