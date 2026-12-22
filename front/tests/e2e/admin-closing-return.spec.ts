import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { runMysql } from "./readmates-e2e-db";

const NUMBER = 7;
const BOOK = "골목의 작은 서점";

type Club = { id: string; slug: string; name: string; sessionId: string };

function syntheticClub(name: string): Club {
  const id = randomUUID();
  return { id, slug: "closing-" + id.slice(0, 13), name: name + " " + id.slice(0, 8), sessionId: randomUUID() };
}

const list = (values: string[]) => values.map((value) => `'${value}'`).join(", ");
const scalar = (sql: string) => runMysql(sql).trim().split("\n").at(-1);
const params = (url: string) => Object.fromEntries(new URL(url, "http://localhost").searchParams);

function seed(clubs: Club[]) {
  runMysql(`
    start transaction;
    insert into clubs (id, slug, name, tagline, about, status, public_visibility) values
      ${clubs.map((club) => `('${club.id}', '${club.slug}', '${club.name}', '함께 읽는 동네', '매달 한 권을 읽습니다.', 'ACTIVE', 'PRIVATE')`).join(", ")};
    insert into sessions (id, club_id, number, title, book_title, book_author, session_date, start_time, end_time,
      question_deadline_at, location_label, state, visibility) values
      ${clubs.map((club) => `('${club.sessionId}', '${club.id}', ${NUMBER}, '저녁 모임', '${BOOK}', '가을', '2026-06-20',
        '19:30:00', '21:30:00', '2026-06-20 12:00:00', '온라인', 'CLOSED', 'HOST_ONLY')`).join(", ")};
    commit;
  `);
}

function cleanup(clubs: Club[]) {
  const clubIds = list(clubs.map((club) => club.id));
  const sessionIds = list(clubs.map((club) => club.sessionId));
  // Deleting a club only clears club_id on its cases, so cases are matched by their source identity.
  const cases = `source_key in (${list(clubs.flatMap((club) => [
    "CLOSING_RISK:" + club.sessionId, "CLUB_READINESS:" + club.id, "NOTIFICATION:CLUB:" + club.id,
  ]))})`;
  // Take the reconciler's source locks first. A late scan then cannot add rows between these deletes.
  runMysql(`
    start transaction;
    select source_type from admin_operation_source_status order by source_type for update;
    select id from clubs where id in (${clubIds}) for update;
    delete from admin_closing_risk_ledger where club_id in (${clubIds});
    delete from sessions where id in (${sessionIds}) and club_id in (${clubIds});
    delete from admin_operation_case_events where case_id in (select id from admin_operation_cases where ${cases});
    delete from admin_operation_cases where ${cases};
    delete from clubs where id in (${clubIds});
    commit;
  `);
  expect(scalar(`select (select count(*) from clubs where id in (${clubIds}))
    + (select count(*) from sessions where id in (${sessionIds}))
    + (select count(*) from admin_operation_cases where ${cases}) as remaining`)).toBe("0");
}

async function loginAsOwner(page: Page) {
  await page.goto("/login");
  await page.getByText("개발 계정으로 로그인").click();
  await page.getByRole("button", { name: "플랫폼 관리자 · OWNER" }).click();
  await page.waitForURL(/\/admin\b/);
}

async function expectNoOverflow(page: Page, width: number) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
}

