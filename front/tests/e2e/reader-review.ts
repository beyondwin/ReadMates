import { createHash, randomUUID } from "node:crypto";
import { renameSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test, type Page } from "@playwright/test";
import { routeAiJobs, routeAudit, routeNotificationPreview, routeSupportSearch } from "./admin-ledger-fixtures";
import inventory from "../../../design/next-reader/review.json";
import {
  cleanupSecondClubFixture,
  cleanupViewerGoogleUserFixtures,
  createOpenSessionFixture,
  createViewerGoogleUserFixture,
  ensureSecondClubFixture,
  loginWithGoogleFixture,
  resetSeedGoogleLogins,
  runMysql,
  setMembershipStatus,
} from "./readmates-e2e-db";

const design = pathToFileURL(resolve("../.tmp/next-reader/index.html")).href;
const book = "물고기는 존재하지 않는다";
const member = "member1@example.com";
const host = "host@example.com";
const newcomer = `e2e.reader.${randomUUID()}@example.com`;
const viewer = `e2e.viewer.${randomUUID()}@example.com`;
const suspended = `e2e.reader.${randomUUID()}@example.com`;
const unjoined = `e2e.reader.${randomUUID()}@example.com`;
const club = "00000000-0000-0000-0000-000000000001";
const expired = randomUUID();
const valid = randomUUID();
const review = randomUUID();
const passage = "한 가지 이름으로 다 설명되지 않는 세계가 있다.";
const past = "00000000-0000-0000-0000-000000000301";
let session = "";
let prompts: string[] = [];

function inviteHash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

test.beforeAll(async ({ browser }) => {
  const reference = await browser.newPage({ offline: true });
  let questions: string[];
  try {
    await reference.goto(design + "#home");
    await expect(reference.locator(".lineup button")).toHaveCount(6);
    questions = await reference.evaluate("prompts.map((parts, i) => parts.join(' ') + ' (' + pages[i] + '쪽)')");
    expect(questions).toHaveLength(6);
  } finally {
    await reference.close();
  }
  resetSeedGoogleLogins([host, member]);
  session = createOpenSessionFixture({ number: 13, bookTitle: book, accessScope: "GUEST_READABLE" });
  createViewerGoogleUserFixture(newcomer, "가을");
  createViewerGoogleUserFixture(viewer, "봄");
  setMembershipStatus(newcomer, "ACTIVE");
  prompts = questions.map((text, index) => {
    const hex = Buffer.from(text).toString("hex");
    return `select ${index + 201} as reader, convert(unhex('${hex}') using utf8mb4) as question`;
  });
  runMysql(`
    insert into invitations (id,club_id,invited_by_membership_id,invited_email,invited_name,role,token_hash,status,expires_at)
    values
      (uuid(),'${club}','00000000-0000-0000-0000-000000000201','spring@example.com','한봄','MEMBER',
        '${inviteHash(valid)}','PENDING',timestampadd(day,7,utc_timestamp(6))),
      (uuid(),'${club}','00000000-0000-0000-0000-000000000201','winter@example.com','이겨울','MEMBER',
        '${inviteHash(expired)}','PENDING',timestampadd(day,-7,utc_timestamp(6)));
    update sessions set book_author='룰루 밀러',session_date='2026-12-16',question_deadline_at='2026-12-15 13:00:00'
    where id='${session}';
    insert into session_participants (id,club_id,session_id,membership_id,rsvp_status,attendance_status,participation_status)
    select uuid(),s.club_id,s.id,m.id,if(right(m.id,3)='206','NO_RESPONSE','GOING'),'UNKNOWN','ACTIVE'
    from sessions s join memberships m on m.club_id=s.club_id
    where s.id='${session}' and m.status='ACTIVE' and m.id between '00000000-0000-0000-0000-000000000201' and '00000000-0000-0000-0000-000000000206';
    insert into session_participants (id,club_id,session_id,membership_id,rsvp_status,attendance_status,participation_status)
    select uuid(),s.club_id,s.id,m.id,'NO_RESPONSE','UNKNOWN','ACTIVE'
    from sessions s join memberships m on m.club_id=s.club_id join users u on u.id=m.user_id
    where s.id='${session}' and u.email='${newcomer}';
    insert into reading_passages (id,club_id,membership_id,session_id,page_number,passage_text)
    values (uuid(),'${club}','00000000-0000-0000-0000-000000000202','${session}',72,'${passage}');
    insert into one_line_reviews (id,club_id,session_id,membership_id,text,visibility)
    values
      (uuid(),'${club}','${session}','00000000-0000-0000-0000-000000000201','질서를 찾을수록 더 많은 질문이 생겨요.','SESSION'),
      (uuid(),'${club}','${session}','00000000-0000-0000-0000-000000000203','한 번 더 들여다보게 만드는 책이었어요.','SESSION');
    insert into long_reviews (id,club_id,session_id,membership_id,body,visibility)
    values ('${review}','${club}','${past}','00000000-0000-0000-0000-000000000202','숫자를 읽기 전에 내 기준을 돌아보게 됐어요.','PRIVATE');
    insert into long_reviews (id,club_id,session_id,membership_id,body,visibility)
    select uuid(),club_id,session_id,membership_id,'이름표가 떨어진 물고기보다 그걸 다시 붙이던 사람이 더 오래 생각났어요.','PUBLIC'
    from session_participants where session_id='${session}' and membership_id='00000000-0000-0000-0000-000000000201';
  `);
});

