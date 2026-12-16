import { test, expect, type Page } from "@playwright/test";
import { createOpenSessionFixture, resetE2eState, runMysql } from "./readmates-e2e-db";

const id = "00000000-0000-0000-0000-000000000001";
const app = "/clubs/reading-sai/app";
const directory = "/api/bff/api/public/clubs";
const reading = "/api/bff/api/me/reading?clubSlug=reading-sai";
const actions = "/api/bff/api/host/directory?clubSlug=reading-sai";
const button = (p: Page, name: string) => p.getByRole("button", { name, exact: true });
async function login(p: Page, name: string | RegExp) {
  await p.goto("/login");
  await p.getByText("개발 계정으로 로그인").click();
  await p.getByRole("button", { name }).click();
  await p.waitForURL(/\/(admin|clubs|app)\b/);
}
function reset() {
  resetE2eState({
    cleanupGeneratedSessions: true,
    googleLoginEmails: ["host@example.com", "member1@example.com"],
  });
  runMysql(`update clubs set status='ACTIVE', public_visibility='PUBLIC',directory_consent=true where id='${id}';
    update memberships m join users u on u.id=m.user_id set m.status='ACTIVE',m.short_name=u.name,
    m.role=if(u.email='host@example.com','HOST','MEMBER')
    where m.club_id='${id}' and u.email in ('host@example.com','member1@example.com');`);
}
test.beforeEach(reset);
test.afterEach(reset);

test("내 밑줄은 이 클럽의 독자에게만 남고 질문 저장 전에는 공유되지 않는다", async ({ page }) => {
  const sid = createOpenSessionFixture({ bookTitle: "책상에 남겨 둔 책" });
  runMysql(`insert into session_participants (id,club_id,session_id,membership_id,rsvp_status,attendance_status,participation_status)
    select uuid(),club_id,'${sid}',id,'GOING','UNKNOWN','ACTIVE' from memberships where club_id='${id}' and status='ACTIVE';`);
  await page.setViewportSize({ width: 390, height: 844 });
  const privateReads: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/bff/api/me/reading")) privateReads.push(request.method());
  });
  await page.goto(app + "/me/reading?view=books");
  await expect(page.getByRole("heading", { name: "책으로 보기" })).toBeVisible();
  await expect(page.getByRole("link", { name: "로그인하기" })).toBeVisible();
  expect(privateReads).toEqual([]);
  expect((await page.request.get(reading)).ok()).toBe(false);
  await login(page, /안도윤/);
  await page.goto(app + "/session/current");
  await page.locator(".nr-prep-tools:visible > summary").click();
  const original = "질문 초안을 보존할까요?";
  await page.getByLabel("질문 1 내용").filter({ visible: true }).fill(original);
  await page.getByRole("link", { name: "내 밑줄에서 가져오기" }).click();
  await button(page, "첫 밑줄 남기기").click();
  await page.getByLabel("책 쪽수").fill("42");
  await page.getByLabel("문장", { exact: true }).fill("오래 남은 문장");
  await button(page, "밑줄 저장").click();
  await expect(page.locator(".nr-excerpt")).toContainText("오래 남은 문장");
  await button(page, "질문으로 옮기기").click();
  await expect(page.getByRole("heading", { name: "질문 쓰기" })).toBeVisible();
  await expect(page.getByLabel("질문 2 내용").filter({ visible: true })).toHaveValue(/오래 남은 문장/);
  await expect(page.getByLabel("질문 2 내용").filter({ visible: true })).toBeFocused();
  await page.getByRole("button", {name:"질문 1", exact:true}).click();
  await expect(page.getByLabel("질문 1 내용")).toHaveValue(original);
  expect(await (await page.request.get(reading)).json()).toContainEqual(
    expect.objectContaining({ sessionId: sid, questions: [] }),
  );
  await page.goto(app + "/me/reading");
  await button(page, "수정").click();
  await page.getByLabel("책 쪽수").fill("51");
  await button(page, "밑줄 저장").click();
  await expect(page.locator(".nr-excerpt")).toContainText("51쪽");
  await page.goto(app + "/me/records");
  await page.getByRole("link", { name: "책으로 보기" }).click();
  const book = page.getByRole("button", { name: /책상에 남겨 둔 책/ });
  await expect(book).toContainText("오래 남은 문장");
  await book.click();
  await expect(page.getByText("51쪽")).toBeVisible();
  await expect(page.getByText(original)).toHaveCount(0);
  await page.getByRole("link", { name: "내 밑줄", exact: true }).click();
  await expect(page.locator(".nr-excerpt")).toContainText("51쪽");
  const [download] = await Promise.all([page.waitForEvent("download"), button(page, "내 기록 내려받기").click()]);
  expect(download.suggestedFilename()).toBe("ReadMates-reading-sai.json");
  await button(page, "삭제").click();
  await button(page, "밑줄 삭제").click();
  await expect(page.locator(".nr-excerpt")).toHaveCount(0);
  await page.getByRole("link", { name: "연간 결산" }).click();
  await expect(page.locator(".nr-year-line").first()).toBeVisible();
  await page.locator(".nr-year-heading select").selectOption("2025");
  await expect(page.locator(".nr-year-line").first()).toContainText("11월 26일");
});