for (const width of [320, 1360]) {
  test(`마감 상세에서 원래 필터와 선택한 업무로 돌아온다 (${width}px)`, async ({ page }, testInfo) => {
    test.setTimeout(65_000);
    page.setDefaultTimeout(8000);
    const mobile = width === 320;
    const clubs = [syntheticClub("봄날 독서회"), syntheticClub("겨울 독서회")];
    const queue = page.getByRole("region", { name: "처리할 일 목록" });
    const inspector = page.getByRole("region", { name: "처리할 일 상세" });
    const closingScope = page.getByRole("button", { name: "회차 마감", exact: true });
    const row = (club: Club) => queue.getByRole("button").filter({ hasText: club.name });

    try {
      seed(clubs);
      await page.setViewportSize({ width, height: mobile ? 740 : 900 });
      await loginAsOwner(page);

      for (const [index, club] of clubs.entries()) {
        const other = clubs[1 - index];
        // The platform owner has no host access to either club.
        const hostApi = `/api/bff/api/host/sessions/${club.sessionId}/closing-status?clubSlug=${club.slug}`;
        expect((await page.request.get(hostApi)).status()).toBe(403);

        await page.goto("/admin/today");
        await closingScope.click();
        await page.waitForURL((url) => url.searchParams.get("source") === "closing_risk");
        await expect(closingScope).toHaveAttribute("aria-pressed", "true");
        await expect(queue.locator("[data-state]").first()).toBeVisible();
        const expand = queue.locator('.nr-show-cases[aria-expanded="false"]');
        if (await expand.count()) await expand.click();

        // Both rows show the same meeting number and book. Only the club tells them apart.
        const title = `${NUMBER}회 · ${BOOK}`;
        await expect(row(club)).toContainText(title);
        await expect(row(other)).toContainText(title);
        await row(club).click();
        await page.waitForURL((url) => url.searchParams.has("case"));
        const selected = params(page.url());
        const caseId = scalar(`select id from admin_operation_cases
          where source_type = 'CLOSING_RISK' and source_key = 'CLOSING_RISK:${club.sessionId}'`);
        expect(selected).toMatchObject({ case: caseId, source: "closing_risk" });

        const open = inspector.getByRole("link", { name: "마감 운영에서 확인" });
        await expect(open).toHaveAttribute("href", new RegExp("^/admin/clubs/" + club.id + "\\?"));
        await open.click();
        await page.waitForURL((url) => url.pathname === "/admin/clubs/" + club.id && url.hash === "#club-closing");
        expect(params(page.url()).closingSession).toBe(club.sessionId);

        const closing = page.locator("#club-closing");
        const session = closing.getByRole("region", { name: "선택한 회차" });
        const sessionTitle = session.getByText(`No.0${NUMBER} · ${BOOK}`, { exact: true });
        const sessionClub = session.getByText(club.name, { exact: true });
        await expect(session).toContainText(`No.0${NUMBER} · ${BOOK}`);
        await expect(sessionClub).toHaveCount(1);
        await expect(session).not.toContainText(other.name);
        await expect(page.locator("#club-overview")).toContainText(club.name);
        await expect(page.locator(".admin-club-detail")).not.toContainText(other.name);
        await expect(closing.locator('a[href*="/app/host"]')).toHaveCount(0);

        const back = closing.locator('a[href^="/admin/today?"][href*="case="]');
        await expect(back).toHaveCount(1);
        expect(params((await back.getAttribute("href"))!)).toEqual(selected);
        // Other sections still load around the link, so measure it again until the layout settles.
        await expect.poll(() => back.evaluate((node) => {
          node.scrollIntoView({ block: "center", behavior: "instant" });
          const box = node.getBoundingClientRect();
          return {
            tall: box.height >= 44,
            inside: box.left >= 0 && box.right <= document.documentElement.clientWidth,
            reachable: node.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)),
          };
        })).toEqual({ tall: true, inside: true, reachable: true });
        await expect(sessionClub).toBeInViewport({ ratio: 1 });
        await expect(sessionTitle).toBeInViewport({ ratio: 1 });
        await expectNoOverflow(page, width);
        // Measure a long name without spaces in place, then put the real one back before the next paint.
        expect(await sessionClub.evaluate((node) => {
          const name = node.textContent;
          node.textContent = "골목독서회ReadingClub".repeat(12);
          const fits = node.scrollWidth <= node.clientWidth
            && document.documentElement.scrollWidth <= document.documentElement.clientWidth;
          node.textContent = name;
          return fits;
        })).toBe(true);
        await page.screenshot({ path: testInfo.outputPath(`closing-${width}-${index + 1}.png`) });

        if (mobile) {
          await back.click();
        } else {
          await back.focus();
          await page.keyboard.press("Enter");
        }
        await page.waitForURL((url) => url.pathname === "/admin/today");
        expect(params(page.url())).toEqual(selected);
        await expect(inspector.getByRole("heading", { name: title })).toBeVisible();
        await expect(inspector.getByRole("link", { name: club.name })).toHaveAttribute("href", "/admin/clubs/" + club.id);
        await expect(inspector.getByText(selected.case, { exact: true })).toBeVisible();
        await expect(inspector).not.toContainText(other.name);
        await expectNoOverflow(page, width);
        await page.screenshot({ path: testInfo.outputPath(`return-${width}-${index + 1}.png`) });

        // The mobile detail covers the list and its filters.
        if (mobile) await page.getByRole("button", { name: "목록으로" }).click();
        await expect(closingScope).toHaveAttribute("aria-pressed", "true");
        await expect(row(club)).toHaveAttribute("aria-pressed", "true");
        await expect(row(other)).toHaveAttribute("aria-pressed", "false");
      }
    } finally {
      // Leave the app so that its polling stops before the rows are removed.
      await page.goto("about:blank").catch(() => undefined);
      cleanup(clubs);
    }
  });
}
