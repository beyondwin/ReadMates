import { expect, test, type Page, type Response, type Request } from "@playwright/test";
import { loginWithGoogleFixture, resetSeedGoogleLogins, runMysql } from "./readmates-e2e-db";

const club = "reading-sai";
const session = "00000000-0000-0000-0000-000000000301";
const readerId = "00000000-0000-0000-0000-000000000202";
const documentPath = "/clubs/" + club + "/app/feedback/" + session;
const hostPath = "/api/bff/api/host/sessions/" + session + "/feedback-links";
const personalPath = "/api/bff/api/me/feedback-links/" + session;
const host = "host@example.com";
const reader = "member1@example.com";
const other = "member5@example.com";
const accounts = [host, reader, other];
const allParticipants = ".rm-feedback-participant-document";

const privateActions = /내 발언으로|발언 확인하기|발언 연결 제안|연결 해제|연결 지우기/;

function clearLinks(meeting = session) {
  runMysql(`delete from feedback_links where club_id='00000000-0000-0000-0000-000000000001'
    and session_id='${meeting}' and membership_id='${readerId}'`);
}

function response(page: Page, path: string, method: string) {
  return page.waitForResponse(async (res) => {
    const url = new URL(res.url());
    if (url.pathname !== path || url.searchParams.get("clubSlug") !== club || res.request().method() !== method) return false;
    // StrictMode may cancel the first read while mounting the document.
    return method !== "GET" || Boolean(await res.body().catch(() => null));
  });
}

async function personal(page: Page) {
  const read = response(page, personalPath, "GET");
  await page.goto(documentPath);
  return assertPrivate(await read);
}

async function assertPrivate(result: Response) {
  expect(result.ok(), result.status().toString()).toBe(true);
  expect(result.headers()["cache-control"]).toContain("no-store");
  const body = await result.json();
  expect(Object.keys(body).sort()).toEqual(["documentVersion", "link"]);
  if (body.link) {
    expect(Object.keys(body.link).sort()).toEqual(["blockKey", "expiresAt", "proposalId", "status", "version"]);
  }
  return body;
}

async function propose(page: Page, screenshot?: string, meeting = session) {
  const targetPath = hostPath.replace(session, meeting);
  const documentResponse = response(page, "/api/bff/api/sessions/" + meeting + "/feedback-document", "GET");
  await page.goto(documentPath.replace(session, meeting));
  const document = await (await documentResponse).json();
  const count = document.participants.length;
  expect(count).toBeGreaterThan(meeting === session ? 1 : 0);
  const target = document.participants[count - 1];
  expect(target.blockKey).toBeTruthy();
  await page.getByText("발언 연결 제안", { exact: true }).click();
  await page.getByLabel("문서 속 발언자").selectOption(target.blockKey);
  await page.getByLabel("모임 참석자").selectOption(readerId);
  if (screenshot) await page.locator(".speaker-links").screenshot({ path: screenshot });
  const proposed = response(page, targetPath, "POST");
  await page.getByRole("button", { name: "이 멤버에게 제안" }).click();
  const sent = await proposed;
  expect(sent.ok(), sent.status().toString()).toBe(true);
  expect(sent.request().postDataJSON()).toMatchObject({
    documentVersion: document.documentVersion, membershipId: readerId, blockKey: target.blockKey,
  });
  const options = await sent.json();
  expect(Object.keys(options).sort()).toEqual(["attendees", "documentVersion", "occupiedBlockKeys", "occupiedMembershipIds"]);
  expect(options.occupiedBlockKeys).toContain(target.blockKey);
  expect(options.occupiedMembershipIds).toContain(readerId);
  return { target, count };
}

async function checkNoLinkRequests(page: Page, path: string, count?: number) {
  const reads: string[] = [];
  await page.goto("about:blank");
  const track = (request: Request) => {
    if ([personalPath, hostPath].includes(new URL(request.url()).pathname)) reads.push(request.method());
  };
  page.on("request", track);
  try {
    await page.goto(path);
    await expect(page.locator(allParticipants + ":visible")).toHaveCount(count ?? 1);
    await expect(page.getByText(privateActions)).toHaveCount(0);
    expect(reads).toEqual([]);
  } finally {
    page.off("request", track);
  }
}

