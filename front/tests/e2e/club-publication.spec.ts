import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { cleanupInvitedMembers, loginWithGoogleFixture, runMysql } from "./readmates-e2e-db";

const book = "골목의 작은 서점";
const summary = "책장을 함께 정리하며 각자의 첫 책을 떠올렸습니다.";

async function login(page: Page, name: string | RegExp) {
  await page.goto("/login");
  await page.getByText("개발 계정으로 로그인").click();
  await page.getByRole("button", { name }).click();
  await page.waitForURL(/\/(admin|app|clubs)\b/);
}

async function createClub(page: Page, slug: string) {
  await login(page, "플랫폼 관리자 · OWNER");
  await page.getByRole("link", { name: "새 클럽" }).first().click();
  const wizard = page.getByRole("dialog");
  for (const [name, value] of [
    ["클럽 이름", "골목 독서회"], ["클럽 주소", slug], ["한 줄 소개", "함께 읽는 동네"],
    ["클럽 소개", "매달 한 권을 읽습니다."], ["첫 호스트 이메일", "member1@example.com"], ["첫 호스트 이름", "첫 독자"],
  ]) await wizard.getByLabel(name).fill(value);
  await wizard.getByRole("button", { name: "미리 확인" }).click();
  await wizard.getByLabel(/호스트 권한을 부여/).check();
  await wizard.getByRole("button", { name: "클럽 생성 및 호스트 지정" }).click();
  await expect(page.locator("#club-overview")).toContainText("운영 중 · 비공개");
  await page.getByText("소개와 공개 설정").click();
  await page.getByRole("button", { name: "공개로 변경", exact: true }).click();
  await page.getByRole("button", { name: "클럽 공개 확정" }).click();
  await expect(page.locator("#club-overview")).toContainText("운영 중 · 공개");
}

