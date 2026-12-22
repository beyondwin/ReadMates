import { randomUUID } from "node:crypto";
import { expect, test, type Locator, type Page } from "@playwright/test";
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

const CASES_PATH = "/api/bff/api/admin/operations/cases";

type CasePage = {
  items: { id: string; assignment?: string; assignedToMe: boolean }[];
  nextCursor: string | null;
};

/** Reads every page of the server filter and keeps only this test's cases. Repeated rows stay repeated. */
async function assignedCases(page: Page, assignee: "UNASSIGNED" | "ME", ids: string[]) {
  const found: { id: string; assignment?: string; assignedToMe: boolean }[] = [];
  let cursor: string | null = null;
  do {
    const query = new URLSearchParams({ state: "OPEN,ACKNOWLEDGED,SNOOZED", assignee });
    if (cursor) query.set("cursor", cursor);
    const response = await page.request.get(`${CASES_PATH}?${query}`);
    expect(response.status()).toBe(200);
    const body: CasePage = await response.json();
    for (const { id, assignment, assignedToMe } of body.items) {
      if (ids.includes(id)) found.push({ id, assignment, assignedToMe });
    }
    cursor = body.nextCursor;
  } while (cursor);
  return found.sort((a, b) => a.id.localeCompare(b.id));
}

/** Other cases in the shared database can push a row below the short list or onto a later page. */
async function reveal(queue: Locator, target: Locator) {
  const expand = queue.locator('.nr-show-cases[aria-expanded="false"]');
  const more = queue.getByRole("button", { name: "처리할 일 더 보기" });
  await expect(async () => {
    if (await expand.isVisible()) await expand.click();
    if (!(await target.isVisible()) && await more.isVisible()) await more.click();
    await expect(target).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
}

async function expectUsable(target: Locator) {
  await expect.poll(() => target.evaluate((node) => {
    node.scrollIntoView({ block: "center", behavior: "instant" });
    const box = node.getBoundingClientRect();
    return {
      tall: box.height >= 44,
      inside: box.left >= 0 && box.right <= document.documentElement.clientWidth,
      unclipped: node.scrollWidth <= node.clientWidth + 1,
      reachable: node.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)),
    };
  })).toEqual({ tall: true, inside: true, unclipped: true, reachable: true });
}