test("only the invited reader can connect and remove their feedback passage; print stays complete", async ({ page, browser }, info) => {
  test.setTimeout(100_000);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const member = await context.newPage();
  const stale = await context.newPage();
  const control = (name: string) => member.getByText(name, { exact: true });
  const scope = member.getByRole("group", { name: "피드백 읽기 범위" });
  const actions = scope.locator("button:not(.nr-all-readers)");
  clearLinks();
  resetSeedGoogleLogins(accounts);
  try {
    await loginWithGoogleFixture(page, host);
    const { target, count } = await propose(page, info.outputPath("feedback-host.png"));
    await checkNoLinkRequests(page, "/clubs/" + club + "/app/host/sessions/" + session + "/feedback-document");

    await loginWithGoogleFixture(member, reader);
    const invitation = await personal(member);
    expect(invitation.link).toMatchObject({ status: "PENDING", blockKey: target.blockKey });
    await expect(control("내 발언으로")).toHaveCount(0);
    // Keep the first proposal visible in a second tab across the withdrawal.
    expect((await personal(stale)).link.proposalId).toBe(invitation.link.proposalId);
    await stale.getByRole("button", { name: "발언 확인하기" }).click();
    await control("발언 확인하기").click();
    await expect(control("내 발언으로 연결")).toBeVisible();
    await control("이 대목 읽기").click();
    await expect(actions.last()).toHaveAttribute("aria-pressed", "true");
    for (const width of [320, 390, 1360]) {
      await member.setViewportSize({ width, height: width === 1360 ? 880 : 844 });
      expect(await member.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
      await member.locator(".speaker-links").scrollIntoViewIfNeeded();
      await member.screenshot({ path: info.outputPath("feedback-pending-" + width + ".png") });
    }
    const accept = response(member, personalPath, "PUT");
    await control("내 발언으로 연결").click();
    const accepted = await assertPrivate(await accept);
    expect(accepted.link).toMatchObject({ status: "ACCEPTED", blockKey: target.blockKey, proposalId: invitation.link.proposalId });
    await expect(control("내 발언으로")).toBeVisible();
    await actions.first().click();
    await control("내 발언으로").click();
    await expect(actions.last()).toHaveAttribute("aria-pressed", "true");
    await expect(member.locator(allParticipants).last()).toBeFocused();

    await member.emulateMedia({ media: "print" });
    await expect(member.locator(allParticipants + ":visible")).toHaveCount(count);
    await expect(member.getByText(privateActions).filter({ visible: true })).toHaveCount(0);
    await member.emulateMedia({ media: "screen" });
    await checkNoLinkRequests(member, documentPath + "/print", count);

    await loginWithGoogleFixture(member, other);
    expect((await personal(member)).link).toBeNull();
    await expect(actions.first()).toBeVisible();
    await expect(member.getByText(privateActions)).toHaveCount(0);
    await loginWithGoogleFixture(member, reader);
    expect((await personal(member)).link).toMatchObject({ status: "ACCEPTED" });
    await control("연결 해제").click();
    const remove = response(member, personalPath, "DELETE");
    await control("연결 지우기").click();
    expect((await assertPrivate(await remove)).link).toBeNull();
    await expect(control("내 발언으로")).toHaveCount(0);
    expect((await personal(member)).link).toBeNull();
    await scope.getByRole("button", { name: "모임 전체" }).click();
    await expect(member.locator(allParticipants + ":visible")).toHaveCount(count);

    await propose(page);
    const second = await personal(member);
    expect(second.link.proposalId).not.toBe(invitation.link.proposalId);
    const oldAcceptance = response(stale, personalPath, "PUT");
    await stale.getByRole("button", { name: "내 발언으로 연결" }).click();
    expect((await oldAcceptance).status()).toBe(409);
    await expect(stale.getByRole("alert")).toContainText("최신 상태");
    const latest = response(stale, personalPath, "GET");
    await stale.getByRole("button", { name: "연결 다시 확인" }).click();
    expect((await assertPrivate(await latest)).link).toMatchObject({ proposalId: second.link.proposalId, status: "PENDING" });
    await expect(stale.getByRole("button", { name: "발언 확인하기" })).toBeVisible();
    await control("발언 확인하기").click();
    const decline = response(member, personalPath, "PUT");
    await control("연결하지 않기").click();
    expect((await assertPrivate(await decline)).link).toBeNull();
    await expect(control("제안을 거절했어요.")).toBeVisible();
    expect((await personal(member)).link).toBeNull();
    await expect(member.getByText(privateActions)).toHaveCount(0);
  } finally {
    await context.close();
    clearLinks();
    resetSeedGoogleLogins(accounts);
  }
});

test("a failed link read preserves the document and retries without replacing the selected reader", async ({ page }) => {
  resetSeedGoogleLogins([reader]);
  const links = (url: URL) => url.pathname === personalPath;
  try {
    await loginWithGoogleFixture(page, reader);
    await page.route(links, (route) => route.fulfill({ status: 503, json: { code: "UNAVAILABLE" } }));
    await page.goto(documentPath);
    const retry = page.getByRole("button", { name: "연결 다시 확인" });
    await expect(retry).toBeVisible();
    const last = page.getByRole("group", { name: "피드백 읽기 범위" }).locator("button:not(.nr-all-readers)").last();
    await last.click();
    await expect(page.locator(allParticipants).last()).toBeVisible();
    await page.unroute(links);
    const read = response(page, personalPath, "GET");
    await retry.click();
    expect((await assertPrivate(await read)).link).toBeNull();
    await expect(retry).toHaveCount(0);
    await expect(last).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(allParticipants).last()).toBeVisible();
  } finally {
    resetSeedGoogleLogins([reader]);
  }
});

