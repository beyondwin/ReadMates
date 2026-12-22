import { expect, test, type Page } from "@playwright/test";
import {
  createOpenSessionFixture,
  readSessionRecordRevisionCount,
  resetE2eState,
  runMysql,
} from "./readmates-e2e-db";

const clubSlug = "reading-sai";
const authPath = "/api/bff/api/auth/me";
const hostApi = "/api/bff/api/host/";
const sessionNumber = 7;
const bookTitle = "파일 선택 복귀 확인용 책";
const summary = "파일 선택에서 돌아온 뒤 확인하는 공개 요약";
const authorEmail = "member1@example.com";

let sessionId = "";
let authorName = "";

function resetState() {
  resetE2eState({ cleanupGeneratedSessions: true, googleLoginEmails: ["host@example.com"] });
}

test.beforeEach(() => {
  resetState();
  // The server rejects imports into a host-only record.
  sessionId = createOpenSessionFixture({ number: sessionNumber, bookTitle, accessScope: "GUEST_READABLE" });
  authorName = runMysql(`
    insert into session_participants (id,club_id,session_id,membership_id,rsvp_status,attendance_status,participation_status)
    select uuid(),s.club_id,s.id,m.id,'GOING','ATTENDED','ACTIVE'
    from sessions s join memberships m on m.club_id=s.club_id join users u on u.id=m.user_id
    where s.id='${sessionId}' and u.email='${authorEmail}';
    update sessions set state='CLOSED' where id='${sessionId}';
    select name from users where email='${authorEmail}';
  `).trim().split("\n").at(-1)!;
});

test.afterEach(resetState);

function importFile() {
  const markdown = `<!-- readmates-feedback:v1 -->

# 독서모임 ${sessionNumber}차 피드백

${bookTitle} · 2026.05.20

## 메타

- 책: ${bookTitle}

## 관찰자 노트

공개 안전한 합성 관찰 기록입니다.

## 참여자별 피드백

### 01. ${authorName}

역할: 독서모임 참여자

#### 참여 스타일

질문의 전제를 확인했습니다.

#### 실질 기여

- 핵심 논점을 정리했습니다.

#### 문제점과 자기모순

##### 1. 적용 범위를 더 구체화할 수 있습니다

- 핵심: 판단 기준을 제시했습니다.
- 근거: 공개 안전한 합성 근거입니다.
- 해석: 적용 조건을 덧붙일 수 있습니다.

#### 실천 과제

1. 다음 모임에서 적용 조건을 말합니다.

#### 드러난 한 문장

> 공개 안전한 합성 문장입니다.

맥락: 논의를 정리하던 장면

주석: E2E fixture입니다.
`;
  return {
    name: "session-import.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({
      format: "readmates-session-import:v1",
      session: { number: sessionNumber, bookTitle, meetingDate: "2026-05-20" },
      publication: { summary },
      highlights: [{ authorName, text: "공개 안전한 E2E 하이라이트" }],
      oneLineReviews: [{ authorName, text: "공개 안전한 E2E 한줄평" }],
      feedbackDocument: { fileName: `session-${sessionNumber}-feedback.md`, markdown },
    })),
  };
}

async function loginAsHost(page: Page) {
  await page.goto("/login");
  await page.getByText("개발 계정으로 로그인").click();
  await page.getByRole("button", { name: "김서우 · 호스트" }).click();
  await page.waitForURL(/\/app\/?$/);
}

test("파일 선택에서 돌아와 고른 JSON은 같은 호스트로 확인된 뒤 한 번만 미리보기를 요청한다", async ({ page }, testInfo) => {
  const isClubAuth = (url: URL) => url.pathname === authPath && url.searchParams.get("clubSlug") === clubSlug;
  const cover = page.getByRole("dialog", { name: "계정과 권한을 확인하고 있습니다." });
  const fileInput = page.getByLabel("AI 결과 JSON 가져오기");
  const preview = page.getByRole("region", { name: "모임 기록 미리보기" });

  await page.setViewportSize({ width: 1280, height: 900 });
  await loginAsHost(page);
  await page.goto(`/clubs/${clubSlug}/app/host/sessions/${sessionId}/edit?section=records&source=json`);
  await expect(fileInput).toBeEnabled({ timeout: 15_000 });
  const revisions = await readSessionRecordRevisionCount(sessionId);

  const hostWrites: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (request.method() !== "GET" && pathname.startsWith(hostApi)) hostWrites.push(`${request.method()} ${pathname}`);
  });

  const chooserOpened = page.waitForEvent("filechooser");
  await fileInput.click();
  const chooser = await chooserOpened;

  // Holds the check that starts on return; the real server still answers it.
  let heldChecks = 0;
  let releaseAuth = () => {};
  const released = new Promise<void>((resolve) => { releaseAuth = resolve; });
  await page.route(isClubAuth, async (route) => {
    heldChecks += 1;
    await released;
    await route.continue();
  });

  // Playwright intercepts the native picker, so the window never loses focus by itself.
  await page.evaluate(() => {
    window.dispatchEvent(new Event("blur"));
    window.dispatchEvent(new Event("focus"));
  });
  await expect.poll(() => heldChecks).toBeGreaterThan(0);
  await chooser.setFiles(importFile());

  // The cover appears a moment into the check, well after this small file has been read.
  await expect(cover).toBeVisible();
  await expect(page.getByText("요청을 보내지 않았습니다")).toHaveCount(0);
  await expect(preview).toHaveCount(0);
  expect(hostWrites).toEqual([]);

  const confirmed = page.waitForResponse((response) => isClubAuth(new URL(response.url())));
  releaseAuth();
  expect((await confirmed).status()).toBe(200);

  await expect(preview).toBeVisible();
  await expect(preview).toContainText("저장 가능");
  await expect(preview).toContainText(summary);
  await expect(cover).toHaveCount(0);
  await expect(page.getByRole("button", { name: "초안으로 가져오기" })).toBeEnabled();
  await page.screenshot({ path: testInfo.outputPath("host-preview.png"), fullPage: true });

  // Neither a draft save nor an apply may follow the single preview.
  expect(hostWrites).toEqual([`POST ${hostApi}sessions/${sessionId}/session-import/preview`]);
  expect(await readSessionRecordRevisionCount(sessionId)).toBe(revisions);
});
