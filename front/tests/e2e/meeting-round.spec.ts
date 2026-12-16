import { expect, test, type Page } from "@playwright/test";
import { cleanupGeneratedSessions, createOpenSessionFixture, loginWithGoogleFixture, resetSeedGoogleLogins,
  runMysql, setMembershipStatus } from "./readmates-e2e-db";

const app = "/clubs/reading-sai/app";
const host = "host@example.com";
const member = "member1@example.com";
const widths = [320, 390, 649, 650, 651, 879, 880, 881, 1360];

test("hosts share one question order and only participants can follow", async ({ page, browser }, info) => {
  test.setTimeout(150_000);
  const reader = await browser.newPage();
  const other = await page.context().newPage();
  const guest = await browser.newPage();
  cleanupGeneratedSessions();
  resetSeedGoogleLogins([host, member]);
  const id = createOpenSessionFixture({ accessScope: "GUEST_READABLE" });
  const reading = app + "/sessions/" + id + "/round";
  const editing = app + "/host/sessions/" + id + "/round";
  const roundApi = new RegExp("/sessions/" + id + "/round(?:[?]|$)");
  const commands = new RegExp("/sessions/" + id + "/round/commands");
  const frame = (p: Page) => p.locator(".nr-round-stage h2");
  const rows = page.locator(".nr-round-row");
  try {
    runMysql(`
      insert into session_participants (id,club_id,session_id,membership_id,rsvp_status,attendance_status,participation_status)
      select uuid(),s.club_id,s.id,m.id,'NO_RESPONSE','UNKNOWN','ACTIVE'
      from sessions s join memberships m on m.club_id=s.club_id
      where s.id='${id}' and m.id between '00000000-0000-0000-0000-000000000201' and '00000000-0000-0000-0000-000000000203';
    `);
    await loginWithGoogleFixture(page, host);
    await loginWithGoogleFixture(reader, member);
    await page.goto(app + "/host");
    await page.getByRole("link", { name: "질문으로 진행하기" }).click();
    await expect(page).toHaveURL(editing);
    await expect(frame(page)).toHaveText("아직 모인 질문이 없어요.");
    await expect(page.getByRole("button", { name: "진행 시작" })).toHaveCount(0);
    runMysql(`
      insert into questions (id,club_id,session_id,membership_id,priority,text,created_at)
      select uuid(),club_id,session_id,membership_id,1,
        case right(membership_id,1)
          when '1' then '이 책을 펼치기 전에는 무엇을 기대했나요?'
          when '2' then '다시 돌아가고 싶은 장면은 어디인가요?'
          else '이 책에서 만난 사람 중 오래 기억할 이름은 무엇인가요?' end,
        timestampadd(second,right(membership_id,1),'2026-11-03 09:00:00')
      from session_participants where session_id='${id}';
    `);
    await reader.goto(app + "/session/current");
    await expect(reader.getByRole("link", { name: "지금 나누는 질문" })).toHaveCount(0);
    await page.getByRole("button", { name: "다시 확인" }).click();
    await page.getByRole("button", { name: "진행 시작" }).click();
    await expect(rows).toHaveCount(3);
    const first = await frame(page).innerText();
    await reader.getByRole("link", { name: "지금 나누는 질문" }).click({ timeout: 10_000 });
    await expect(frame(reader)).toHaveText(first);
    await expect(reader.locator(".nr-round-row,.nr-round-controls")).toHaveCount(0);
    await expect(reader).toHaveURL(reading);

    for (const width of widths) {
      await page.setViewportSize({ width, height: width < 650 ? 844 : 880 });
      await page.mouse.move(0, 0);
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
      if (width === 390 || width === 1360) {
        await page.screenshot({ path: info.outputPath("round-" + width + ".png"), fullPage: true });
      }
    }

    await other.goto(editing);
    await expect(frame(other)).toHaveText(first);
    let release!: () => void;
    const wait = new Promise<void>((resolve) => { release = resolve; });
    await other.route(commands, async (route) => { await wait; await route.continue(); }, { times: 1 });
    const sent = other.waitForRequest(commands);
    await other.getByRole("button", { name: "이야기했어요" }).click();
    await sent;
    await page.getByRole("button", { name: "다음에 이어가기" }).click();
    await expect(page.getByText("1 / 3 확인")).toBeVisible();
    release();
    await other.getByRole("button", { name: "최신 순서 보기" }).click();
    const second = await frame(page).innerText();
    expect(second).not.toEqual(first);
    await expect(frame(other)).toHaveText(second);
    await expect(frame(reader)).toHaveText(second, { timeout: 8_000 });

    await reader.route(roundApi, (route) => route.fulfill({ status: 503, json: {} }), { times: 1 });
    await expect(reader.getByRole("button", { name: "다시 연결" })).toBeVisible({ timeout: 8_000 });
    await expect(frame(reader)).toHaveCount(0);
    await reader.getByRole("button", { name: "다시 연결" }).click();
    await expect(frame(reader)).toHaveText(second);

    await rows.first().click();
    await page.getByRole("button", { name: /표시 취소/ }).click();
    await expect(page.getByText("0 / 3 확인")).toBeVisible();
    await page.getByRole("button", { name: "이야기했어요" }).click();
    await expect(page.getByText("1 / 3 확인")).toBeVisible();
    await page.getByRole("button", { name: "진행 마치기" }).click();
    await expect(page.getByText("이야기한 질문 1개 · 보류 0개 · 대기 2개")).toBeVisible();
    await page.getByRole("button", { name: "진행 종료 확인" }).click();
    await expect(page.getByRole("link", { name: "기록과 AI 피드백" })).toBeVisible();
    await expect(frame(reader)).toHaveText("질문 나누기를 마쳤어요.", { timeout: 8_000 });
    await page.getByRole("button", { name: "다시 이어가기" }).click();
    await expect(rows).toHaveCount(3);

    await reader.getByRole("link", { name: "다른 질문 읽기" }).click();
    await expect(reader).toHaveURL(/panel=board/);
    await reader.getByRole("link", { name: "지금 질문으로" }).click();
    await expect(reader).toHaveURL(reading);

    // The GET recovery path must pick up the applied command without replaying it.
    await page.route(commands, async (route) => {
      await route.fetch();
      await route.abort("failed");
    }, { times: 1 });
    await rows.last().click();
    await page.getByRole("button", { name: "최신 순서 보기" }).click();
    await expect(rows.last()).toHaveAttribute("aria-current", "true");
    runMysql(`update session_participants set participation_status='REMOVED'
      where session_id='${id}' and membership_id='00000000-0000-0000-0000-000000000202'`);
    await expect(frame(reader)).toHaveCount(0, { timeout: 8_000 });
    await expect(reader.getByRole("alert")).toContainText("진행을 볼 수 없어요");

    let reads = 0;
    for (const p of [guest, reader]) p.on("request", (req) => { if (req.url().includes("/api/bff/") && roundApi.test(req.url())) reads++; });
    await reader.goto("about:blank");
    reads = 0;
    await reader.goto(reading);
    await expect(reader.getByRole("heading", { name: "이 모임의 참여자만 볼 수 있어요." })).toBeVisible();
    await guest.goto(reading);
    await expect(guest.locator(".nr-round-row,.nr-round-stage")).toHaveCount(0);
    runMysql("update memberships set status='VIEWER' where id='00000000-0000-0000-0000-000000000202'");
    await reader.goto(reading);
    await expect(reader.locator(".nr-round-row,.nr-round-stage")).toHaveCount(0);
    expect(reads).toBe(0);
  } finally {
    await Promise.all([reader.close(), other.close(), guest.close()]);
    setMembershipStatus(member, "ACTIVE");
    resetSeedGoogleLogins([host, member]);
    runMysql(`delete from meeting_rounds where session_id='${id}';`);
    cleanupGeneratedSessions();
  }
});
