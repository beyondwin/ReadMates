import { expect, test } from "@playwright/test";
import {
  cleanupGeneratedSessions,
  cleanupSecondClubFixture,
  createOpenSessionFixture,
  ensureSecondClubFixture,
  loginWithGoogleFixture,
  resetSeedGoogleLogins,
  runMysql,
} from "./readmates-e2e-db";

const member = "/clubs/reading-sai/app";
const documentId = "00000000-0000-0000-0000-000000000301";
const host = "host@example.com";

function addHostParticipant(sessionId: string) {
  runMysql(`
      insert into session_participants (id,club_id,session_id,membership_id,rsvp_status,attendance_status,participation_status)
      select uuid(),s.club_id,s.id,m.id,'NO_RESPONSE','UNKNOWN','ACTIVE'
      from sessions s join memberships m on s.club_id=m.club_id join users u on u.id=m.user_id
      where s.id='${sessionId}' and u.email='host@example.com'
    `);
}

test.beforeEach(async ({ page }) => {
  resetSeedGoogleLogins([host]);
  await loginWithGoogleFixture(page, host);
  await page.setViewportSize({ width: 390, height: 844 });
});
test.afterEach(() => {
  resetSeedGoogleLogins([host]);
});

test("a late failed save cannot move a draft to another club, and retry saves once", async ({ page }) => {
  ensureSecondClubFixture();
  cleanupGeneratedSessions();
  const sessionId = createOpenSessionFixture();
  try {
    addHostParticipant(sessionId);
    const copy = "서로 다른 결말을 상상한 책";
    const field = page.getByRole("textbox",{name:"한줄평 내용"});
    const save = page.getByRole("button", { name: "한줄평 저장" });
    const switcher = page.getByLabel("클럽 전환");
    let writes = 0;
    let fail!: () => void;
    const gate = new Promise<void>((resolve) => {
      fail = resolve;
    });
    await page.route("**/api/bff/api/sessions/current/one-line-reviews**", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      writes++;
      if (writes === 1) {
        await gate;
        return route.abort("failed");
      }
      if (writes === 2) return route.fulfill({ status: 503, json: {} });
      return route.continue();
    });
    await page.goto(member);
    await page.locator(".nr-response > button").click();
    await page.getByRole("dialog").getByRole("button", { name: "참석", exact: true }).click();
    await expect(page.locator(".nr-response > button")).toHaveText("참석");
    await page.getByRole("button", { name: "한줄평", exact: true }).click();
    const quick = page.locator(".nr-table").getByRole("button", { name: "한줄평 쓰기" });
    await quick.click();
    const editor = page.getByRole("dialog", { name: "나의 한줄평" });
    const quickField = editor.getByRole("textbox", {name: "한줄평 내용"});
    await expect(quickField).toBeFocused();
    await quickField.fill(copy);
    await page.keyboard.press("Escape");
    await expect(editor).toBeHidden();
    await expect(quick).toBeFocused();
    await page.getByRole("link", { name: "이번 모임에서 이어 쓰기" }).click();
    await expect(field).toHaveValue(copy);
    await expect(field).toBeFocused();
    await page.setViewportSize({ width: 390, height: 420 });
    await expect
      .poll(() =>
        field.evaluate((input) => {
          const bounds = input.getBoundingClientRect();
          const bar = document.querySelector(".m-tabbar")!.getBoundingClientRect();
          return bounds.bottom < bar.top && document.elementFromPoint(bounds.left + 12, bounds.top + 12) === input;
        }),
      )
      .toBe(true);
    await expect(field).toBeFocused();
    await page.setViewportSize({ width: 390, height: 844 });
    await field.fill(copy);
    await save.click();
    await expect(save).toBeDisabled();
    await expect.poll(() => writes).toBe(1);
    await switcher.selectOption("sample-book-club");
    await expect(page).toHaveURL(/sample-book-club\/app\/session\/current$/);
    fail();
    await expect(page.locator("#mobile-one-line-review")).toHaveCount(0);
    await switcher.selectOption("reading-sai");
    await expect(page).toHaveURL(/reading-sai\/app\/session\/current$/);
  await page.locator(".nr-prep-tools:visible > summary").click();
    await page.getByRole("button", { name: "내 기록", exact: true }).click();
    await expect(field).toHaveValue(copy);
    await save.click();
    await expect(page.getByTestId("current-session-mobile").getByText(/한줄평 저장 실패/)).toBeVisible();
    await expect(field).toHaveValue(copy);
    await save.click();
    await expect(page.getByTestId("current-session-mobile").getByText("한줄평 저장됨")).toBeVisible();
    expect(writes).toBe(3);
    await page.getByRole("link", {name: "모두의 한줄평 보기"}).click();
    await expect(page).toHaveURL(/reading-sai\/app\?panel=lines$/);
    await expect(page.locator(".nr-lines li")).toContainText(copy);
    await expect(page.locator(".nr-lines li strong")).toContainText("· 나");
    await page.getByRole("button", {name: "모임 질문", exact: true}).click();
    await expect(page.locator(".nr-response > button")).toHaveText("참석");
  } finally {
    cleanupGeneratedSessions();
    cleanupSecondClubFixture();
  }
});

