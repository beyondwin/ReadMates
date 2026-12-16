import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { runMysql } from "./readmates-e2e-db";

async function login(page: Page, name: string | RegExp) {
  await page.goto("/login");
  await page.getByText("개발 계정으로 로그인").click();
  await Promise.all([
    page.waitForResponse(response => response.url().includes("/api/bff/api/dev/login") && response.ok()),
    page.getByRole("button", {name}).click(),
  ]);
  await page.waitForURL(/\/(admin|app|clubs)\b/);
}

function seedExpired(id: string) {
  runMysql(`
    insert into clubs (id, slug, name, tagline, about, status, public_visibility)
    values ('${id}', 'walk-${id.slice(0,8)}', '느린 산책', '한 달에 한 권', '함께 읽고 걷습니다.', 'SETUP_REQUIRED', 'PRIVATE');
    insert into invitations (id, club_id, invited_by_platform_admin_user_id, invited_email, invited_name,
      role, token_hash, status, expires_at)
    select uuid(), '${id}', user_id, 'autumn@example.com', '가을', 'HOST', sha2(uuid(),256),
      'PENDING', utc_timestamp(6) - interval 1 day from platform_admins where role='OWNER' limit 1;
  `);
}

function cleanup(id: string) {
  runMysql(`
    delete from session_participants where session_id in (select id from sessions where club_id='${id}');
    delete from sessions where club_id='${id}';
    delete from club_audit_events where club_id='${id}';
    delete from invitations where club_id='${id}';
    delete from memberships where club_id='${id}';
    delete from clubs where id='${id}';
  `);
}

test("만료된 첫 초대에서 소유자가 대상을 확인하고 지정한 독자가 첫 모임을 저장한다", async ({page}) => {
  const id = randomUUID();
  const slug = "walk-" + id.slice(0,8);
  seedExpired(id);
  try {
    await login(page, "플랫폼 관리자 · OWNER");
    await page.goto("/admin/today");
    await page.getByRole("link", {name:/느린 산책.*초대 만료/}).first().click();
    const panel = page.getByRole("region", {name:"첫 호스트 설정"});
    await panel.getByRole("button", {name:"첫 호스트 지정"}).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel(/기존 계정/).check();
    await dialog.getByLabel("독자 이메일").fill("member1@example.com");
    await dialog.getByRole("button", {name:"대상 확인"}).click();
    await expect(dialog.getByText("/clubs/" + slug)).toBeVisible();
    await dialog.getByRole("button", {name:"지정 확정"}).click();
    await expect(page.locator("#club-setup")).toContainText("지정 완료");
    await expect(page.locator("#club-overview")).toContainText("운영 중 · 비공개");
    await expect(page.getByRole("status").filter({hasText:"첫 호스트를 지정했습니다."})).toBeVisible();
    await page.getByRole("main").getByRole("link", {name:"감사 기록", exact:true}).click();
    await expect(page).toHaveURL("/admin/audit?clubId=" + id);
    await expect(page.getByText(/기존 계정을 첫 호스트로 지정했습니다/).first()).toBeVisible();
    await login(page, /안도윤/);
    await page.goto("/clubs/" + slug + "/app/host/sessions/new");
    await expect(page.getByRole("heading", { name: "다음 회차 초안" })).toBeVisible();
    await page.getByLabel("모임 제목").fill("첫 산책");
    await page.getByLabel("책 제목").fill("함께 걷는 길");
    await page.getByLabel("저자").fill("가을");
    await page.getByLabel("모임 날짜").fill("2027-05-20");
    await page.getByRole("button", {name:"모임 정보 저장"}).click();
    await expect(page).toHaveURL(new RegExp("/clubs/" + slug + "/app/host/sessions/.+/edit"));
    expect(runMysql(`select state from sessions where club_id='${id}'`)).toContain("DRAFT");
    await page.goto("/clubs/reading-sai/app/host/sessions/new");
    await expect(page).not.toHaveURL(/reading-sai\/app\/host\/sessions\/new/);
    await expect(page.getByLabel("모임 제목")).toHaveCount(0);
  } finally {
    cleanup(id);
  }
});

test("모바일에서 운영자와 지원 담당은 첫 호스트를 지정할 수 없다", async ({page}) => {
  const id = randomUUID();
  seedExpired(id);
  try {
    await page.setViewportSize({width:390,height:844});
    for (const role of ["SUPPORT","OPERATOR"]) {
      await page.goto("/login");
      const response = await page.request.post("/api/bff/api/dev/login", {
        headers: {Origin: new URL(page.url()).origin},
        data: {email: "admin-" + role.toLowerCase() + "@example.com"},
      });
      expect(response.ok()).toBeTruthy();
      await page.goto("/admin/clubs/" + id);
      await expect(page.getByText(/플랫폼 소유자에게 첫 호스트/)).toBeVisible();
      await expect(page.getByRole("button", {name:"첫 호스트 지정"})).toHaveCount(0);
    }
  } finally {
    cleanup(id);
  }
});

test("새 초대와 발송을 구분하고 조회 실패 중에는 변경을 막는다", async ({page}) => {
  const id = randomUUID();
  seedExpired(id);
  try {
    await page.setViewportSize({width:320,height:640});
    await login(page, "플랫폼 관리자 · OWNER");
    const endpoint = "**/api/bff/api/admin/clubs/" + id + "/first-host";
    await page.route(endpoint, route => route.fulfill({status:503}), {times:1});
    await page.goto("/admin/clubs/" + id);
    await expect(page.getByText(/첫 호스트 상태를 확인하지 못했습니다/)).toBeVisible();
    await expect(page.getByRole("button", {name:"첫 호스트 지정"})).toHaveCount(0);
    await page.getByRole("button", {name:"다시 조회"}).first().click();
    await page.getByRole("button", {name:"첫 호스트 지정"}).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("독자 이메일").fill("member1@example.com");
    await dialog.getByLabel("초대받을 독자 이름").fill("가을");
    await dialog.getByRole("button", {name:"대상 확인"}).click();
    await expect(dialog.getByRole("alert")).toContainText("선택한 방식");
    await dialog.getByLabel("독자 이메일").fill("autumn@example.com");
    await dialog.getByRole("button", {name:"대상 확인"}).click();
    await dialog.getByRole("button", {name:"초대장 보내기"}).click();
    await expect(page.getByText(/메일을 발송하지 않았습니다/)).toBeVisible();
    await page.reload();
    await expect(page.getByText(/메일을 발송하지 않았습니다/)).toBeVisible();
    await expect(page.getByRole("button", {name:"첫 호스트 지정"})).toHaveCount(0);
    expect(runMysql(`select count(*) from invitations where club_id='${id}' and expires_at >= utc_timestamp(6)`).trim().split("\n").pop()).toBe("1");
  } finally {
    cleanup(id);
  }
});