test("private reflections compare accepted meetings, reject stale edits and disappear when either link is removed", async ({ page, browser }, info) => {
  test.setTimeout(120_000);
  const meetings = [session, "00000000-0000-0000-0000-000000000303", "00000000-0000-0000-0000-000000000305"];
  const app = "/clubs/" + club + "/app";
  const path = "/api/bff/api/me/reflections";
  const context = await browser.newContext({ viewport: {width:390,height:844} });
  const member = await context.newPage();
  const stale = await context.newPage();
  const click = (tab: Page, name: string) => tab.getByRole("button", { name, exact:true }).click();
  const submit = async (tab:Page, text:string, status=200) => {
    await tab.getByRole("textbox", {name:"나만의 회고"}).fill(text);
    const saved = response(tab,path,"PUT");
    await click(tab,"회고 저장");
    expect((await saved).status()).toBe(status);
  };
  const clear = () => meetings.forEach((meeting) => clearLinks(meeting));
  clear();
  resetSeedGoogleLogins([host,reader]);
  try {
    await loginWithGoogleFixture(page, host);
    await loginWithGoogleFixture(member, reader);
    for(const meeting of meetings){
      await propose(page, undefined, meeting);
      await member.goto(documentPath.replace(session,meeting));
      await click(member,"발언 확인하기");
      const accept=response(member, personalPath.replace(session,meeting),"PUT");
      await click(member,"내 발언으로 연결");
      expect((await assertPrivate(await accept)).link.status).toBe("ACCEPTED");
    }
    const loaded=response(member,path,"GET");
    await member.getByRole("link",{name:"대화의 변화",exact:true}).click();
    const result=await loaded;
    expect(result.headers()["cache-control"]).toContain("no-store");
    const sheet=await result.json();
    expect(sheet.entries).toHaveLength(3);
    expect(sheet.notes).toHaveLength(0);
    const area=member.locator(".nr-reflection");
    await expect(area.locator("summary")).toHaveCount(2);
    await expect(area.locator("summary").first()).toContainText(sheet.entries[1].bookTitle);
    await expect(area.locator("summary").last()).toContainText(sheet.entries[0].bookTitle);
    for(const width of [390,1360]){
      await member.setViewportSize({width,height:844});
      await member.screenshot({path:info.outputPath("reflection-"+width+".png")});
      expect(await member.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBe(0);
    }
    await click(member,"회고 쓰기");
    await submit(member,"내가 먼저 물어본 날");
    await expect(area.getByText("내가 먼저 물어본 날")).toBeVisible();
    await member.emulateMedia({media:"print"});
    await expect(area).toBeHidden();
    await member.emulateMedia({media:"screen"});
    await stale.goto(app+"/me/reflections");
    await click(stale,"수정");
    await click(member,"수정");
    await submit(member,"한 번 더 물어본 날");
    await submit(stale,"오래된 글",409);
    await expect(stale.getByText("한 번 더 물어본 날")).toBeVisible();
    await expect(stale.getByText(/최신 내용을 불러왔어요/)).toBeVisible();
    await page.goto(app+"/me/reflections");
    await expect(page.getByText(/두 모임의 발언을 연결/)).toBeVisible();
    await expect(page.getByText("한 번 더 물어본 날")).toHaveCount(0);

    await click(member,"삭제");
    const deleted=response(member,path,"DELETE");
    await click(member,"회고 삭제");
    expect((await deleted).ok()).toBe(true);
    await click(member,"회차 바꾸기");
    await member.getByLabel("두 번째 모임").selectOption(sheet.entries[2].linkId);
    await click(member,"두 모임 보기");
    await expect(area.locator("summary").first()).toContainText(sheet.entries[2].bookTitle);
    await click(member,"회고 쓰기");
    await submit(member,"다른 두 모임");
    await expect(area.getByText("다른 두 모임")).toBeVisible();
    const back = member.getByRole("link", { name: "대화의 변화로 돌아가기" });
    await area.locator("footer a").click();
    await expect(back).toHaveText("← 대화의 변화");
    await back.click();
    await expect(area.getByText("다른 두 모임")).toBeVisible();
    await area.locator("summary").first().click();
    await area.getByRole("link", { name: /회 피드백 원문/ }).first().click();
    await expect(back).toBeVisible();
    await member.goBack();
    await expect(area.getByText("다른 두 모임")).toBeVisible();
    await expect(area.locator("summary").first()).toContainText(sheet.entries[2].bookTitle);
    await area.locator("summary").first().click();
    await area.getByRole("link",{name:/회 피드백 원문/}).first().click();
    await click(member,"연결 해제");
    await expect(member.getByText(/회고도 삭제/)).toBeVisible();
    const removed=response(member,personalPath.replace(session,sheet.entries[2].sessionId),"DELETE");
    await click(member,"연결 지우기");
    expect((await assertPrivate(await removed)).link).toBeNull();
    const reloaded=response(member,path,"GET");
    await back.click();
    await expect(area.getByText("다른 두 모임")).toHaveCount(0);
    await expect(area.locator("summary").first()).toContainText(sheet.entries[1].bookTitle);
    await expect(area.getByRole("status")).toContainText("최근 두 모임");
    const after=await (await reloaded).json();
    expect(after.entries).toHaveLength(2);
    expect(after.notes).toHaveLength(0);
  } finally {
    await context.close();
    clear();
    resetSeedGoogleLogins([host,reader]);
  }
});

test("only a reviewed pair is submitted for AI interpretation and the answer disappears on a new selection", async ({ page }) => {
  resetSeedGoogleLogins([reader]);
  await loginWithGoogleFixture(page, reader);
  const requests: unknown[] = [];
  const entries = ["창문을 조금 열어 뒀어요.", "아침은 창문을 열면서 시작해요.", "창문으로 보이는 풍경이 좋아요."].map((quote, index) => ({
    linkId: "source-" + index,
    sessionId: "meeting-" + index,
    sessionNumber: 3 - index,
    bookTitle: "독서 기록 " + (3 - index),
    date: "2026-03-0" + (3 - index),
    quote,
    observation: null,
    nextStep: null,
  }));
  const pair = { firstId: entries[1].linkId, secondId: entries[0].linkId };
  const note = "이 글은 개인 회고에만 남겨요.";
  await page.route("**/api/bff/api/me/reflections**", async route => {
    const req = route.request();
    if (req.method() === "GET") {
      return route.fulfill({ json: { analysisAvailable: true, entries, notes: [{ ...pair, version: "1", body: note }] } });
    }
    expect(new URL(req.url()).pathname).toBe("/api/bff/api/me/reflections/insight");
    expect(new URL(req.url()).searchParams.get("clubSlug")).toBe(club);
    requests.push(req.postDataJSON());
    return route.fulfill({
      json: {
        ...pair,
        title: "열린 창문",
        observation: "아침에 열어 둔 창문 너머 무엇이 보일까요?",
        firstEvidence: entries[1].quote,
        secondEvidence: entries[0].quote,
      },
    });
  });
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/clubs/reading-sai/app/me/reflections");
  await expect(page.getByText(note)).toBeVisible();
  await page.getByRole("button", { name: "AI로 두 발언 살펴보기" }).click();
  const review = page.getByRole("region", { name: "AI에 보낼 두 발언" });
  await expect(review.locator("blockquote")).toHaveCount(2);
  await expect(review).not.toContainText(note);
  expect(requests).toEqual([]);
  await review.getByRole("button", { name: "두 발언만 보내고 질문 받기" }).click();
  const result = page.getByRole("region", { name: "두 발언으로 만든 AI 질문" });
  await expect(result.getByRole("heading", { name: "열린 창문" })).toBeVisible();
  expect(requests).toEqual([{ ...pair, consent: true }]);
  await expect(result.locator("blockquote")).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  await page.getByRole("button", { name: "회차 바꾸기" }).click();
  await page.getByLabel("두 번째 모임").selectOption(entries[2].linkId);
  await page.getByRole("button", { name: "두 모임 보기" }).click();
  await expect(result).toHaveCount(0);
  await expect(page.getByText(note)).toHaveCount(0);
  expect(requests).toHaveLength(1);
});