test("printing restores every participant and omits selection and workspace controls", async ({ page }) => {
  await page.goto(member + "/feedback/" + documentId);
  const all = page.locator(".rm-feedback-participant-document");
  await expect(all.first()).toBeVisible();
  await expect(page.locator(".rm-feedback-participant-document:visible")).toHaveCount(1);
  await expect(page.locator(".nr-feedback-overview")).toBeHidden();
  const count = await all.count();
  expect(count).toBeGreaterThan(1);
  const scope = page.getByRole("group", { name: "피드백 읽기 범위" });
  await scope.getByRole("button", { name: "모임 전체" }).click();
  await expect(page.locator(".rm-feedback-participant-document:visible")).toHaveCount(count);
  await expect(page.locator(".nr-feedback-overview")).toBeVisible();
  const reader = scope.locator("button:not(.nr-all-readers)").last();
  await reader.click();
  await expect(reader).toHaveAttribute("aria-pressed", "true");
  await expect(all.last()).toBeVisible();
  await expect(page.locator(".rm-feedback-participant-document:visible")).toHaveCount(1);
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".rm-feedback-participant-document:visible")).toHaveCount(count);
  await expect(page.locator(".nr-feedback-overview")).toBeVisible();
  await expect(page.locator(".nr-participants:visible,.club-switcher:visible,.m-tabbar:visible")).toHaveCount(0);
});

for (const status of [403, 404]) {
  test(`print route omits private content on ${status}`, async ({ page }) => {
    await page.route("**/api/bff/api/sessions/" + documentId + "/feedback-document**", (route) =>
      route.fulfill({ status, json: {} }),
    );
    await page.goto(member + "/feedback/" + documentId + "/print");
    await expect(page.locator(".rm-feedback-locked-document h1")).toBeVisible();
    await expect(page.locator(status === 403 ? ".rm-locked-state" : ".rm-empty-state")).toBeVisible();
    await expect(page.locator(".rm-feedback-participant-document")).toHaveCount(0);
  });
}

test("approval refresh uses the target club even when the account hosts another club", async ({ page }) => {
  let approved = false;
  await page.route("**/api/bff/api/auth/me?clubSlug=reading-sai", async (route) => {
    const response = await route.fetch();
    const auth = await response.json();
    const status = approved ? "ACTIVE" : "VIEWER";
    await route.fulfill({
      response,
      json: { ...auth, role: "MEMBER", approvalState: status, membershipStatus: status },
    });
  });
  await page.goto(member);
  await expect(page.locator(".nr-visit .eyebrow")).toContainText("읽는사이");
  const approval = page.getByRole("link", { name: "승인 상태", exact: true });
  await expect(approval).toHaveAttribute("href", member + "/pending");
  await approval.click();
  await expect(page.getByRole("heading", { name: "승인 전에도 둘러볼 수 있어요." })).toBeVisible();
  approved = true;
  await page.getByRole("link", { name: "승인 상태 다시 확인" }).click();
  await expect(page.getByRole("heading", { name: "이미 멤버 공간이 열려 있습니다." })).toBeVisible();
  await expect(page.getByRole("link", { name: "승인 상태 다시 확인" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "멤버 홈으로" })).toHaveAttribute("href", member);
});