function setPrompts(guest: boolean) {
  const subset = guest ? [prompts[2]] : prompts;
  runMysql(`
    delete from questions where session_id='${session}';
    insert into questions (id,club_id,session_id,membership_id,priority,text,created_at)
    select uuid(),p.club_id,p.session_id,p.membership_id,1,q.question,timestampadd(second,q.reader,'2026-12-13 10:00:00')
    from session_participants p join (${subset.join(" union all ")}) q
      on p.membership_id=concat('00000000-0000-0000-0000-',lpad(q.reader,12,'0'))
    where p.session_id='${session}';
  `);
}

test.afterAll(() => {
  if (!session) return;
  runMysql(`
    delete from questions where session_id='${session}';
    delete from invitations where club_id='${club}' and token_hash in ('${inviteHash(expired)}','${inviteHash(valid)}');
    delete from one_line_reviews where session_id='${session}';
    delete from long_reviews where session_id='${session}' or id='${review}';
    delete from session_participants where session_id='${session}';
    delete from sessions where id='${session}';
  `);
  cleanupViewerGoogleUserFixtures([viewer, newcomer, suspended, unjoined]);
  resetSeedGoogleLogins([host, member]);
});

// These rows also run independently with --grep. Keep their data out of the earlier feedback and archive screens.
function seedPoll(pollId: string) {
  runMysql(`
    start transaction;
    insert into book_polls(id,club_id,reading_date,deadline)
      values ('${pollId}','${club}',current_date+interval 13 day,utc_timestamp(6)+interval 7 day);
    insert into book_candidates(poll_id,club_id,ordinal,title,author) values
      ('${pollId}','${club}',1,'목소리를 드릴게요','정세랑'),
      ('${pollId}','${club}',2,'아주 희미한 빛으로도','최은영'),
      ('${pollId}','${club}',3,'여행의 이유','김영하');
    insert into book_votes(poll_id,club_id,membership_id,candidate)
      select '${pollId}','${club}',id,case right(id,1) when '3' then 1 when '6' then 3 else 2 end
      from memberships where club_id='${club}' and status='ACTIVE'
        and id between '00000000-0000-0000-0000-000000000203' and '00000000-0000-0000-0000-000000000206';
    commit;
  `);
}

