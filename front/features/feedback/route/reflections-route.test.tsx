import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readmatesFetch } from "@/shared/api/client";
import { apiErrorFromResponse } from "@/shared/api/errors";
import { ReflectionsRoute } from "./reflections-route";

vi.mock("@/shared/api/client", async (original) => ({
  ...(await original<typeof import("@/shared/api/client")>()),
  readmatesFetch: vi.fn(),
}));
const request = vi.mocked(readmatesFetch);
const path = "/api/me/reflections";
const entry = (n: number) => ({
  linkId: "entry-" + n,
  sessionId: "session-" + n,
  bookTitle: "책 " + n,
  date: "2026-10-0" + n,
  sessionNumber: n,
  quote: "내 말 " + n,
  observation: "피드백 관찰 " + n,
  nextStep: "다음 제안 " + n,
});
const data = { entries: [entry(3), entry(2), entry(1)], notes: [] };
const pair = { firstId: "entry-2", secondId: "entry-3" };
const withNote = (body: string) => ({ ...data, notes: [{ ...pair, body, version: "v+1" }] });
const httpError = (status: number) => apiErrorFromResponse(new Response(null, { status }));
const button = (name: string) => screen.getByRole("button", { name });
function open(role = "MEMBER", client = new QueryClient(), state?: unknown) {
  const active = role !== "VIEWER";
  const auth = {
    authenticated: true,
    role,
    membershipStatus: active ? "ACTIVE" : "VIEWER",
    approvalState: active ? "ACTIVE" : "VIEWER",
    userId: "u",
    membershipId: "m",
  };
  const router = createMemoryRouter(
    [
      {
        path: "/clubs/:clubSlug/app/me/reflections",
        loader: () => ({ auth, allowed: true }),
        element: <ReflectionsRoute />,
        hydrateFallbackElement: <div />,
      },
    ],
    { initialEntries: [{ pathname: "/clubs/club/app/me/reflections", state }] },
  );
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

beforeEach(() => {
  request.mockReset().mockResolvedValue(data);
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(() => {
  Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
});

it("does not request private notes for a viewer", async () => {
  open("VIEWER");
  expect(await screen.findByText(/정식 멤버만/)).toBeVisible();
  expect(request).not.toHaveBeenCalled();
});

it.each([0, 1])("explains the two meeting requirement with %i available", async (count) => {
  request.mockResolvedValue({ ...data, entries: data.entries.slice(0, count) });
  open();
  expect(await screen.findByText(/두 모임의 발언을 연결/)).toBeVisible();
  expect(screen.getByRole("link", { name: /피드백 모아보기/ })).toHaveAttribute(
    "href",
    "/clubs/club/app/archive?view=report",
  );
  expect(screen.queryByRole("button", { name: "회고 쓰기" })).toBeNull();
});

it("orders the latest pair from past to present, separates the evidence and changes the selection", async () => {
  const user = open("HOST");
  await screen.findByText("2회 · 책 2");
  expect(request.mock.calls[0][0]).toBe(path);
  expect(request.mock.calls[0][2]).toEqual({ clubSlug: "club" });
  expect(screen.queryByText("1회 · 책 1")).toBeNull();
  expect([...document.querySelectorAll("summary")].map((s) => s.textContent)).toEqual([
    "2회 · 책 2",
    "3회 · 책 3",
  ]);
  await user.click(screen.getByText("2회 · 책 2"));
  expect(screen.getByText("내 말 2")).toBeVisible();
  expect(screen.getByText("피드백 관찰 2")).toBeVisible();
  expect(screen.getByText("다음 제안 2")).toBeVisible();
  expect(screen.getByRole("link", { name: "2회 피드백 원문" })).toHaveAttribute(
    "href",
    "/clubs/club/app/feedback/session-2",
  );
  await user.click(button("회차 바꾸기"));
  await user.selectOptions(screen.getByRole("combobox", { name: "두 번째 모임" }), "entry-1");
  await user.click(button("두 모임 보기"));
  // The old picker can receive native dialog focus while the route is still changing.
  await screen.findByText("1회 · 책 1");
  await waitFor(() => expect(button("회차 바꾸기")).toHaveFocus());
  expect([...document.querySelectorAll("summary")].map((s) => s.textContent)).toEqual([
    "1회 · 책 1",
    "2회 · 책 2",
  ]);
});

it("saves only the selected pair, edits using the prior version and requires explicit deletion", async () => {
  request
    .mockResolvedValueOnce(data)
    .mockResolvedValueOnce(withNote("스스로 묻기"))
    .mockResolvedValueOnce(withNote("다시 묻기"))
    .mockResolvedValueOnce(data);
  const user = open();
  await user.click(await screen.findByRole("button", { name: "회고 쓰기" }));
  const input = screen.getByRole("textbox", { name: "나만의 회고" });
  expect(input).toHaveAttribute("maxlength", "500");
  expect(screen.getByText(/연결.*회고도 삭제/)).toBeVisible();
  expect(button("회고 저장")).toBeDisabled();
  await user.type(input, "  스스로 묻기  ");
  await user.click(button("회고 저장"));
  expect(await screen.findByText("스스로 묻기")).toBeVisible();
  expect(JSON.parse(String(request.mock.calls[1][1]?.body))).toEqual({
    ...pair,
    version: null,
    body: "스스로 묻기",
  });
  await user.click(button("수정"));
  await user.clear(screen.getByRole("textbox"));
  await user.type(screen.getByRole("textbox"), "다시 묻기");
  await user.click(button("회고 저장"));
  expect(await screen.findByText("다시 묻기")).toBeVisible();
  expect(JSON.parse(String(request.mock.calls[2][1]?.body))).toEqual({
    ...pair,
    version: "v+1",
    body: "다시 묻기",
  });
  await user.click(button("삭제"));
  await user.click(button("취소"));
  expect(request).toHaveBeenCalledTimes(3);
  await user.click(button("삭제"));
  await user.click(button("회고 삭제"));
  await screen.findByRole("button", { name: "회고 쓰기" });
  expect(request.mock.calls[3][0]).toBe(path + "?firstId=entry-2&secondId=entry-3&version=v%2B1");
  expect(request.mock.calls[3][1]?.method).toBe("DELETE");
  expect(screen.queryByText("다시 묻기")).toBeNull();
});

it("restores the latest note after conflict and keeps an unsaved draft on transient failure", async () => {
  request
    .mockResolvedValueOnce(withNote("예전 글"))
    .mockRejectedValueOnce(await httpError(503))
    .mockRejectedValueOnce(await httpError(409))
    .mockResolvedValueOnce(withNote("다른 탭의 글"));
  const user = open();
  await user.click(await screen.findByRole("button", { name: "수정" }));
  await user.type(screen.getByRole("textbox"), " 수정");
  await user.click(button("회고 저장"));
  expect(await screen.findByRole("alert")).toHaveTextContent("다시 시도");
  expect(screen.getByRole("textbox")).toHaveValue("예전 글 수정");
  await user.click(button("회고 저장"));
  expect(await screen.findByText("다른 탭의 글")).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent("최신");
  expect(request).toHaveBeenCalledTimes(4);
  await user.click(button("작성 중인 글 다시 열기"));
  expect(screen.getByRole("textbox")).toHaveValue("예전 글 수정");
  await user.click(button("닫기"));
});

it("offers retry on load failure and drops all note content if access is withdrawn", async () => {
  request
    .mockRejectedValueOnce(await httpError(503))
    .mockResolvedValueOnce(withNote("내 글"))
    .mockRejectedValueOnce(await httpError(403));
  const user = open();
  await user.click(await screen.findByRole("button", { name: "다시 시도" }));
  await user.click(await screen.findByRole("button", { name: "삭제" }));
  await user.click(button("회고 삭제"));
  await waitFor(() => expect(screen.queryByText("내 글")).toBeNull());
  expect(screen.getByRole("alert")).toHaveTextContent("권한");
});

it("finds a saved reflection from an older pair even when stored in reverse key order", async () => {
  request.mockResolvedValue({
    ...data,
    notes: [{ firstId: "entry-3", secondId: "entry-1", body: "두 계절 사이", version: "v2" }],
  });
  const user = open();
  await screen.findByRole("heading", { name: "두 모임에서 받은 피드백" });
  expect(screen.getByText("저장한 회고 1편")).toBeVisible();
  await user.click(button("회차 바꾸기"));
  await user.selectOptions(screen.getByRole("combobox", { name: "저장한 회고" }), "v2");
  expect(screen.getByRole("combobox", { name: "첫 번째 모임" })).toHaveValue("entry-1");
  await user.click(button("회고 이어 읽기"));
  expect(await screen.findByText("두 계절 사이")).toBeVisible();
  await user.click(button("회차 바꾸기"));
  await user.selectOptions(screen.getByRole("combobox", { name: "첫 번째 모임" }), "entry-3");
  expect(screen.getByText("서로 다른 두 모임을 골라 주세요.")).toBeVisible();
  expect(button("두 모임 보기")).toBeDisabled();
  await user.click(button("취소"));
});

it("keeps a missing quote distinct from an observation and never invents a next step", async () => {
  request.mockResolvedValue({
    ...data,
    entries: data.entries
      .slice(0, 2)
      .map((row) => ({ ...row, quote: null, observation: null, nextStep: null })),
  });
  const user = open();
  await user.click(await screen.findByText("2회 · 책 2"));
  expect(screen.getAllByText(/직접 인용한 발언이 없어요/)[0]).toBeVisible();
  expect(screen.queryByText("다음 모임을 위한 제안")).toBeNull();
  expect(screen.queryByRole("button", { name: "회차 바꾸기" })).toBeNull();
});

const enabled = { ...withNote("비공개 글"), analysisAvailable: true };
const insight = {
  ...pair,
  title: "말을 고른 두 순간",
  observation: "두 번 모두 어떤 말을 골랐을까요?",
  firstEvidence: "말 2",
  secondEvidence: "말 3",
};
const startLabel = "AI로 두 발언 살펴보기";
const sendLabel = "두 발언만 보내고 질문 받기";
async function reviewQuotes(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole("button", { name: startLabel }));
  expect(screen.getByRole("region", { name: "AI에 보낼 두 발언" })).toHaveTextContent(/내 말 2.*내 말 3/);
}

it.each([
  data,
  { ...enabled, analysisAvailable: false },
  { ...enabled, entries: [entry(3), { ...entry(2), quote: " " }] },
])("keeps the personal note usable when comparison is unavailable %#", async (sheet) => {
  request.mockResolvedValue(sheet);
  open();
  await screen.findByText("피드백 관찰 2");
  expect(screen.queryByRole("button", { name: startLabel })).toBeNull();
  expect(request).toHaveBeenCalledTimes(1);
});

it("requires explicit review and keeps both excerpts separate from the note", async () => {
  request.mockResolvedValueOnce(enabled).mockResolvedValueOnce(insight);
  const user = open("HOST");
  await reviewQuotes(user);
  await user.click(button("취소"));
  expect(request).toHaveBeenCalledTimes(1);
  await reviewQuotes(user);
  await user.click(button(sendLabel));
  expect(request.mock.calls[1][0]).toBe(path + "/insight");
  expect(request.mock.calls[1][1]?.method).toBe("POST");
  expect(JSON.parse(String(request.mock.calls[1][1]?.body))).toEqual({ ...pair, consent: true });
  expect(request.mock.calls[1][2]).toEqual({ clubSlug: "club" });
  const result = await screen.findByRole("region", { name: "두 발언으로 만든 AI 질문" });
  expect(result).toHaveFocus();
  expect(result).toHaveTextContent(insight.observation);
  expect([...result.querySelectorAll("blockquote")].map((q) => q.textContent)).toEqual(["말 2", "말 3"]);
  expect(result).not.toHaveTextContent("비공개 글");
  await user.click(button("AI 질문 닫기"));
  expect(screen.queryByText(insight.title)).toBeNull();
  await waitFor(() => expect(button(startLabel)).toHaveFocus());
  expect(screen.getByText("비공개 글")).toBeVisible();
});

it.each([
  [400, /인용문을 확인/],
  [429, /다른 요청/],
  [503, /사용할 수 없어요/],
] as const)("does not retry %i until the reader checks the quotes again", async (status, message) => {
  request.mockResolvedValueOnce(enabled).mockRejectedValueOnce(await httpError(status));
  const user = open();
  await reviewQuotes(user);
  await user.click(button(sendLabel));
  expect(await screen.findByRole("alert")).toHaveTextContent(message);
  expect(screen.getByRole("region", { name: "AI 질문 요청 실패" })).toHaveFocus();
  await user.click(button("다시 확인하기"));
  expect(screen.getByRole("region", { name: "AI에 보낼 두 발언" })).toHaveFocus();
  expect(button(sendLabel)).toBeEnabled();
  expect(request).toHaveBeenCalledTimes(2);
});

it("refreshes a changed source and clears private content after withdrawal", async () => {
  request.mockResolvedValueOnce(enabled).mockRejectedValueOnce(await httpError(409))
    .mockResolvedValueOnce(enabled).mockRejectedValueOnce(await httpError(403));
  const user = open();
  await reviewQuotes(user);
  await user.click(button(sendLabel));
  expect(await screen.findByRole("status")).toHaveTextContent("발언");
  expect(request.mock.calls[2][0]).toBe(path);
  await reviewQuotes(user);
  await user.click(button(sendLabel));
  expect(await screen.findByRole("alert")).toHaveTextContent("권한");
  expect(screen.queryByText("비공개 글")).toBeNull();
});

it("keeps focus on the evidence when a question arrives after the reader moved on", async () => {
  let reply!: (value: unknown) => void;
  request.mockResolvedValueOnce(enabled).mockReturnValueOnce(new Promise((resolve) => { reply = resolve; }));
  const user = open();
  await reviewQuotes(user);
  await user.click(button(sendLabel));
  await user.click(screen.getByText("2회 · 책 2"));
  const evidence = screen.getByRole("link", { name: "2회 피드백 원문" });
  evidence.focus();
  expect(evidence).toHaveFocus();
  await act(async () => { reply(insight); });
  expect(await screen.findByText(insight.title)).toBeVisible();
  expect(evidence).toHaveFocus();
  expect(screen.getByText("내 말 2", { selector: "details blockquote" })).toBeVisible();
});

it("does not jump back when the reader has scrolled past the pending panel", async () => {
  let reply!: (value: unknown) => void;
  request.mockResolvedValueOnce(enabled).mockReturnValueOnce(new Promise((resolve) => { reply = resolve; }));
  const user = open();
  await reviewQuotes(user);
  await user.click(button(sendLabel));
  const pending = screen.getByRole("region", { name: "AI 질문 기다리는 중" });
  expect(pending).toHaveFocus();
  vi.spyOn(pending, "getBoundingClientRect").mockReturnValue(new DOMRect(16, -240, 288, 160));
  await act(async () => { reply(insight); });
  const question = await screen.findByRole("region", { name: "두 발언으로 만든 AI 질문" });
  expect(question).not.toHaveFocus();
});

it("aborts the comparison when switching pairs and ignores a late reply", async () => {
  let reply!: (value: unknown) => void;
  request.mockResolvedValueOnce(enabled).mockReturnValueOnce(new Promise((resolve) => { reply = resolve; }));
  const user = open();
  await reviewQuotes(user);
  await user.click(button(sendLabel));
  expect(screen.getByRole("status")).toHaveTextContent("살펴보고");
  await user.click(button("회차 바꾸기"));
  await user.selectOptions(screen.getByRole("combobox", { name: "첫 번째 모임" }), "entry-1");
  await user.click(button("두 모임 보기"));
  await waitFor(() => expect(request.mock.calls[1][1]?.signal?.aborted).toBe(true));
  reply(insight);
  expect(await screen.findByText("피드백 관찰 1")).toBeVisible();
  expect(screen.queryByText(insight.title)).toBeNull();
});

it.each([
  { ...insight, secondId: "different" },
  { ...insight, firstEvidence: insight.secondEvidence },
  { ...insight, secondEvidence: " " },
])("rejects a result not grounded in this pair %#", async (malformed) => {
  request.mockResolvedValueOnce(enabled).mockResolvedValueOnce(malformed);
  const user = open();
  await reviewQuotes(user);
  await user.click(button(sendLabel));
  expect(await screen.findByRole("alert")).toHaveTextContent("근거를 찾지 못했어요");
  expect(screen.queryByText(insight.title)).toBeNull();
  expect(screen.getByText("비공개 글")).toBeVisible();
});

it("clears the interpretation after a quote changes without discarding the personal note", async () => {
  request.mockResolvedValueOnce(enabled).mockResolvedValueOnce(insight);
  const client = new QueryClient();
  const user = open("MEMBER", client);
  await reviewQuotes(user);
  await user.click(button(sendLabel));
  expect(await screen.findByRole("heading", { name: insight.title })).toBeVisible();
  act(() => {
    client.setQueryData(["reflections", "club", "u", "m"], {
      ...enabled,
      entries: [{ ...entry(3), quote: "수정한 원문" }, entry(2), entry(1)],
    });
  });
  await waitFor(() => expect(screen.queryByText(insight.title)).toBeNull());
  expect(screen.getByText("비공개 글")).toBeVisible();
  await user.click(button(startLabel));
  expect(screen.getByRole("region", { name: "AI에 보낼 두 발언" })).toHaveTextContent("수정한 원문");
});

it("discards results on pagehide even if the browser keeps the page alive", async () => {
  request.mockResolvedValueOnce(enabled).mockResolvedValueOnce(insight);
  const user = open();
  await reviewQuotes(user);
  await user.click(button(sendLabel));
  expect(await screen.findByText(insight.title)).toBeVisible();
  act(() => { window.dispatchEvent(new Event("pagehide")); });
  expect(screen.queryByText(insight.title)).toBeNull();
  expect(button(startLabel)).toBeEnabled();
});

it("cancels a pending request without a retry or late access error", async () => {
  let reject!: (error: unknown) => void;
  request.mockResolvedValueOnce(enabled).mockReturnValueOnce(new Promise((_, fail) => { reject = fail; }));
  const user = open();
  await reviewQuotes(user);
  await user.click(button(sendLabel));
  expect(screen.getByRole("region", { name: "AI 질문 기다리는 중" })).toHaveFocus();
  expect(screen.getByRole("status")).toHaveTextContent("두 발언");
  await user.click(button("기다리기 중단"));
  await waitFor(() => expect(button(startLabel)).toHaveFocus());
  expect(request.mock.calls[1][1]?.signal?.aborted).toBe(true);
  await act(async () => { reject(await httpError(403)); });
  expect(screen.getByText("비공개 글")).toBeVisible();
  expect(request).toHaveBeenCalledTimes(2);
});

it("explains a changed comparison when a previously selected link is gone on return", async () => {
  open("MEMBER", new QueryClient(), { reflectionRounds: [1, 4] });
  await screen.findByText("2회 · 책 2");
  expect(screen.getByRole("status")).toHaveTextContent("최근 두 모임");
  expect(screen.getByText("3회 · 책 3")).toBeVisible();
  expect(screen.queryByText("1회 · 책 1")).toBeNull();
});