test("open meeting keeps the question, club switcher and writing action reachable", async ({ page }, testInfo) => {
  ensureSecondClubFixture();
  cleanupGeneratedSessions();
  try {
    const sessionId = createOpenSessionFixture({ bookTitle: "별을 따라 읽는 긴 제목의 책" });
    addHostParticipant(sessionId);
    await page.goto(member);
    const table = page.getByRole("region", { name: "이번 모임 질문과 한줄평" });
    await expect(table.getByRole("heading", { level: 1 })).toBeVisible();
    for (const width of [320, 390, 768, 1024, 1360]) {
      await page.setViewportSize({ width, height: 844 });
      const switcher = page.getByLabel("클럽 전환");
      await expect(switcher).toBeVisible();
      await expect(switcher).toHaveValue("reading-sai");
      if (await page.locator(".m-hdr-brand").isVisible()) {
        await expect.poll(() => page.locator(".m-hdr").evaluate((header) => {
          const brand = header.querySelector(".rm-brand-mark")!.getBoundingClientRect();
          const actions = header.querySelector(".m-hdr-side--right")!.getBoundingClientRect();
          return actions.left - brand.right;
        })).toBeGreaterThanOrEqual(0);
        const label = page.locator(".club-switcher__current");
        await expect(label).toHaveText("읽는사이");
        await expect(label).toBeVisible();
        await expect.poll(() => label.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
        await expect.poll(() => switcher.evaluate((select) => select.clientWidth)).toBeGreaterThanOrEqual(78);
      }
      await expect(table.getByRole("link", { name: "질문 쓰기" })).toHaveAttribute(
        "href", member + "/session/current?panel=write",
      );
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
      await page.screenshot({ path: testInfo.outputPath(`open-home-${width}.png`), animations: "disabled" });
    }
    await table.getByRole("link", { name: "질문 쓰기" }).click();
    await expect(page).toHaveURL(/session\/current\?panel=write/);
    const paper = page.locator(".nr-paper");
    await expect(paper.getByRole("heading",{name:"질문 쓰기"})).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator(".m-tabbar")).toBeHidden();
    await expect(paper.getByRole("link", { name: "이번 모임으로 돌아가기" })).toBeVisible();
    await paper.getByRole("textbox",{name:"질문 1 내용"}).fill("어떤 장면이 가장 오래 남을까요?");
    await paper.getByLabel("책 쪽수").fill("42");
    await paper.getByRole("button", {name:"임시 저장"}).click();
    await expect(paper.getByRole("status")).toContainText("임시 저장");
    await paper.getByRole("button",{name:"질문 2",exact:true}).click();
    await paper.getByRole("textbox",{name:"질문 2 내용"}).fill("다른 결말은 어땠을까요?");
    await paper.getByRole("button",{name:"질문 남기기"}).click();
    await expect(paper.getByText("질문 저장됨")).toBeVisible();
    await paper.getByRole("link",{name:"모임 질문 보기",exact:false}).click();
    await expect(page.locator(".m-tabbar")).toBeVisible();
    await page.setViewportSize({ width: 1360, height: 880 });
    const first = paper.getByRole("article").filter({hasText:"어떤 장면이 가장 오래 남을까요?"});
    await expect(first.getByText(/· 42쪽/)).toBeVisible();
    await paper.getByRole("link", { name: "질문 쓰기" }).click();
    await expect(paper.getByLabel("책 쪽수")).toHaveValue("42");
    await expect(paper.getByRole("textbox",{name:"질문 1 내용"})).toHaveValue("어떤 장면이 가장 오래 남을까요?");
    await paper.getByRole("link",{name:"모임 질문 보기"}).click();
    const selected = paper.getByRole("link", { name: /다른 결말은 어땠을까요/ });
    const linked = new URL(await selected.getAttribute("href") ?? "", page.url());
    const questionId = linked.searchParams.get("qid");
    expect(questionId).toBeTruthy();
    const target = "?session=" + sessionId + "&qid=" + questionId;
    await expect(selected).toHaveAttribute("href", member + target);
    await selected.click();
    await expect(table.getByRole("heading")).toHaveText("다른 결말은 어땠을까요?");
    await table.getByRole("button", { name: "한줄평", exact: true }).click();
    await table.getByRole("button", { name: "모임 질문", exact: true }).click();
    await expect(table.getByRole("heading")).toHaveText("다른 결말은 어땠을까요?");
    await page.reload();
    await expect(table.getByRole("heading")).toHaveText("다른 결말은 어땠을까요?");
    const author = table.getByRole("link", { name: "모두의 질문", exact: true });
    const board = member + "/session/current?panel=board&session=" + sessionId + "&qid=" + questionId;
    await expect(author).toHaveAttribute("href", board);
    await author.click();
    await expect(selected).toBeFocused();
    await page.goBack();
    await expect(author).toBeFocused();
    await expect(table.getByRole("heading")).toHaveText("다른 결말은 어땠을까요?");
    const fresh = await page.context().newPage();
    try {
      await fresh.goto(new URL(board, page.url()).href);
      await expect(fresh.getByRole("link", { name: /다른 결말은 어땠을까요/ })).toBeFocused();
    } finally {
      await fresh.close();
    }
    await page.goto(member + "/session/current?panel=board&session=previous&qid=" + questionId);
    await expect(paper.getByText(/선택한 질문을 찾을 수 없어요/)).toBeVisible();
    await page.goto(member + "?session=previous&question=2");
    await expect(table.getByRole("heading")).toHaveText("어떤 장면이 가장 오래 남을까요?");
    await page.goto(member + "/me/records");
    const mine = page.getByRole("region", { name: "이번 모임" });
    await expect(mine.getByRole("link", { name: "내 질문 보기" })).toBeVisible();
    await expect(mine.getByRole("link", { name: /42쪽.*어떤 장면/ })).toBeVisible();
    const editSecond = mine.getByRole("link", { name: /다른 결말은 어땠을까요/ });
    await expect(editSecond).toHaveAttribute("href", member + "/session/current?panel=write&session=" + sessionId + "&qid=" + questionId);
    await editSecond.click();
    await expect(paper.getByRole("textbox", { name: "질문 2 내용" })).toHaveValue("다른 결말은 어땠을까요?");
    await paper.getByRole("link", { name: "모임 질문 보기" }).click();
    await paper.getByRole("link",{name:/서평/}).click();
    await paper.getByRole("link",{name:"서평 쓰기"}).click();
    const review = page.getByRole("dialog", { name: "서평" });
    await expect(review.getByRole("textbox",{name:"서평 내용"})).toBeFocused();
    await review.getByRole("textbox").fill("서평에만 남길 문장");
    await page.keyboard.press("Escape");
    await expect(review).toBeHidden();
    await page.getByRole("link", { name: "한줄평 쓰기" }).click();
    const line = page.getByRole("dialog", { name: "나의 한줄평" });
    await expect(line.getByRole("textbox")).toHaveValue("");
    await line.getByRole("link", { name: "이번 모임으로 돌아가기" }).click();
    await page.getByRole("link", { name: /서평 쓰기/ }).click();
    await expect(review.getByRole("textbox")).toHaveValue("서평에만 남길 문장");
  } finally {
    cleanupGeneratedSessions();
    cleanupSecondClubFixture();
  }
});

