import { expect, test } from "@playwright/experimental-ct-react";
import type { SessionClosingBoardView } from "@/features/host/model/session-closing-model";
import { SessionClosingBoard } from "./session-closing-board";

const blockedView: SessionClosingBoardView = {
  sessionState: "CLOSED",
  title: "No.07 · 마감 점검 책",
  subtitle: "2026-06-18 · 게스트 열람",
  statusLabel: "차단",
  statusTone: "danger",
  primaryAction: {
    label: "모임 기록 검토",
    reason: "모임 요약과 하이라이트, 한줄평, 피드백 문서 중 빠진 내용이 있는지 확인해 주세요.",
    tone: "danger",
    href: "/app/host/sessions/11111111-1111-1111-1111-111111111111/edit?records=json",
  },
  checklist: [
    {
      id: "SESSION_CLOSED",
      label: "회차 마감",
      detail: "모임은 닫혔습니다.",
      state: "DONE",
      stateLabel: "완료",
      tone: "ok",
      href: "/app/host/sessions/11111111-1111-1111-1111-111111111111/edit",
      actionLabel: "확인하기",
    },
    {
      id: "RECORD_PACKAGE_SAVED",
      label: "모임 기록",
      detail: "공개 요약과 하이라이트를 다시 확인해야 합니다.",
      state: "ACTION_REQUIRED",
      stateLabel: "조치 필요",
      tone: "warn",
      href: "/app/host/sessions/11111111-1111-1111-1111-111111111111/edit?records=json",
      actionLabel: "확인하기",
    },
    {
      id: "FEEDBACK_DOCUMENT_READY",
      label: "피드백 문서 준비",
      detail: "피드백 문서를 읽을 수 없어요. 파일 형식을 확인하세요.",
      state: "BLOCKED",
      stateLabel: "차단",
      tone: "danger",
      href: null,
      actionLabel: "상태 확인",
    },
  ],
  surfaces: [
    {
      id: "HOST",
      title: "호스트 문서",
      detail: "호스트가 모임 기록과 마감 상태를 관리할 수 있어요.",
      tone: "danger",
      href: "/app/host/sessions/11111111-1111-1111-1111-111111111111/edit",
      actionLabel: "호스트 문서 확인",
    },
    {
      id: "MEMBER",
      title: "멤버 회고",
      detail: "멤버 회고 진입은 아직 확인되지 않았습니다.",
      tone: "muted",
      href: null,
      actionLabel: "멤버 회고 확인",
    },
    {
      id: "PUBLIC",
      title: "공개 기록",
      detail: "아직 공개 사이트에 게시되지 않았어요.",
      tone: "muted",
      href: null,
      actionLabel: "공개 기록 확인",
    },
  ],
  evidence: [
    { label: "공개 요약", value: "없음" },
    { label: "하이라이트", value: "0" },
    { label: "한줄평", value: "0" },
    { label: "피드백 문서", value: "확인 필요" },
    { label: "최근 멤버 알림", value: "없음" },
  ],
};