test("목록 동의와 철회, 소유자의 정지와 복구, 기존 로그인 운영권 이관", async ({ page, browser }, info) => {
  const options = { baseURL: info.project.use.baseURL };
  const host = await browser.newPage(options);
  const member = await browser.newPage(options);
  const listed = async () =>
    (await (await page.request.get(directory)).json()).some((c: { slug: string }) => c.slug === "reading-sai");
  try {
    await login(host, "김서우 · 호스트");
    await login(member, /안도윤/);
    await host.goto(app + "/host");
    await button(host, "목록에서 내리기").click();
    const preview = host.getByRole("dialog", { name: "클럽 소개 공개" });
    await expect(preview).toContainText("/clubs/reading-sai/about");
    await host.keyboard.press("Escape");
    await expect(preview).toHaveCount(0);
    expect(await listed()).toBe(true);
    await button(host, "목록에서 내리기").click();
    await button(host, "공개 동의 철회").click();
    await expect.poll(listed).toBe(false);
    expect((await page.request.get(directory + "/reading-sai")).status()).toBe(200);
    await button(host, "소개 미리 보기").click();
    await button(host, "목록 공개에 동의").click();
    await expect.poll(listed).toBe(true);
    await login(page, "플랫폼 관리자 · OWNER");
    await page.goto("/admin/clubs/" + id);
    for (const action of ["클럽 정지", "클럽 복구", "호스트 이관"]) {
      await button(page, action).click();
      if (action === "호스트 이관") {
        await page.getByLabel("현재 호스트 표시 이름").fill("김서우");
        await page.getByLabel("새 호스트로 지정할 멤버 표시 이름").fill("안도윤");
      }
      await button(page, "변경 내용 확인").click();
      await button(page, action + " 확정").click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      const paused = action === "클럽 정지";
      await expect.poll(listed).toBe(!paused);
      expect((await page.request.get(directory + "/reading-sai")).status()).toBe(paused ? 404 : 200);
      expect((await member.request.get(reading)).ok()).toBe(!paused);
      if (paused) {
        await member.goto(app);
        await expect(member.getByRole("heading", { name: "클럽을 열 수 없어요." })).toBeVisible();
        await expect(member.getByRole("link", { name: "내 클럽", exact: true })).toHaveAttribute("href", "/app");
        await expect(member.getByText("활동이 정지됐어요.")).toHaveCount(0);
        await member.evaluate(() => document.fonts.ready);
        for (const width of [320, 390, 768, 1024, 1360]) {
          await member.setViewportSize({ width, height: width < 650 ? 844 : 880 });
          expect(await member.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
          await member.screenshot({ path: info.outputPath(`club-suspended-${width}.png`), animations: "disabled" });
        }
      } else if (action === "클럽 복구") {
        await member.goto(app);
        await expect(member.getByRole("link", { name: "이번 모임", exact: true }).first()).toBeVisible();
      }
    }
    expect((await host.request.get(actions)).ok()).toBe(false);
    expect((await member.request.get(actions)).ok()).toBe(true);
    await member.goto(app + "/host");
    await expect(button(member, "목록에서 내리기")).toBeVisible();
  } finally {
    await host.close();
    await member.close();
  }
});