test("한줄평은 이번 모임 참여자의 공유 글만 표시하고 재조회 실패와 참여 제외 시 이전 글을 지운다", async ({page}, info) => {
  cleanupGeneratedSessions();
  const id = createOpenSessionFixture({ bookTitle: "물고기는 존재하지 않는다" });
  try {
    runMysql(`
      insert into session_participants (id,club_id,session_id,membership_id,rsvp_status,attendance_status,participation_status)
      select uuid(),s.club_id,s.id,m.id,'GOING','UNKNOWN','ACTIVE'
      from sessions s join memberships m on s.club_id=m.club_id join users u on u.id=m.user_id
      where s.id='${id}' and u.email in ('host@example.com','member1@example.com','member2@example.com',
        'member3@example.com','member4@example.com','member5@example.com');
      insert into one_line_reviews (id,club_id,session_id,membership_id,text,visibility)
      select uuid(),p.club_id,p.session_id,m.id,
        case u.email
          when 'host@example.com' then '이름을 지우고 나니, 처음으로 물고기가 보였다.'
          when 'member1@example.com' then '과학자의 전기인 줄 알았는데 어느새 내 이야기였다.'
          when 'member2@example.com' then '응원하던 사람을 의심하게 되기까지 딱 반 권.'
          when 'member3@example.com' then '질서를 좋아하는 나를 조금 경계하기로 했다.'
          when 'member4@example.com' then '처음으로 돌아가서 한 번 더 읽어 봤다.'
          else '개인 기록은 제외한다' end,
        if(u.email='member5@example.com','PRIVATE','SESSION')
      from session_participants p join memberships m on m.id=p.membership_id join users u on u.id=m.user_id
      where p.session_id='${id}';
    `);
    await page.goto(member + "?panel=lines");
    const panel = page.locator(".nr-lines");
    const rows = panel.locator("li");
    await expect(rows).toHaveCount(5);
    await expect(rows.first()).toContainText("· 나");
    await expect(panel).not.toContainText("개인 기록은 제외한다");
    await expect(panel.locator(".nr-portrait-crop")).toHaveCount(5);
    for (const width of [320, 390, 768, 1360]) {
      await page.setViewportSize({width, height: 844});
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await page.screenshot({path: info.outputPath("lines-" + width + ".png")});
    }
    const endpoint = (url: URL) => url.pathname.endsWith("/sessions/current/one-line-reviews");
    await page.route(endpoint, route => route.fulfill({status:503, json:{}}));
    async function reopen() {
      await page.getByRole("button", {name:"모임 질문", exact:true}).click();
      await page.getByRole("button", {name:"한줄평", exact:true}).click();
    }
    await reopen();
    await expect(panel.getByRole("alert")).toContainText("불러오지 못했어요");
    await expect(rows).toHaveCount(0);
    await page.unroute(endpoint);
    await panel.getByRole("button", {name:"다시 시도"}).click();
    await expect(rows).toHaveCount(5);
    const edit = panel.getByRole("button", {name:"한줄평 수정"});
    await edit.click();
    const editor = page.getByRole("dialog", { name: "나의 한줄평" });
    const input = editor.getByRole("textbox");
    await expect(input).toHaveValue("이름을 지우고 나니, 처음으로 물고기가 보였다.");
    const update = "읽고 나서야 질문이 달라졌다.";
    await input.fill(update);
    // Revalidate access when returning to the tab without dismissing the reader's draft.
    const refreshed = page.waitForResponse(response => endpoint(new URL(response.url())));
    await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
    expect((await refreshed).ok()).toBe(true);
    await expect(rows).toHaveCount(5);
    await expect(input).toBeFocused();
    await expect(input).toHaveValue(update);
    await page.route(endpoint, route => route.fulfill({ status: 503, json: {} }), { times: 1 });
    await editor.getByRole("button", { name: "한줄평 저장" }).click();
    await expect(editor.getByText(/한줄평 저장 실패/)).toBeVisible();
    await expect(input).toHaveValue(update);
    const posted = page.waitForRequest(req => req.method() === "POST" && endpoint(new URL(req.url())));
    await editor.getByRole("button", { name: "한줄평 저장" }).click();
    expect((await posted).postDataJSON()).toEqual({ sessionId: id, text: update });
    await expect(editor).toBeHidden();
    await expect(rows.first()).toContainText(update);
    await expect(edit).toBeFocused();
    await expect(rows).toHaveCount(5);
    await panel.getByRole("link", {name:"긴 서평 읽기"}).click();
    await expect(page.getByRole("heading", { name: "서평", exact: true })).toBeVisible();
    await page.goto(member + "?panel=lines");
    await expect(rows).toHaveCount(5);
    runMysql(`update session_participants p join memberships m on m.id=p.membership_id join users u on u.id=m.user_id
      set p.participation_status='REMOVED' where p.session_id='${id}' and u.email='host@example.com'`);
    await reopen();
    await expect(panel.getByRole("status")).toContainText("참여한 독자만");
    await expect(rows).toHaveCount(0);
    await expect(panel.locator(".nr-write")).toHaveCount(0);
    await page.goto(member);
    await expect(page.getByText("이번 모임에 참여한 독자만 질문을 쓸 수 있어요.")).toBeVisible();
    await expect(page.getByRole("link", { name: "질문 쓰기" })).toHaveCount(0);
    for (const panelName of ["write", "after", "review"]) {
      await page.goto(member + "/session/current?panel=" + panelName);
      await expect(page.getByRole("heading", { name: "이번 모임은 읽기 전용입니다." })).toBeVisible();
      await expect(page.getByRole("textbox")).toHaveCount(0);
    }
  } finally {
    cleanupGeneratedSessions();
  }
});