async function closeFirstSession(page: Page, base: string, member: Page, email: string) {
  await login(page, /안도윤/);
  const host = base + "/app/host";
  await page.goto(host + "/sessions/new");
  await expect(page.getByRole("heading", { name: "다음 회차 초안" })).toBeVisible();
  await page.getByLabel("모임 제목").fill("산책 뒤에 읽는 책");
  await page.getByLabel("책 제목").fill(book);
  await page.getByLabel("저자").fill("가을");
  await page.getByLabel("모임 날짜").fill(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  await page.getByRole("button", { name: "모임 정보 저장" }).click();
  await page.waitForURL(/sessions\/.+\/edit/);
  const editor = page.url();
  await page.goto(host);
  await page.locator("main.rm-host-dashboard-desktop details.rm-host-flow > summary").click();
  await Promise.all([
    page.waitForResponse(r => new URL(r.url()).pathname.endsWith("/open") && r.ok()),
    page.getByRole("button", { name: "현재로 시작 · " + book }).click(),
  ]);
  await page.goto(host + "/invitations");
  const inviteForm = page.locator(".nr-invite-create");
  if (!(await inviteForm.evaluate(element => element.hasAttribute("open")))) {
    await inviteForm.getByText("새 초대장 만들기", { exact: true }).click();
  }
  await expect(page.getByLabel("수락하면 이번 모임에도 추가")).toBeChecked();
  await page.getByLabel("이름").fill("봄독자");
  await page.getByLabel("초대 이메일").fill(email);
  await page.getByRole("button", { name:"초대 링크 만들기" }).click();
  const invitation = await page.getByLabel("생성된 초대 링크").inputValue();
  await member.goto(invitation);
  await expect(member.getByText("봄독자").first()).toBeVisible();
  await loginWithGoogleFixture(member, email, {inviteToken: new URL(invitation).pathname.split("/").at(-1)});
  await member.goto(base + "/app/session/current");
  await member.getByRole("button", {name: "참석 의사", exact: true}).click();
  await Promise.all([
    member.waitForResponse(r => r.url().includes("/sessions/current/rsvp") && r.ok()),
    member.getByRole("button", { name: "참석", exact: true }).click(),
  ]);
  await page.goto(editor);
  await page.getByRole("button", { name: "모임 마감", exact: true }).click();
  await expect(page.getByText("마감됨", {exact:true}).first()).toBeVisible();
  return new URL(editor).pathname.split("/").at(-2)!;
}

async function apply(page: Page, mode: "first" | "members" | "cancel" | "withdraw" = "first") {
  await expect(page.getByRole("region", { name: "공통 초안 편집기" }).getByRole("status")).toHaveText("저장됨");
  await page.getByRole("button", {name:"반영 검토"}).click();
  const dialog = page.getByRole("dialog", {name: "새 버전으로 반영"});
  await expect(dialog).toContainText(mode === "members" ? "반영 즉시 이 클럽의 정식 멤버" : mode !== "first" ? "사이트에서 이 기록을 내립니다" : "반영 후 개요에서 게시");
  if (mode === "cancel") {
    await dialog.getByRole("button", {name:"취소"}).click();
    await expect(dialog).toBeHidden();
    return;
  }
  await dialog.getByRole("button", { name: "새 버전으로 반영" }).click();
  const skip = page.getByRole("button", {name:"이번에는 보내지 않기"});
  await skip.click();
  await expect(skip).toBeHidden();
}

async function writeManuscript(page: Page) {
  await page.getByLabel("공개 요약").fill(summary);
  await expect(page.getByRole("button", {name:"반영 검토"})).toBeDisabled();
  for (const [kind, text] of [["하이라이트", "먼지가 쌓인 책에 남은 이름"], ["한줄평", "돌아갈 책방을 찾았다."]]) {
    await page.getByLabel(kind + " 작성자").selectOption({index:1});
    await page.getByRole("button", {name:kind + " 추가"}).click();
    await page.getByRole("textbox", {name:new RegExp(kind + " 1 ·")}).fill(text);
  }
  await page.getByRole("button", {name:"피드백 양식 넣기"}).click();
  const body = page.getByLabel("피드백 Markdown 본문");
  await body.fill((await body.inputValue()).replaceAll(/⟦[^⟧]+⟧/g,"모임 전용 피드백"));
}

function cleanup(slug: string) {
  runMysql(`
    set @club = (select id from clubs where slug = '${slug}');
    delete from book_polls where club_id = @club;
    delete from host_action_notification_previews where session_id in (select id from sessions where club_id = @club);
    delete from notification_event_outbox where club_id = @club;
    delete from session_record_drafts where session_id in (select id from sessions where club_id = @club);
    delete from session_record_apply_receipts where session_id in (select id from sessions where club_id = @club);
    delete from session_record_revisions where session_id in (select id from sessions where club_id = @club);
    delete from host_session_change_audit where session_id in (select id from sessions where club_id = @club);
    delete from highlights where session_id in (select id from sessions where club_id = @club);
    delete from one_line_reviews where session_id in (select id from sessions where club_id = @club);
    delete from feedback_reports where session_id in (select id from sessions where club_id = @club);
    delete from session_feedback_documents where session_id in (select id from sessions where club_id = @club);
    delete from public_session_publications where session_id in (select id from sessions where club_id = @club);
    delete from session_participants where session_id in (select id from sessions where club_id = @club);
    delete from admin_closing_risk_ledger where club_id = @club;
    delete from sessions where club_id = @club;
    delete from club_audit_events where club_id = @club;
    delete from invitations where club_id = @club;
    delete from memberships where club_id = @club;
    delete from clubs where id = @club;
  `);
}

test("새 클럽의 첫 기록을 게시한 뒤 사이트에서만 내리면 게스트 앱 열람은 유지된다", async ({page, browser}, testInfo) => {
  test.setTimeout(65000);
  page.setDefaultTimeout(6500);
  const slug = "walk-" + randomUUID().slice(0, 10);
  const base = "/clubs/" + slug;
  const member = await browser.newPage({baseURL: testInfo.project.use.baseURL});
  const email = slug + "@example.com";
  const visitor = await browser.newPage({baseURL: testInfo.project.use.baseURL, viewport: {width: 390, height: 844}});
  try {
    await createClub(page, slug);
    const id = await closeFirstSession(page, base, member, email);
    const detail = base + "/sessions/" + id;
    const endpoint = "/api/bff/api/public" + detail;
    const editor = page.url();
    await page.getByRole("tab", {name:"기록 편집"}).click();
    await page.getByRole("radio", {name:"게스트 공개"}).check();
    await page.getByLabel("공개 기록에 게시").check();
    await writeManuscript(page);
    await apply(page);
    expect((await visitor.request.get(endpoint)).status()).toBe(404);
    await member.goto(base + "/app/feedback/" + id);
    await expect(member.locator(".rm-feedback-participant-document").first()).toBeVisible();
    await member.emulateMedia({media:"print"});
    await expect(member.getByRole("paragraph").filter({hasText:"모임 전용 피드백"}).first()).toBeVisible();
    await page.goto(editor);
    await page.setViewportSize({width: 320, height: 700});
    const preview = page.getByRole("region", {name:"기록 게시 범위"});
    await preview.getByText("게시 전 미리보기").click();
    const manuscript = page.getByRole("dialog", {name:"이 원고를 게시할까요?"});
    await expect(manuscript).toContainText(summary);
    await expect(manuscript).toContainText("돌아갈 책방을 찾았다.");
    await expect(manuscript.locator("article")).not.toContainText("모임 전용 피드백");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    for (const width of [320, 390, 1360]) {
      await page.setViewportSize({width,height:844});
      expect(await manuscript.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      await page.screenshot({path:testInfo.outputPath("publication-" + width + ".png")});
    }
    await page.keyboard.press("Escape");
    await expect(manuscript).toBeHidden();
    expect((await visitor.request.get(endpoint)).status()).toBe(404);
    await page.setViewportSize({width:320,height:700});
    await preview.getByText("게시 전 미리보기").click();
    const publish = manuscript.getByRole("button", {name:"게스트 앱과 공개 사이트에 게시"});
    // Another editor saved meeting details while the preview was open.
    runMysql(`update sessions set updated_at = timestampadd(second, 1, updated_at) where id = '${id}'`);
    await publish.click();
    await expect(page.getByText(/기록이 바뀌어 게시하지 않았습니다/)).toBeVisible();
    expect((await visitor.request.get(endpoint)).status()).toBe(404);
    await preview.getByText("게시 전 미리보기").click();
    // A change after the final browser read must still be caught by the publishing transaction.
    await page.route("**/sessions/" + id + "/publish**", async route => {
      const revision = runMysql(`select max(version) from session_record_revisions where session_id='${id}'`).trim().split("\n").at(-1);
      expect(route.request().postDataJSON().liveRevision).toBe(Number(revision));
      runMysql(`update sessions set updated_at = timestampadd(second, 1, updated_at) where id = '${id}'`);
      await route.continue();
    }, { times: 1 });
    await Promise.all([
      page.waitForResponse(r => r.url().includes(id + "/publish") && r.status() === 409),
      publish.click(),
    ]);
    expect((await visitor.request.get(endpoint)).status()).toBe(404);
    await expect(page.getByText(/기록이 바뀌어 게시하지 않았습니다/).first()).toBeVisible();
    await preview.getByText("게시 전 미리보기").click();
    await publish.click();
    await expect.poll(async () => (await visitor.request.get(endpoint)).status()).toBe(200);
    await visitor.goto(base + "/records");
    await expect(visitor.getByText(book).first()).toBeVisible();
    await visitor.locator('a[href="' + detail + '"]').first().click();
    await expect(visitor).toHaveURL(new RegExp(detail + "$"));
    await expect(visitor.getByText(summary).first()).toBeVisible();
    await expect(visitor.locator("body")).not.toContainText("모임 전용 피드백");
    await expect(preview.getByRole("link",{name:"공개 기록 확인"})).toHaveAttribute("href", detail);
    await preview.getByRole("button", {name:"게시 범위 변경"}).click();
    await page.getByLabel("공개 기록에 게시").uncheck();
    await apply(page, "cancel");
    expect((await visitor.request.get(endpoint)).status()).toBe(200);
    await apply(page, "withdraw");
    await page.getByRole("tab", { name:"개요" }).click();
    await expect(preview).toContainText("게스트 앱만 허용");
    await expect(preview.getByRole("link")).toHaveCount(0);
    await preview.screenshot({path:testInfo.outputPath("host-after.png")});
    expect((await visitor.request.get(endpoint)).status()).toBe(404);
    await visitor.goBack();
    await expect(visitor.getByText("아직 발행된 공개 기록이 없습니다")).toBeVisible();
    await visitor.goForward();
    await expect(visitor.getByRole("heading", {name:"공개 기록을 찾을 수 없습니다."})).toBeVisible();
    await expect(visitor.locator("body")).not.toContainText(summary);
    await visitor.goto(base + "/records");
    await expect(visitor.locator("body")).not.toContainText(book);
    await visitor.goto(base + "/app/sessions/" + id);
    await expect(visitor.locator("#summary")).toContainText(summary);
    await expect(visitor.locator("body")).not.toContainText("모임 전용 피드백");

    await preview.getByRole("button", {name:"게시 범위 변경"}).click();
    await page.getByRole("radio", { name: "정식 멤버만" }).check();
    await expect(page.getByLabel("공개 기록에 게시")).toBeDisabled();
    await expect(page.getByRole("region", { name: "공통 초안 편집기" }).getByRole("status")).toHaveText("저장됨");
    await page.getByRole("button", {name:"반영 검토"}).click();
    const review = page.getByRole("dialog", {name: "새 버전으로 반영"});
    await expect(review).toContainText("정식 멤버만");
    const guestApi = "/api/bff/api/public" + base + "/browse/archive/" + id;
    expect((await visitor.request.get(guestApi)).status()).toBe(200);
    await review.getByRole("button", {name:"새 버전으로 반영"}).click();
    await page.getByRole("button", {name:"이번에는 보내지 않기"}).click();
    await page.goto(editor);
    await expect(preview).toContainText("정식 멤버만");
    await expect(preview.getByRole("link")).toHaveCount(0);
    expect((await visitor.request.get(guestApi)).status()).toBe(404);
    expect((await visitor.request.get(endpoint)).status()).toBe(404);
    await member.emulateMedia({media:"screen"});
    await member.setViewportSize({width:390,height:844});
    await member.goto(base + "/app/sessions/" + id);
    await expect(member.locator("#summary")).toContainText(summary);
    await member.locator("#summary").scrollIntoViewIfNeeded();
    await member.screenshot({path:testInfo.outputPath("member-reading.png")});
    const status = page.getByRole("group", { name: "모바일 모임 상태" });
    await expect(status).toContainText("게시됨");
    await expect(status).toContainText("정식 멤버만");
    await expect(status).not.toContainText("공개");
    await page.screenshot({path:testInfo.outputPath("member-scope.png")});
    await page.setViewportSize({width:1360,height:900});
    const wide = page.getByRole("group", { name: "데스크톱 모임 상태" });
    await expect(wide).toContainText("게시됨");
    await expect(wide).toContainText("정식 멤버만");
    await page.screenshot({path:testInfo.outputPath("member-wide.png")});
  } finally {
    await Promise.allSettled([member.close(), visitor.close()]);
    cleanup(slug);
    cleanupInvitedMembers([email]);
  }
});

test("첫 원고를 정식 멤버에게만 게시하면 게스트 앱과 사이트에서 계속 숨겨진다", async ({page, browser}, testInfo) => {
  test.setTimeout(65000);
  page.setDefaultTimeout(6500);
  const slug = "walk-" + randomUUID().slice(0, 10);
  const base = "/clubs/" + slug;
  const member = await browser.newPage({baseURL: testInfo.project.use.baseURL});
  const email = slug + "@example.com";
  const visitor = await browser.newPage({baseURL: testInfo.project.use.baseURL, viewport: {width: 390, height: 844}});
  try {
    await createClub(page, slug);
    const id = await closeFirstSession(page, base, member, email);
    const detail = base + "/sessions/" + id;
    const endpoint = "/api/bff/api/public" + detail;
    const editor = page.url();
    await page.getByRole("tab", {name:"기록 편집"}).click();
    await page.getByRole("radio", { name:"정식 멤버만" }).check();
    await expect(page.getByLabel("공개 기록에 게시")).toBeDisabled();
    await writeManuscript(page);
    await apply(page, "members");
    const guestApi = "/api/bff/api/public" + base + "/browse/archive/" + id;
    await page.goto(editor);
    const preview = page.getByRole("region", {name:"기록 게시 범위"});
    await page.setViewportSize({ width: 320, height: 800 });
    await expect(preview).toContainText("정식 멤버는 지금도 앱에서 읽을 수 있어요");
    await member.setViewportSize({ width: 390, height: 844 });
    await member.goto(base + "/app");
    const recent = member.getByRole("region", { name: "지난 모임 회고" });
    await expect(recent).toContainText(book);
    await expect(recent.getByRole("link", { name: "피드백 문서 보기" })).toHaveAttribute("href", base + "/app/feedback/" + id);
    const read = recent.getByRole("link", { name: "모임 기록 보기" });
    await expect(read).toHaveAttribute("href", base + "/app/sessions/" + id);
    await member.screenshot({path:testInfo.outputPath("member-home.png"), fullPage:true});
    await read.click();
    await expect(member.locator("#summary")).toContainText(summary);
    await expect(preview).toContainText("게시해도 알림은 발송되지 않아요");
    await preview.scrollIntoViewIfNeeded();
    await preview.screenshot({path:testInfo.outputPath("host-before.png")});
    await preview.getByText("게시 전 미리보기").click();
    const dialog = page.getByRole("dialog", {name:"이 원고를 게시할까요?"});
    await expect(dialog).toContainText(summary);
    await expect(dialog.locator("article")).not.toContainText("모임 전용 피드백");
    expect((await visitor.request.get(guestApi)).status()).toBe(404);
    expect((await visitor.request.get(endpoint)).status()).toBe(404);
    await page.setViewportSize({width:390,height:844});
    await page.screenshot({path:testInfo.outputPath("member-preview.png")});
    await dialog.getByRole("button", {name:"정식 멤버에게만 게시"}).click();
    await expect(preview).toContainText("현재 게시 범위");
    await page.reload();
    await expect(preview).toContainText("정식 멤버만");
    await expect(preview.getByRole("link")).toHaveCount(0);
    await preview.screenshot({path:testInfo.outputPath("members-after.png")});
    expect((await visitor.request.get(guestApi)).status()).toBe(404);
    expect((await visitor.request.get(endpoint)).status()).toBe(404);
    await member.goto(base + "/app/sessions/" + id);
    await expect(member.locator("#summary")).toContainText(summary);
  } finally {
    await Promise.allSettled([member.close(), visitor.close()]);
    cleanup(slug);
    cleanupInvitedMembers([email]);
  }
});

test("마감한 모임의 멤버가 다음 책을 고르고 새 회차에 다시 참석한다", async ({page, browser}, testInfo) => {
  test.setTimeout(95_000);
  page.setDefaultTimeout(8000);
  const slug = "walk-" + randomUUID().slice(0, 10);
  const base = "/clubs/" + slug;
  const email = slug + "@example.com";
  const member = await browser.newPage({baseURL:testInfo.project.use.baseURL, viewport:{width:390, height:844}});
  const polls = base + "/app/book-polls";
  const host = base + "/app/host";
  const day = (days: number) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
  const query = (sql: string) => runMysql(sql).trim().split("\n").at(-1);
  try {
    await createClub(page, slug);
    const first = await closeFirstSession(page, base, member, email);
    await page.getByRole("tab", { name:"기록 편집" }).click();
    await page.getByRole("radio", { name:"정식 멤버만" }).check();
    await writeManuscript(page);
    await apply(page, "members");
    await page.goto(host + "/sessions/" + first + "/edit");
    await page.getByText("게시 전 미리보기").click();
    await page.getByRole("button", {name:"정식 멤버에게만 게시"}).click();
    await expect(page.getByText("현재 게시 범위")).toBeVisible();

    await page.goto(polls);
    await page.getByLabel("독서 예정일").fill(day(21));
    await page.getByLabel(/투표 마감/).fill(day(7) + "T16:00");
    for (const [i,title,author] of [[0,"모모","미하엘 엔데"],[1,"모순","양귀자"]] as const) {
      await page.getByLabel("책 제목").nth(i).fill(title);
      await page.getByLabel("저자").nth(i).fill(author);
    }
    await page.getByRole("button", {name:"투표 시작"}).click();
    await expect(page.getByRole("button", {name:/모모/})).toBeVisible();
    await member.goto(polls);
    const vote = member.getByRole("button", {name:/모모/});
    await vote.click();
    await expect(vote).toContainText("내 선택 · 1표");
    await page.getByRole("button", {name:"투표 마감하기"}).click();
    await page.getByRole("button", {name:"지금 마감"}).click();
    await page.getByRole("button", {name:/모모/}).click();
    await page.getByRole("button", {name:"이 책으로 결정"}).click();
    const create = page.getByRole("link", {name:"다음 모임에 입력"});
    await expect(create).toBeVisible();
    await member.reload();
    await expect(member.getByText("함께 읽을 책이 정해졌어요.")).toBeVisible();
    await expect(member.getByRole("link", {name:"다음 모임에 입력"})).toHaveCount(0);
    await member.screenshot({path:testInfo.outputPath("vote.png")});
    await page.setViewportSize({width:390,height:844});
    await page.screenshot({path:testInfo.outputPath("chosen.png")});
    const duplicate = await page.context().newPage();
    await duplicate.setViewportSize({width:320,height:740});
    await duplicate.goto(polls);
    await duplicate.getByRole("link", {name:"다음 모임에 입력"}).click();
    await duplicate.getByLabel("모임 제목").fill("다른 탭의 입력");
    await duplicate.getByLabel("모임 날짜").fill(day(23));
    await create.click();
    await expect(page.getByRole("heading", { name:"새 모임 만들기" })).toBeVisible();
    await expect(page.getByLabel("책 제목")).toHaveValue("모모");
    await expect(page.getByLabel("저자")).toHaveValue("미하엘 엔데");
    await expect(page.getByText(/선정 도서/)).toBeVisible();
    await expect(page.getByLabel("모임 날짜")).toHaveValue("");
    await expect(page.getByRole("button", {name:"모임 정보 저장"})).toBeDisabled();
    await page.screenshot({path:testInfo.outputPath("handoff.png")});
    await page.setViewportSize({width:1360,height:960});
    await page.screenshot({path:testInfo.outputPath("desktop.png"),fullPage:true});
    expect(query("select count(*) from sessions where club_id=(select id from clubs where slug='" + slug + "')")).toBe("1");
    await expect(page.getByLabel("책 제목")).not.toBeEditable();
    await expect(page.getByLabel("저자")).not.toBeEditable();
    await page.getByRole("button", {name:/독서 예정일 .*적용/}).click();
    await expect(page.getByLabel("모임 날짜")).toHaveValue(day(21));
    await page.getByLabel("모임 제목").fill("시간을 나누는 저녁");
    await page.getByLabel("모임 날짜").fill(day(22));
    await page.getByRole("button", {name:"모임 정보 저장"}).click();
    await page.waitForURL(/sessions\/.+\/edit/);
    const second = new URL(page.url()).pathname.split("/").at(-2)!;
    expect(second).not.toBe(first);
    expect(query("select session_date from sessions where id='" + second + "'")).toBe(day(22));
    await Promise.all([
      duplicate.waitForResponse(r => new URL(r.url()).pathname.endsWith("/host/sessions") && r.status() === 409),
      duplicate.getByRole("button", {name:"모임 정보 저장"}).click(),
    ]);
    const recover = duplicate.getByRole("link", {name:"투표 결과 확인"});
    await expect(recover).toBeVisible();
    await recover.scrollIntoViewIfNeeded();
    await duplicate.screenshot({path:testInfo.outputPath("conflict.png")});
    await recover.click();
    await expect(duplicate.getByRole("link", {name:"이 투표로 만든 모임 보기"})).toBeVisible();
    await expect(duplicate.getByRole("link", {name:"다음 모임에 입력"})).toHaveCount(0);
    await expect(duplicate.locator("time[datetime='" + day(22) + "']")).toBeVisible();
    expect(await duplicate.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await duplicate.screenshot({path:testInfo.outputPath("linked.png"),fullPage:true});
    await duplicate.getByRole("link", {name:"이 투표로 만든 모임 보기"}).click();
    await expect(duplicate).toHaveURL(host + "/sessions/" + second + "/edit");
    await duplicate.close();
    expect(query("select count(*) from sessions where club_id=(select id from clubs where slug='" + slug + "')")).toBe("2");
    await member.reload();
    await expect(member.getByText("함께 읽을 책이 정해졌어요.")).toBeVisible();
    await expect(member.getByRole("link", {name:/이 투표로 만든|이번 모임에서 참석/})).toHaveCount(0);
    expect(query("select concat(state, '-', access_scope) from sessions where id='" + second + "'")).toBe("DRAFT-HOST_ONLY");
    for (const table of ["session_participants","questions","session_record_drafts","public_session_publications"]) {
      expect(query("select count(*) from " + table + " where session_id='" + second + "'")).toBe("0");
    }
    await page.setViewportSize({width:1360,height:900});
    await page.goto(host);
    await page.locator("main.rm-host-dashboard-desktop details.rm-host-flow > summary").click();
    await Promise.all([
      page.waitForResponse(r => new URL(r.url()).pathname.endsWith("/open") && r.ok()),
      page.getByRole("button", { name:"현재로 시작 · 모모" }).click(),
    ]);
    const participants = " from session_participants where session_id='" + second + "'";
    expect(Number(query("select count(*)" + participants))).toBeGreaterThanOrEqual(2);
    expect(query("select count(*)" + participants + " and (rsvp_status <> 'NO_RESPONSE' or attendance_status <> 'UNKNOWN')")).toBe("0");
    await member.reload();
    const attend = member.getByRole("link", {name:"이번 모임에서 참석 여부 확인"});
    await expect(attend).toBeVisible();
    await expect(member.locator("time[datetime='" + day(22) + "']")).toBeVisible();
    await member.screenshot({path:testInfo.outputPath("attend.png")});
    await attend.click();
    await expect(member.getByRole("heading", {name:"모모", exact:true}).first()).toBeVisible();
    await member.getByRole("button", {name:"참석 의사", exact:true}).click();
    await Promise.all([
      member.waitForResponse(r => r.url().includes("/sessions/current/rsvp") && r.ok()),
      member.getByRole("button", {name:"참석", exact:true}).click(),
    ]);
    await member.reload();
    await expect(member.getByRole("heading", {name:"모모", exact:true}).first()).toBeVisible();
    expect(query("select count(*)" + participants + " and rsvp_status <> 'NO_RESPONSE'")).toBe("1");
    await member.screenshot({path:testInfo.outputPath("next.png")});
    await member.goto(base + "/app");
    const previous = member.getByRole("region", { name: "최근 모임 기록" });
    await expect(previous).toContainText(book);
    await expect(member.getByRole("region", { name: "이번 모임 질문과 한줄평" })).toBeVisible();
    for (const width of [320, 390, 1360]) {
      await member.setViewportSize({ width, height: 820 });
      await previous.evaluate(node => node.scrollIntoView({ block: "center", behavior: "instant" }));
      for (const link of await previous.getByRole("link").all()) {
        expect(await link.evaluate(node => {
          const box = node.getBoundingClientRect();
          return box.height >= 44 && node.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
        })).toBe(true);
      }
      expect(await member.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await member.screenshot({ path: testInfo.outputPath("active-home-" + width + ".png") });
    }
    await member.setViewportSize({ width: 320, height: 820 });
    const feedback = previous.getByRole("link", { name: "피드백 문서 보기" });
    await expect(feedback).toHaveAttribute("href", base + "/app/feedback/" + first);
    await feedback.click();
    await expect(member.locator(".rm-feedback-participant-document").first()).toBeVisible();
    await member.goBack();
    const goBack = previous.getByRole("link", { name: "모임 기록 보기" });
    await expect(goBack).toHaveAttribute("href", base + "/app/sessions/" + first);
    await goBack.click();
    await expect(member.locator("#summary")).toContainText(summary);
  } finally {
    await member.close();
    cleanup(slug);
    cleanupInvitedMembers([email]);
  }
});