// Mirror the document-specific nameUUIDFromBytes used for the three synthetic speaker blocks.
function seedComparison(requestId: string) {
  const documents = runMysql(`
    select s.number,d.id,s.id from session_feedback_documents d join sessions s on s.id=d.session_id
    where s.club_id='${club}' and s.number in (1,3,5) order by s.number
  `).trim().split("\n").slice(1);
  expect(documents).toHaveLength(3);
  const links = documents.map((line, index) => {
    const [number, documentId, sessionId] = line.split("\t");
    expect(Number(number)).toBe([1, 3, 5][index]);
    expect(documentId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(sessionId).toMatch(/^[0-9a-f-]{36}$/i);
    const bytes = createHash("md5").update(`feedback/${documentId}/participant/${[2, 3, 3][index]}`).digest();
    bytes[6] = (bytes[6] & 15) | 48;
    bytes[8] = (bytes[8] & 63) | 128;
    const blockKey = bytes.toString("hex").replace(/^(.{8})(.{4})(.{4})(.{4})(.+)$/, "$1-$2-$3-$4-$5");
    return `
      insert into feedback_link_requests (document_id,request_id) values ('${documentId}','${requestId}');
      insert into feedback_links(id,club_id,session_id,membership_id,document_id,request_id,block_key,status,version)
      values (uuid(),'${club}','${sessionId}','00000000-0000-0000-0000-000000000202',
        '${documentId}','${requestId}','${blockKey}','ACCEPTED',2);`;
  });
  runMysql(`start transaction; ${links.join("\n")} commit;`);
}

async function enter(page: Page, role: string, id: number) {
  if (id === 18 || role === "멤버" || role === "호스트" || id === 84) setPrompts(id === 18);
  if (id === 85) runMysql(`update sessions set state='CLOSED' where id='${session}'`);
  if (id === 56) return loginWithGoogleFixture(page, viewer, { displayName: "봄" });
  if (id === 57) {
    await loginWithGoogleFixture(page, suspended, { displayName: "여름" });
    setMembershipStatus(suspended, "SUSPENDED");
    return;
  }
  if (id === 82) {
    ensureSecondClubFixture();
    return loginWithGoogleFixture(page, host);
  }
  if (id === 83) {
    await loginWithGoogleFixture(page, unjoined, { displayName: "겨울" });
    runMysql(`delete m from memberships m join users u on m.user_id=u.id where m.club_id='${club}' and u.email='${unjoined}'`);
    return;
  }
  if (id === 32 || id === 35) return loginWithGoogleFixture(page, newcomer);
  if (role === "멤버" || role === "호스트") {
    await loginWithGoogleFixture(page, role === "호스트" ? host : member);
  } else if (role === "둘러보기") {
    await loginWithGoogleFixture(page, viewer, { displayName: "봄" });
  } else if (role === "어드민") {
    await page.goto("/login");
    await page.getByText("개발 계정으로 로그인").click();
    await page.getByRole("button", { name: "플랫폼 관리자 · OWNER" }).click();
    await page.waitForURL(/\/admin/);
  } else {
    expect(["공개", "게스트"]).toContain(role);
  }
}

async function confirmScreen(page: Page, id: number) {
  const heading = (name: string | RegExp) => expect(page.getByRole("heading", { name, exact: true }).first()).toBeVisible();
  const text = (value: string) => expect(page.getByText(value).first()).toBeVisible();
  switch (id) {
    case 1:
      await text("읽는사이");
      return expect(page.getByRole("button", { name: "받은 초대장 열기" })).toBeVisible();
    case 2: return expect(page.getByRole("dialog")).toContainText("받은 메시지에서 초대 링크를 열어 주세요.");
    case 3: return heading("다시 만나 반가워요.");
    case 4:
      await text("읽는사이");
      return expect(page.getByRole("button", { name: "받은 초대장 열기" })).toBeVisible();
    case 5:
    case 6:
      await heading("읽는사이");
      return text("게스트로 둘러보기");
    case 7:
      await text("가난한 찰리의 연감");
      return expect(page.getByRole("heading", { name: "공개 기록", level: 1 })).toBeVisible();
    case 8:
      await heading("공개 기록");
      return text("가난한 찰리의 연감");
    case 9:
    case 10:
      await heading("팩트풀니스");
      return heading("공개 한줄평");
    case 11:
      await heading("이 초대는 끝났어요.");
      return text("클럽 소개로");
    case 12:
      await heading("이 초대는 끝났어요.");
      return expect(page.getByRole("link", { name: "클럽 소개로" })).toHaveAttribute("href", "/clubs/reading-sai/about");
    case 13: return heading("계정을 찾고 있나요?");
    case 14: return heading("로그인을 마치지 못했어요.");
    case 15: return heading("이 페이지를 찾지 못했어요.");
    case 16:
      await heading(/책 사이에.*사람이 남습니다/);
      return text("기록 펼치기");
    case 17:
      await heading(book);
      return heading("둘러볼 수 있는 기록");
    case 18: {
      await expect(page.getByRole("heading", { name: book })).toBeVisible();
      await expect(page.getByRole("region", { name: "모임 질문" })).toContainText("1개");
      await expect(page.getByRole("region", { name: "서평" })).toContainText("1편");
      return expect(page.locator("main textarea")).toHaveCount(0);
    }
    case 19: return expect(page.getByRole("group", { name: "책등" })).toBeVisible();
    case 21:
      await heading("팩트풀니스");
      return heading("그날의 질문");
    case 23: return expect(page.getByRole("heading", { name: "모임 피드백" })).toBeVisible();
    case 24:
      await heading("모임 피드백");
      return text("이 모임 기록으로");
    case 25:
      await heading("내 공간");
      return text("멤버로 시작하면");
    case 26:
      await heading("내 공간");
      return text("내가 남긴 질문과 서평을 모아 볼 수 있어요.");
    case 27:
    case 28:
    case 29:
    case 30:
    case 31:
      await heading(["계정 설정", "받은 알림", "알림 설정", "내 밑줄", "연간 결산"][id - 27]);
      return text("로그인하기");
    case 32: return expect(page.locator(".nr-table .nr-faces button")).toHaveCount(6);
    case 33:
      await heading("모두의 한줄평");
      return expect(page.getByRole("list", { name: "참여자의 한줄평" }).getByRole("listitem")).toHaveCount(2);
    case 35: return expect(page.getByRole("textbox", { name: "질문 1 내용" })).toBeVisible();
    case 36:
      await heading("모임 질문");
      return heading("6개의 질문");
    case 37:
      await heading("서평");
      return text("이름표가 떨어진 물고기보다");
    case 38: return expect(page.getByRole("dialog", { name: "나의 한줄평" }).getByRole("textbox")).toBeVisible();
    case 22:
    case 39:
      await heading("클럽 노트");
      return heading("모임 안내");
    case 20:
    case 41:
      await heading("모임 기록");
      return heading("2026년");
    case 42:
      await heading("모임 피드백");
      return heading("팩트풀니스");
    case 43:
      await heading("내 질문");
      return heading(/이 책을 한 문장으로 소개한다면/);
    case 44:
      await heading("내 서평");
      return text("숫자를 읽기 전에");
    case 45:
      await heading("팩트풀니스");
      return heading("나의 한줄평");
    case 46: return expect(page.locator(".rm-feedback-participant-document:visible").first()).toBeVisible();
    case 47:
      await text("전체 문서 미리보기");
      return expect(page.locator(".rm-feedback-participant-document:visible").first()).toBeVisible();
    case 49:
      await heading("내 초상");
      return expect(page.getByRole("group", { name: "독자 초상 목록" }).getByRole("button")).toHaveCount(6);
    case 50: return heading("클럽 멤버십");
    case 51: return heading("최근 소식");
    case 52: return heading("이메일로 받을 소식");
    case 53:
      await heading("내 기록");
      return heading("지난 질문");
    case 54:
      await heading("내 밑줄");
      return text(passage);
    case 55: return heading(/함께 읽은 [0-9]+권/);
    case 56: return heading("승인 전에도 둘러볼 수 있어요.");
    case 57: return heading("활동이 정지됐어요.");
    case 58: return heading("모임 운영 · 13번째 모임");
    case 59:
      await heading("회차 관리");
      return text(book);
    case 60: return heading("새 모임 만들기");
    case 61:
      await heading("모임 편집");
      return heading(book);
    case 62:
      await heading("지난 모임 기록");
      return heading("팩트풀니스");
    case 63: return expect(page.getByRole("heading", { name: "마감과 공개" })).toBeVisible();
    case 64:
      await heading("팩트풀니스");
      return expect(page.locator(".nr-preview-book span")).toHaveText("1회");
    case 65: return heading("멤버 관리");
    case 66: return heading("초대장");
    case 67: return heading("전체 활성 멤버에게 발송");
    case 68: return expect(page.locator(".nr-table .nr-faces button")).toHaveCount(6);
    case 34:
    case 69: return heading(book);
    case 40:
    case 70: return expect(page.getByRole("group", { name: "책등" })).toBeVisible();
    case 48:
    case 71:
      await text(id === 48 ? "읽는사이 · 멤버" : "읽는사이 · 호스트");
      return expect(page.getByRole("button", { name: "프로필 편집" })).toBeVisible();
    case 72: {
      await expect(page.getByRole("heading", { name: "오늘의 운영" })).toBeVisible();
      const main = await page.locator(".admin-shell__main").boundingBox();
      const title = await page.locator(".nr-admin-heading").boundingBox();
      expect(title!.width).toBeGreaterThanOrEqual(main!.width - 1);
      return;
    }
    case 73: return heading("클럽 목록");
    case 74: return heading("읽는사이 운영 현황");
    case 75: return heading("서비스 상태");
    case 76: return heading("알림 발송");
    case 77: return heading("AI 작업");
    case 78: return heading("지원 대상 검색");
    case 79: return heading("감사 기록");
    case 80: return heading("주요 지표 변화");
    case 81: return heading("읽는사이에 초대합니다.");
    case 82:
      await heading("내 클럽");
      await text("읽는사이");
      return text("샘플 북클럽");
    case 83: return heading("아직 가입한 클럽이 없어요.");
    case 84: return expect(page.getByText("둘러보기 멤버").first()).toBeVisible();
    case 85: return heading(/다음 모임을 기다리고 있어요|다음에 읽을 책/);
    case 86:
      await expect(page.getByText("이번 모임을 불러오지 못했어요.")).toBeVisible();
      return expect(page.getByRole("button", { name: /^(다시 불러오기|다시 시도)$/ })).toBeVisible();
    case 87:
      await expect(page.getByRole("button", { name: /아주 희미한 빛으로도/ })).toContainText("2표");
      return expect(page.getByRole("button", { name: "추천", exact: true })).toBeVisible();
    case 88: {
      const dialog = page.getByRole("dialog", { name: "다음 책 추천" });
      await expect(dialog.getByLabel("저자")).toBeVisible();
      return expect(dialog.getByRole("button", { name: "후보에 추가" })).toBeVisible();
    }
    case 89:
      await expect(page.locator(".nr-reflection summary")).toHaveCount(2);
      return expect(page.getByRole("button", { name: "회고 쓰기" })).toBeVisible();
    case 90: return expect(page.getByRole("textbox", { name: "나만의 회고" })).toBeVisible();
    case 91: return expect(page.getByRole("region", { name: "두 발언으로 만든 AI 질문" }).locator("blockquote")).toHaveCount(2);
    case 92: return expect(page.getByRole("button", { name: "두 발언만 보내고 질문 받기" })).toBeVisible();
    default: throw new Error(`Missing screen assertion for ${id}`);
  }
}

// Do not depend on an installed model or transmit a reader's personal text during a visual run.
async function previewQuestion(page: Page) {
  const entries = [
    { sessionNumber: 10, bookTitle: "모순", quote: "우리 집이 어땠는지 얘기하고 있는 거죠?", observation: "소설 속 두 가족을 보면서 각자가 자란 집의 아침을 떠올리게 했어요." },
    { sessionNumber: 9, bookTitle: "돈의 심리학", quote: "돈을 더 벌지 않아도 된다면 아침에 뭘 하고 싶어요?", observation: "돈이 충분하다면 어떤 아침을 보내고 싶은지 물었어요. 그 질문에 각자가 바라는 하루를 얘기하기 시작했어요." },
  ].map((item, i) => ({ ...item, linkId: randomUUID(), sessionId: randomUUID(), date: "2026-0" + (8 - i) + "-01", nextStep: null }));
  const pair = { firstId: entries[1].linkId, secondId: entries[0].linkId };
  await page.route("**/api/bff/api/me/reflections**", async route => {
    const request = route.request();
    if (request.method() === "GET") {
      return route.fulfill({ json: { entries, notes: [], analysisAvailable: true } });
    }
    expect(request.method()).toBe("POST");
    expect(new URL(request.url()).pathname).toBe("/api/bff/api/me/reflections/insight");
    expect(request.postDataJSON()).toEqual({ ...pair, consent: true });
    return route.fulfill({
      json: {
        ...pair, title: "내가 바라는 아침",
        observation: "시간을 마음대로 쓸 수 있는 아침이라면, 어릴 적 우리 집에서 하던 일 중 무엇을 다시 해 보고 싶을까요?",
        firstEvidence: entries[1].quote, secondEvidence: entries[0].quote,
      },
    });
  });
}

async function capture(page: Page, name: string, showConsent: boolean) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].filter(image => image.loading !== "lazy").map(image => image.decode().catch(() => null)));
    window.scrollTo(0, 0);
  });
  if (showConsent) {
    // The review opens below the observations. Keep both the disclosure and the decision in the preview.
    const heading = page.getByRole("heading", { name: "AI에 보낼 두 발언" });
    await heading.evaluate(element => window.scrollBy({ top: element.getBoundingClientRect().top - 120, behavior: "instant" }));
    await expect(heading).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("button", { name: "두 발언만 보내고 질문 받기" })).toBeInViewport({ ratio: 1 });
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: name + ".png", animations: "disabled" });
  await page.screenshot({ path: name + "-full.png", animations: "disabled", fullPage: true });
}