test("the fifth meeting pairs each question with its reader and opens individual feedback in context", async ({ page }) => {
  const detail = member + "/sessions/00000000-0000-0000-0000-000000000305";
  await page.goto(detail);
  await expect(page.locator(".nr-record h1")).toHaveText("지대넓얕 무한");
  const questions = page.locator("#questions");
  await expect(questions.locator("article:visible")).toHaveCount(1);
  await expect(questions.locator("article").first().locator("small")).toHaveText("김서우");
  await questions.locator("summary").click();
  await expect(questions.locator("article:visible .rm-avatar-chip")).toHaveCount(12);
  await expect(questions.getByText("안도윤", { exact: true }).first()).toBeVisible();
  await questions.locator("summary").click();
  await page.getByRole("link", { name: "피드백 보기" }).click();
  const people = page.getByRole("group", { name: "피드백 읽기 범위" });
  await people.getByRole("button", { name: "김서우" }).click();
  const evidence = page.locator(".nr-conversation:visible");
  await expect(evidence.getByText("대화에 보탠 이야기")).toBeHidden();
  await evidence.getByRole("button", { name: "대화 근거 보기" }).click();
  await expect(evidence.getByText("대화에 보탠 이야기")).toBeVisible();
  await people.getByRole("button", { name: "모임 전체" }).click();
  await expect(page.locator(".rm-feedback-participant-document:visible")).toHaveCount(4);
  const back = page.getByRole("link", { name: "뒤로", exact: true });
  await expect(back).toHaveAttribute("href", detail);
  await back.click();
  await expect(page).toHaveURL(detail);
});