async function pressKey(button: Locator, key: "Enter" | "Space") {
  await expect(button).toBeEnabled();
  await button.focus();
  await expect(button).toBeFocused();
  await button.press(key);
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
        await reveal(queue, row(other));
        await reveal(queue, row(club));

        // Both rows show the same meeting number and book. Only the club tells them apart.
        const title = `${NUMBER}회 · ${BOOK}`;
        await expect(row(club)).toContainText(title);
        await expect(row(other)).toContainText(title);
        if (index === 0) await page.screenshot({ path: testInfo.outputPath(`after-list-${width}.png`) });
        await reveal(queue, row(club));
        await row(club).click();
        await page.waitForURL((url) => url.searchParams.has("case"));
        const selected = params(page.url());
        const caseId = scalar(`select id from admin_operation_cases
          where source_type = 'CLOSING_RISK' and source_key = 'CLOSING_RISK:${club.sessionId}'`);
        expect(selected).toMatchObject({ case: caseId, source: "closing_risk" });

        const open = inspector.getByRole("link", { name: "마감 운영에서 확인" });
        await expect(open).toHaveAttribute("href", new RegExp("^/admin/clubs/" + club.id + "\\?"));
        // The action stays disabled until the first detail read settles.
        await expect(inspector.getByRole("button", { name: "확인 처리" })).toBeEnabled();
        if (index === 0) await page.screenshot({ path: testInfo.outputPath(`after-detail-${width}.png`) });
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

for (const width of [320, 390, 1360]) {
  test(`미배정 마감 업무를 확인 처리하면 내 담당으로 옮겨진다 (${width}px)`, async ({ page }, testInfo) => {
    test.setTimeout(90_000);
    page.setDefaultTimeout(8000);
    const mobile = width < 600;
    // 320px covers taps. The other widths cover the same controls with the keyboard.
    const activate = (button: Locator) => width === 320 ? button.click() : pressKey(button, "Enter");
    const clubs = [syntheticClub("봄날 독서회"), syntheticClub("겨울 독서회")];
    const [target, other] = clubs;
    const title = `${NUMBER}회 · ${BOOK}`;
    const queue = page.getByRole("region", { name: "처리할 일 목록" });
    const inspector = page.getByRole("region", { name: "처리할 일 상세" });
    const scopes = page.getByRole("group", { name: "처리할 일 요약" });
    const unassigned = scopes.getByRole("button", { name: /^미배정 \d+건$/ });
    const mine = scopes.getByRole("button", { name: /^내 담당 \d+건$/ });
    const back = page.getByRole("button", { name: "목록으로" });
    // A new club also has a readiness case, so the meeting title is part of the match.
    const row = (club: Club) => queue.getByRole("button").filter({ hasText: club.name }).filter({ hasText: title });
    const readinessRow = (club: Club) => queue.getByRole("button").filter({ hasText: club.name }).filter({ hasText: "클럽 준비" });
    const owner = inspector.locator("dl > div").filter({ has: page.getByText("운영 담당", { exact: true }) }).locator("dd");
    const caseOf = (club: Club, column: "id" | "assignee_admin_id") => scalar(`select ${column} from admin_operation_cases
      where source_type = 'CLOSING_RISK' and source_key = 'CLOSING_RISK:${club.sessionId}'`)!;

    const openUnassigned = async () => {
      await pressKey(unassigned, mobile ? "Space" : "Enter");
      await page.waitForURL((url) => url.searchParams.get("assignee") === "unassigned");
      expect(params(page.url())).toEqual({ state: "open,acknowledged,snoozed", assignee: "unassigned" });
      await expect(unassigned).toHaveAttribute("aria-pressed", "true");
      // The closing and "mine" lists show the same closing rows, but never this club's readiness case.
      for (const club of clubs) await reveal(queue, readinessRow(club));
    };
    // A list that is mounted again starts with three rows, so reveal the row right before using it.
    const openRow = async (club: Club) => {
      await reveal(queue, row(club));
      await activate(row(club));
    };

    try {
      seed(clubs);
      await page.setViewportSize({ width, height: width === 320 ? 740 : mobile ? 844 : 900 });
      await loginAsOwner(page);

      await page.goto("/admin/today");
      await page.getByRole("button", { name: "회차 마감", exact: true }).click();
      await page.waitForURL((url) => url.searchParams.get("source") === "closing_risk");
      for (const club of clubs) {
        await reveal(queue, row(club));
        await expect(row(club)).toContainText("미배정");
      }
      const targetId = caseOf(target, "id");
      const otherId = caseOf(other, "id");
      const ids = [targetId, otherId];
      expect(new Set(ids).size).toBe(2);
      for (const club of clubs) expect(caseOf(club, "assignee_admin_id")).toBe("NULL");

      // Only the first visit must reach the server. A later one may start from the cached list.
      const filtered = page.waitForResponse((response) => {
        const url = new URL(response.url());
        return url.pathname === CASES_PATH && url.searchParams.get("assignee") === "UNASSIGNED";
      });
      await openUnassigned();
      expect((await filtered).status()).toBe(200);
      for (const club of clubs) {
        await reveal(queue, row(club));
        await expect(row(club)).toContainText("미배정");
        await expectUsable(row(club));
        await expect(row(club).getByText(/미배정/).first()).toBeInViewport({ ratio: 1 });
      }
      expect(await assignedCases(page, "UNASSIGNED", ids)).toEqual(
        [...ids].sort((a, b) => a.localeCompare(b)).map((id) => ({ id, assignment: "UNASSIGNED", assignedToMe: false })),
      );
      expect(Number((await unassigned.innerText()).replace(/\D/g, ""))).toBeGreaterThanOrEqual(2);
      for (const button of await scopes.getByRole("button").all()) await expectUsable(button);
      await expectNoOverflow(page, width);
      await page.screenshot({ path: testInfo.outputPath(`unassigned-${width}.png`), fullPage: true });

      await openRow(target);
      await page.waitForURL((url) => url.searchParams.has("case"));
      const selected = params(page.url());
      expect(selected).toEqual({ case: targetId, state: "open,acknowledged,snoozed", assignee: "unassigned" });
      await expect(inspector.getByRole("heading", { name: title })).toBeVisible();
      await expect(inspector.getByRole("link", { name: target.name })).toHaveAttribute("href", "/admin/clubs/" + target.id);
      await expect(owner).toHaveText("미배정");

      const acknowledge = inspector.getByRole("button", { name: "확인 처리" });
      await expect(acknowledge).toBeEnabled();
      await expectUsable(acknowledge);
      const acknowledged = page.waitForResponse((response) => response.request().method() === "POST"
        && new URL(response.url()).pathname === `${CASES_PATH}/${targetId}/acknowledge`);
      await activate(acknowledge);
      const result = await acknowledged;
      expect(result.status()).toBe(200);
      const body = await result.text();
      expect(JSON.parse(body)).toMatchObject({ id: targetId, state: "ACKNOWLEDGED", assignment: "ME", assignedToMe: true });
      const adminId = caseOf(target, "assignee_admin_id");
      expect(adminId).not.toBe("NULL");
      expect(body).not.toContain(adminId);
      expect(body).not.toContain("assigneeAdminId");

      // The case leaves the filtered list, but the operator stays on the same case.
      await expect(owner).toHaveText("내 담당");
      await expect(inspector).toContainText("현재 상태 · 확인됨");
      await expect(inspector.getByText(targetId, { exact: true })).toBeVisible();
      expect(params(page.url())).toEqual(selected);
      expect(await assignedCases(page, "UNASSIGNED", ids)).toEqual([{ id: otherId, assignment: "UNASSIGNED", assignedToMe: false }]);
      await expectNoOverflow(page, width);
      await page.screenshot({ path: testInfo.outputPath(`acknowledged-${width}.png`), fullPage: true });

      // The mobile detail covers the list and its filters.
      if (mobile) await activate(back);
      await reveal(queue, row(other));
      await expect(row(target)).toHaveCount(0);

      await activate(mine);
      await page.waitForURL((url) => url.searchParams.get("assignee") === "me");
      await expect(mine).toHaveAttribute("aria-pressed", "true");
      await reveal(queue, row(target));
      await expect(row(target)).toContainText("내 담당");
      await expect(row(target)).not.toContainText("미배정");
      await expect(row(other)).toHaveCount(0);
      expect(await assignedCases(page, "ME", ids)).toEqual([{ id: targetId, assignment: "ME", assignedToMe: true }]);
      await expectUsable(row(target));
      await expectUsable(mine);
      await expectNoOverflow(page, width);
      await page.screenshot({ path: testInfo.outputPath(`mine-${width}.png`), fullPage: true });

      await openRow(target);
      await page.waitForURL((url) => url.searchParams.get("case") === targetId);
      await expect(inspector.getByText(targetId, { exact: true })).toBeVisible();
      await expect(owner).toHaveText("내 담당");
      if (mobile) await activate(back);

      await openUnassigned();
      await reveal(queue, row(other));
      await expect(row(other)).toContainText("미배정");
      await expect(row(target)).toHaveCount(0);
      expect(caseOf(other, "assignee_admin_id")).toBe("NULL");
    } finally {
      // Leave the app so that its polling stops before the rows are removed.
      await page.goto("about:blank").catch(() => undefined);
      cleanup(clubs);
    }
  });
}