// Always capture the local read first. Then show the same UI with work to do,
// stopping before any delivery, job cancellation or grant could be submitted.
async function openAdminExample(page: Page, id: number, path: string) {
  const writes: string[] = [];
  const base = "**/api/bff/api/admin/";
  if (id === 76) await routeNotificationPreview(page, club);
  if (id === 77) await routeAiJobs(page, club);
  if (id === 78) await routeSupportSearch(page);
  if (id === 79) await routeAudit(page, club);
  await page.route(base + "**", async route => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    if (request.method() === "GET" ||
        (id === 76 && request.method() === "POST" && pathname === "/api/bff/api/admin/notifications/replay-preview")) {
      await route.fallback();
      return;
    }
    writes.push(pathname);
    await route.abort();
  });
  await page.goto(id === 76 || id === 78 ? path + "?clubId=" + club : path);
  if (id === 76) {
    await page.getByRole("button", { name: "대상 확인" }).click();
    await expect(page.getByRole("group", { name: "재처리 대상 확인" })).toBeFocused();
    await expect(page.getByText(/대상 2건/)).toBeVisible();
    await expect(page.getByRole("button", { name: "재처리 확정" })).toBeDisabled();
  } else if (id === 77) {
    await expect(page.getByRole("button", { name: "강제 취소" })).toBeVisible();
  } else if (id === 78) {
    await page.getByPlaceholder("이름 또는 이메일").fill("지원관리자");
    await page.getByRole("button", { name: "검색" }).click();
    await page.getByRole("button", { name: /지원관리자/ }).click();
    await expect(page.getByRole("textbox", { name: "사유" })).toBeVisible();
  } else {
    await expect(page.getByLabel("감사 이벤트 목록").getByText("알림 재처리가 확정되었습니다.")).toBeVisible();
  }
  return writes;
}