test("이메일 알림을 끄고 새로 열어도 소식별 선택은 유지된다", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto(member + "/notifications/settings");
  const master = page.getByRole("switch", { name: "이메일 알림" });
  const nextBook = page.getByRole("switch", { name: "다음 책 공개" });
  const save = page.getByRole("button", { name: "알림 설정 저장" });
  await expect(master).toBeChecked();
  await expect(nextBook).toBeChecked();
  await expect(save).toBeDisabled();

  const persist = async () => {
    const request = page.waitForRequest(req => req.method() === "PUT" &&
      new URL(req.url()).pathname.endsWith("/me/notifications/preferences"));
    await save.click();
    expect(new URL((await request).url()).searchParams.get("clubSlug")).toBe("reading-sai");
    await expect(page.getByText("알림 설정을 저장했어요.")).toBeVisible();
    await expect(save).toBeDisabled();
  };

  await master.press("Space");
  await expect(nextBook).toBeDisabled();
  await expect(nextBook).not.toBeChecked();
  await expect(page.getByText("저장 전 변경 1개")).toBeVisible();
  await persist();
  await page.setViewportSize({ width: 1360, height: 880 });
  await page.reload();
  await expect(master).not.toBeChecked();
  await expect(nextBook).toBeDisabled();
  await master.press("Space");
  await expect(nextBook).toBeChecked();
  await persist();
  await page.reload();
  await expect(master).toBeChecked();
  await expect(nextBook).toBeChecked();
});

test("a question opened in another tab remains missing after deletion and identical resubmission", async ({ page }) => {
  cleanupGeneratedSessions();
  const sessionId = createOpenSessionFixture();
  const second = await page.context().newPage();
  try {
    addHostParticipant(sessionId);
    const editor = member + "/session/current?panel=write";
    const text = "같은 문장을 다시 읽으면 무엇이 달라질까요?";
    const field = page.getByRole("textbox", { name: "질문 1 내용" });
    const submit = async () => {
      await page.getByRole("button", { name: "질문 남기기" }).click();
      await expect(page.locator(".nr-paper").getByText("질문 저장됨")).toBeVisible();
    };
    await page.goto(editor);
    await field.fill(text);
    await submit();
    await page.goto(member);
    const author = page.locator(".nr-table").getByRole("link", { name: "모두의 질문", exact: true });
    await expect(author).toBeVisible();
    const readLink = async () => new URL(await author.getAttribute("href") ?? "", page.url());
    const original = await readLink();
    expect(original.searchParams.get("session")).toBe(sessionId);
    expect(original.searchParams.get("qid")).toBeTruthy();
    await second.goto(original.href);
    await expect(second.locator(".nr-question-pick").filter({ hasText: text })).toBeFocused();

    await page.goto(editor);
    await expect(field).toHaveValue(text);
    await field.clear();
    page.once("dialog", dialog => dialog.accept());
    await submit();
    await second.reload();
    const missing = second.getByRole("link", { name: "모임 질문에서 다시 고르기" });
    await expect(missing).toBeVisible();
    await expect(second.locator(".nr-question-pick")).toHaveCount(0);

    await field.fill(text);
    await submit();
    await page.goto(member);
    await expect(author).toBeVisible();
    const replacement = await readLink();
    expect(replacement.searchParams.get("qid")).toBeTruthy();
    expect(replacement.searchParams.get("qid")).not.toBe(original.searchParams.get("qid"));
    await second.reload();
    await expect(missing).toBeVisible();
    await expect(second.locator(".nr-question-pick").filter({ hasText: text })).not.toBeFocused();
    await expect(second.locator(".nr-question-board [data-selected=true]")).toHaveCount(0);
    await second.goto(replacement.href);
    await expect(second.locator(".nr-question-pick").filter({ hasText: text })).toBeFocused();
    await expect(missing).toHaveCount(0);
  } finally {
    await second.close();
    cleanupGeneratedSessions();
  }
});
