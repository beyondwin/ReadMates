import { expect, test } from "@playwright/test";
import {
  cleanupViewerGoogleUserFixtures,
  cleanupGeneratedSessions,
  createOpenSessionFixture,
  loginWithGoogleFixture,
} from "./readmates-e2e-db";

const seededFeedbackSessionId = "00000000-0000-0000-0000-000000000301";
const viewerEmails: string[] = [];

function uniqueViewerEmail(label: string) {
  return `e2e.viewer.${label}.${Date.now()}@example.com`;
}

test.beforeEach(() => {
  viewerEmails.length = 0;
  cleanupGeneratedSessions();
  createOpenSessionFixture();
});

test.afterEach(() => {
  if (viewerEmails.length > 0) {
    cleanupViewerGoogleUserFixtures(viewerEmails);
  }
  cleanupGeneratedSessions();
});

test("anonymous user remains unauthorized for restricted APIs", async ({ page }) => {
  await page.goto("/");

  const hostDashboardStatus = await page.evaluate(async () => {
    const response = await fetch("/api/bff/api/host/dashboard", { cache: "no-store" });
    return response.status;
  });
  expect(hostDashboardStatus).toBe(401);

  const rsvpStatus = await page.evaluate(async () => {
    const response = await fetch("/api/bff/api/sessions/current/rsvp", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: "GOING" }),
    });
    return response.status;
  });
  expect(rsvpStatus).toBe(401);

  const feedbackDocumentStatus = await page.evaluate(async (sessionId) => {
    const response = await fetch(`/api/bff/api/sessions/${sessionId}/feedback-document`, { cache: "no-store" });
    return response.status;
  }, seededFeedbackSessionId);
  expect(feedbackDocumentStatus).toBe(401);
});

test("uninvited Google user exposes viewer API state", async ({ page }) => {
  const viewerEmail = uniqueViewerEmail("api");
  viewerEmails.push(viewerEmail);

  await loginWithGoogleFixture(page, viewerEmail);
  await page.goto("/");

  const authMe = await page.evaluate(async () => {
    const response = await fetch("/api/bff/api/auth/me");
    return {
      status: response.status,
      body: await response.json(),
    };
  });

  expect(authMe.status).toBe(200);
  expect(authMe.body.membershipStatus).toBe("VIEWER");
  expect(authMe.body.approvalState).toBe("VIEWER");

  const viewerApp = await page.evaluate(async () => {
    const response = await fetch("/api/bff/api/app/viewer");
    return {
      status: response.status,
      body: await response.json(),
    };
  });

  expect(viewerApp.status).toBe(200);
  expect(viewerApp.body.approvalState).toBe("VIEWER");
});

test("uninvited google login becomes read-only viewer who can browse sessions", async ({ page }) => {
  const viewerEmail = uniqueViewerEmail("browse");
  viewerEmails.push(viewerEmail);

  await loginWithGoogleFixture(page, viewerEmail);
  await page.goto("/app");

  await expect(page).toHaveURL(/\/app\/?$/);
  await expect(page.getByText("둘러보기 멤버").first()).toBeVisible();
  await expect(page.getByRole("link", { name: /PDF로 저장/ })).toHaveCount(0);

  await page.goto("/app/host");
  await expect(page).toHaveURL(/\/app\/?$/);

  await page.goto("/app/host/sessions/new");
  await expect(page).toHaveURL(/\/app\/?$/);

  const currentAuth = await page.evaluate(async () => {
    const response = await fetch("/api/bff/api/auth/me", { cache: "no-store" });
    return response.json() as Promise<{ approvalState: string }>;
  });
  expect(currentAuth.approvalState).toBe("VIEWER");

  const viewerAppStatus = await page.evaluate(async () => {
    const response = await fetch("/api/bff/api/app/viewer", { cache: "no-store" });
    return response.status;
  });
  expect(viewerAppStatus).toBe(200);

  const privateReads: string[] = [];
  page.on("request", request => {
    const path = new URL(request.url()).pathname;
    if (path.endsWith("/feedback-documents/me") || path.endsWith("/api/me/reading")) privateReads.push(path);
  });
  await page.goto("/app/archive");
  await expect(page.getByRole("heading", { name: "모임 기록" })).toBeVisible();
  await expect(page.getByRole("link", { name: "피드백 모아보기" })).toHaveCount(0);
  await page.getByRole("button", { name: "목록" }).click();
  await expect(page.getByRole("heading", { name: "모임 기록",level:1 })).toBeVisible();
  await expect(page.getByText(/6회 ·/).first()).toBeVisible();

  await page.goto("/app/archive?view=report");
  await expect(page.getByText("피드백 문서는 정식 멤버에게 열립니다")).toBeVisible();
  await page.goto("/app/me/reading?view=books");
  await expect(page.getByText("활동 중인 멤버만 개인 기록을 열 수 있어요.")).toBeVisible();
  expect(privateReads).toEqual([]);

  await page.goto("/app/session/current");
  const currentSession = page.locator(".rm-current-session-desktop");
  await expect(currentSession.getByRole("link", { name: "승인 상태" })).toBeVisible();
  await expect(currentSession.getByRole("link", { name: /모임 질문/ })).toBeVisible();
  await expect(currentSession.getByRole("button", { name: "참석", exact: true })).toHaveCount(0);
  await currentSession.getByText("내 기록과 참석자").click();
  await expect(currentSession.getByText(/변경 가능|모임 준비됨/)).toHaveCount(0);
  await expect(currentSession.getByText("정식 멤버가 되면 참여 기능과 작성 기능이 열립니다.")).toBeVisible();
  for (const label of ["참석", "아직 미정", "불참", "진행률 저장", "질문 저장", "서평 저장"]) {
    await expect(currentSession.getByRole("button", { name: label })).toBeDisabled();
  }
  await expect(currentSession.getByRole("slider", { name: "읽기 진행률" })).toBeDisabled();

  const hostDashboardStatus = await page.evaluate(async () => {
    const response = await fetch("/api/bff/api/host/dashboard", { cache: "no-store" });
    return response.status;
  });
  expect(hostDashboardStatus).toBe(403);

  const rsvpStatus = await page.evaluate(async () => {
    const response = await fetch("/api/bff/api/sessions/current/rsvp", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: "GOING" }),
    });
    return response.status;
  });
  expect(rsvpStatus).toBe(403);

  const feedbackDocumentStatus = await page.evaluate(async (sessionId) => {
    const response = await fetch(`/api/bff/api/sessions/${sessionId}/feedback-document`, { cache: "no-store" });
    return response.status;
  }, seededFeedbackSessionId);
  expect(feedbackDocumentStatus).toBe(403);

  await page.goto(`/app/feedback/${seededFeedbackSessionId}`);
  await expect(page.getByRole("heading", { name: "피드백 문서는 정식 멤버에게만 열립니다." })).toBeVisible();
});