const publishedView: SessionClosingBoardView = {
  sessionState: "PUBLISHED",
  title: "No.08 · 공개 완료 책",
  subtitle: "2026-06-25 · 게스트 열람",
  statusLabel: "발행 완료",
  statusTone: "ok",
  primaryAction: {
    label: "추가 조치 없음",
    reason: "모임 기록과 알림 확인을 마쳤어요.",
    tone: "ok",
    href: null,
  },
  checklist: [
    {
      id: "SESSION_CLOSED",
      label: "회차 마감",
      detail: "모임은 닫혔습니다.",
      state: "DONE",
      stateLabel: "완료",
      tone: "ok",
      href: "/app/host/sessions/22222222-2222-2222-2222-222222222222/edit",
      actionLabel: "확인하기",
    },
    {
      id: "RECORD_PACKAGE_SAVED",
      label: "모임 기록",
      detail: "공개 요약, 하이라이트, 한줄평이 저장되었습니다.",
      state: "DONE",
      stateLabel: "완료",
      tone: "ok",
      href: "/app/host/sessions/22222222-2222-2222-2222-222222222222/edit?records=json",
      actionLabel: "확인하기",
    },
    {
      id: "FEEDBACK_DOCUMENT_READY",
      label: "피드백 문서 준비",
      detail: "피드백 문서를 멤버가 열람할 수 있습니다.",
      state: "DONE",
      stateLabel: "완료",
      tone: "ok",
      href: "/app/feedback/22222222-2222-2222-2222-222222222222",
      actionLabel: "확인하기",
    },
  ],
  surfaces: [
    {
      id: "HOST",
      title: "호스트 문서",
      detail: "호스트가 모임 기록과 마감 상태를 관리할 수 있어요.",
      tone: "ok",
      href: "/app/host/sessions/22222222-2222-2222-2222-222222222222/edit",
      actionLabel: "호스트 문서 확인",
    },
    {
      id: "MEMBER",
      title: "멤버 회고",
      detail: "멤버가 지난 모임 기록과 피드백으로 돌아갈 수 있습니다.",
      tone: "ok",
      href: "/app/sessions/22222222-2222-2222-2222-222222222222",
      actionLabel: "멤버 회고 확인",
    },
    {
      id: "PUBLIC",
      title: "공개 기록",
      detail: "공개 사이트에서 게시한 기록을 확인할 수 있어요.",
      tone: "ok",
      href: "/sessions/22222222-2222-2222-2222-222222222222",
      actionLabel: "공개 기록 확인",
    },
  ],
  evidence: [
    { label: "공개 요약", value: "저장됨" },
    { label: "하이라이트", value: "4" },
    { label: "한줄평", value: "6" },
    { label: "피드백 문서", value: "열람 가능" },
    { label: "최근 멤버 알림", value: "발송됨" },
  ],
};

test("SessionClosingBoard renders blocked host closing state", async ({ mount, page }) => {
  await page.setViewportSize({ width: 480, height: 900 });
  const component = await mount(
    <div className="nr-reader nr-host" style={{ width: "100%" }}>
      <SessionClosingBoard view={blockedView} />
    </div>,
  );

  expect(await page.evaluate(() => window.innerWidth)).toBe(480);
  expect(await component.locator(".rm-host-closing-board__surfaces").evaluate((element) =>
    getComputedStyle(element).gridTemplateColumns.split(" ").length,
  )).toBe(1);
  expect(await component.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  for (const copy of await component.locator(".rm-host-closing-board__checklist-item .small").all()) {
    const fontSize = await copy.evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));
    expect(fontSize).toBeGreaterThanOrEqual(14);
  }
  for (const action of await component.locator(".rm-host-closing-board__checklist-item a").all()) {
    const fontSize = await action.evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));
    expect(fontSize).toBeGreaterThanOrEqual(14);
  }
  for (const copy of await component.locator(".rm-host-closing-board__surface .body").all()) {
    const fontSize = await copy.evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));
    expect(fontSize).toBeGreaterThanOrEqual(16);
  }
  await expect(component.getByText("모임을 마쳤어요.", { exact: false })).toBeVisible();
  await expect(component).toHaveScreenshot("host-closing-board-blocked.png");
});

test("SessionClosingBoard renders published host closing state", async ({ mount, page }) => {
  await page.setViewportSize({ width: 480, height: 900 });
  const component = await mount(
    <div className="nr-reader nr-host" style={{ width: "100%" }}>
      <SessionClosingBoard view={publishedView} />
    </div>,
  );

  expect(await page.evaluate(() => window.innerWidth)).toBe(480);
  expect(await component.locator(".rm-host-closing-board__surfaces").evaluate((element) =>
    getComputedStyle(element).gridTemplateColumns.split(" ").length,
  )).toBe(1);
  expect(await component.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  for (const copy of await component.locator(".rm-host-closing-board__checklist-item .small").all()) {
    const fontSize = await copy.evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));
    expect(fontSize).toBeGreaterThanOrEqual(14);
  }
  for (const action of await component.locator(".rm-host-closing-board__checklist-item a").all()) {
    const fontSize = await action.evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));
    expect(fontSize).toBeGreaterThanOrEqual(14);
  }
  for (const copy of await component.locator(".rm-host-closing-board__surface .body").all()) {
    const fontSize = await copy.evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));
    expect(fontSize).toBeGreaterThanOrEqual(16);
  }
  await expect(component.locator(".nr-exposure-note")).toHaveCount(0);
  await expect(component).toHaveScreenshot("host-closing-board-published.png");
});