for (const row of inventory) {
  test(`${row.id} · ${row.title} · ${row.role}`, async ({ page, browser }, testInfo) => {
    const reference = await browser.newPage({ offline: true, reducedMotion: "reduce", deviceScaleFactor: 1 });
    const sampleId = randomUUID();
    const errors: string[] = [];
    for (const tab of [reference, page]) tab.on("pageerror", error => errors.push(error.name));
    try {
      if (row.id === 87 || row.id === 88) seedPoll(sampleId);
      if (row.id === 89 || row.id === 90) seedComparison(sampleId);
      await Promise.all([reference.goto(design + "#" + row.design), enter(page, row.role, row.id)]);
      if (row.design === "missing") {
        await expect(reference.getByRole("heading", { name: "이 페이지를 찾지 못했어요." })).toBeVisible();
      } else {
        await expect(reference).not.toHaveTitle(/없는 화면|시안 목차/);
      }
      await reference.locator("#reviewBar").evaluate(element => { element.setAttribute("hidden", ""); });
      if (row.auto === "503") {
        await page.route("**/api/bff/api/sessions/current*", route => route.fulfill({ status: 503, json: {} }));
      }
      if (row.auto === "fixture") await previewQuestion(page);
      const path = row.path.replace(":slug", "reading-sai").replace(":past", past).replace(":current", session)
        .replace(":club", club).replace(":expired", expired).replace(":valid", valid);
      await page.goto(path);
      if (row.id === 32) {
        await page.locator(".nr-table .nr-faces button").nth(2).click();
        await expect(page.locator(".nr-question h1")).toContainText("조던을");
      }
      if (row.id === 2) {
        await page.getByRole("button", { name: "받은 초대장 열기" }).click();
        await expect(reference.getByRole("dialog")).toContainText("받은 메시지에서 초대 링크를 열어 주세요.");
      }
      if (row.id === 88 || row.id === 90) {
        const recommend = row.id === 88;
        await Promise.all([
          reference.locator(recommend ? '[data-act="suggest"]' : '[data-act="reflect"]').click(),
          page.getByRole("button", { name: recommend ? "추천" : "회고 쓰기", exact: true }).click(),
        ]);
        await expect(reference.getByRole("dialog")).toContainText(recommend ? "후보에 추가" : "회고 저장");
      }
      if (row.auto === "fixture") {
        await reference.locator('[data-act="reviewQuotes"]').click();
        await page.getByRole("button", { name: "AI로 두 발언 살펴보기" }).click();
        if (row.id === 91) {
          await reference.locator('[data-act="askQuestion"]').click();
          await page.getByRole("button", { name: "두 발언만 보내고 질문 받기" }).click();
        }
        await expect(reference.locator(row.id === 91 ? ".growthResult" : ".growthReview")).toBeVisible();
      }
      const files: string[] = [];
      const sizes = [[390, 844], [1360, 880]];
      for (const [width, height] of sizes) {
        const base = `${row.id}-${width}-`;
        const prefix = testInfo.outputPath(base);
        files.push(...["design", "design-full", "app", "app-full"].map(kind => base + kind + ".png"));
        await reference.setViewportSize({ width, height });
        await page.setViewportSize({ width, height });
        if (row.id !== 2) await expect(reference.locator("main h1").first()).toBeVisible();
        await confirmScreen(page, row.id);
        await expect(page.locator("body")).not.toContainText(/불러오는 중|확인하는 중입니다/);
        await Promise.all([
          capture(reference, prefix + "design", row.id === 92),
          capture(page, prefix + "app", row.id === 92),
        ]);
      }
      if (row.id >= 76 && row.id <= 79) {
        const writes = await openAdminExample(page, row.id, path);
        for (const [width, height] of sizes) {
          const base = `${row.id}-${width}-example`;
          await page.setViewportSize({ width, height });
          await confirmScreen(page, row.id);
          await expect(page.locator("body")).not.toContainText(/불러오는 중|확인하는 중입니다/);
          await capture(page, testInfo.outputPath(base), false);
          files.push(base + ".png", base + "-full.png");
        }
        if (row.id === 77) {
          await page.getByRole("button", { name: "강제 취소" }).click();
          await page.getByRole("button", { name: "돌아가기" }).click();
          await expect(page.getByRole("button", { name: "작업 취소 확정" })).toHaveCount(0);
        }
        expect(writes).toEqual([]);
      }
      if (row.auto === "503") {
        await page.unroute("**/api/bff/api/sessions/current*");
        await page.getByRole("button", { name: /^(다시 불러오기|다시 시도)$/ }).click();
        await expect(page.locator(".nr-table")).toBeVisible();
      }
      expect(errors).toEqual([]);
      for (const file of files) renameSync(testInfo.outputPath(file), join(testInfo.project.outputDir, file));
    } finally {
      if (row.id === 87 || row.id === 88) runMysql(`delete from book_polls where id='${sampleId}' and club_id='${club}'`);
      if (row.id === 89 || row.id === 90) runMysql(`delete from feedback_link_requests where request_id='${sampleId}'`);
      if (row.id === 82) cleanupSecondClubFixture();
      if (row.id === 85) runMysql(`update sessions set state='OPEN' where id='${session}'`);
      await reference.close();
    }
  });
}
