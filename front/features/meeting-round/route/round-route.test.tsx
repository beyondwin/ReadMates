import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { ReactNode } from "react";
import { RoundRoute } from "./round-route";
import { RoundLink } from "./round-link";
import type { Round, RoundCommand, RoundItem } from "../model/round";
import { roundQuery } from "../queries/round-queries";

const scope = { sessionId: "s", userId: "u", membershipId: "m", clubSlug: "sai", host: false };
const first: RoundItem = { questionId: "a", questionVersion: 2, text: "여우는 언제부터 기다렸을까요?",
  authorName: "나은", avatarKey: "moon-green-book", draftThought: "세 시부터였을까요?", status: "PENDING" };
const second: RoundItem = { ...first, questionId: "b", text: "다음 질문 ".repeat(12).trim(), draftThought: null };
const live: Round = { phase: "LIVE", sessionId: "s", version: 3, current: first, questions: [first, second] };
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const press = (name: string | RegExp) => fireEvent.click(button(name));
const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });
const fetcher = vi.fn<(url: string, options: RequestInit) => Promise<Response>>();

function Link({ to, children }: { to: string; children: ReactNode }) {
  return <a href={to}>{children}</a>;
}

function show(host = true, participates = true, closed = false) {
  const account = { ...scope, role: host ? "HOST" : "MEMBER", authenticated: true, approvalState: "ACTIVE", membershipStatus: "ACTIVE" };
  const attendees = participates ? [{ membershipId: scope.membershipId }] : [];
  const router = createMemoryRouter([{
    path: "/clubs/:clubSlug/app/sessions/:sessionId/round",
    element: <RoundRoute host={host} Link={Link} />,
    loader: () => ({ auth: account, current: { currentSession: closed ? null : { sessionId: "s", attendees } } }),
    hydrateFallbackElement: <p>잠시만요</p>,
  }], { initialEntries: ["/clubs/sai/app/sessions/s/round"] });
  const queryClient = client();
  const view = render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>);
  return { ...view, queryClient };
}

beforeEach(() => {
  fetcher.mockReset();
  vi.stubGlobal("fetch", fetcher);
  vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => fn(0));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("meeting round route", () => {
  it("offers the archive after closing without requesting the old round", async () => {
    show(false, true, true);
    expect(await screen.findByRole("link", { name: "지난 모임 보기" })).toHaveAttribute("href", "/app/archive");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("does not query a round for a removed participant", async () => {
    show(false, false);
    expect(await screen.findByText(/참여자만 볼 수 있어요/)).toBeVisible();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("starts with no questions, refreshes, and keeps the host controls on the scoped BFF", async () => {
    let state: Round = { ...live, phase: "READY", questions: [], current: null };
    const changes: RoundCommand[] = [];
    fetcher.mockImplementation(async (path, init) => {
      expect(path).toBe("/api/bff/api/host/sessions/s/round" + (init.method === "POST" ? "/commands" : "") + "?clubSlug=sai");
      if (init.method === "POST") {
        expect(new Headers(init.headers).get("X-Readmates-Client-Contract")).toBe("v2");
        const command: RoundCommand = JSON.parse(String(init.body));
        changes.push(command);
        expect(command.expectedVersion).toBe(state.version);
        const phase = command.action === "END" ? "ENDED" : "LIVE";
        const status = command.action === "DEFER" ? "DEFERRED" : command.action === "DISCUSS" ? "DISCUSSED" : "PENDING";
        state = { ...state, phase, version: state.version + 1, questions: [{ ...first, status }, second],
          current: phase === "ENDED" ? null : command.questionId === "b" ? second : first };
      }
      return Response.json(state);
    });
    show();
    expect(await screen.findByText("아직 모인 질문이 없어요.")).toBeVisible();
    state = { ...state, questions: [first, second] };
    press("다시 확인");
    fireEvent.click(await screen.findByRole("button", { name: /진행 시작/ }));
    fireEvent.click(await screen.findByRole("button", { name: "다음에 이어가기" }));
    fireEvent.click(await screen.findByRole("button", { name: /다음으로 · 표시 취소/ }));
    fireEvent.click(await screen.findByRole("button", { name: "이야기했어요" }));
    expect(await screen.findByRole("button", { name: /나눈 질문 · 표시 취소/ })).toBeEnabled();
    press(/나은의 질문 다음 질문/);
    expect(await screen.findByRole("heading", { name: second.text })).toHaveClass("is-long");
    press("진행 마치기");
    press("계속 진행");
    expect(screen.queryByText("진행 종료 확인")).toBeNull();
    press("진행 마치기");
    press("진행 종료 확인");
    expect(await screen.findByRole("link", { name: "마감과 공개" })).toHaveAttribute("href", "/app/host/sessions/s/closing");
    press("다시 이어가기");
    await screen.findByText("진행 마치기");
    expect(changes.map(({ action }) => action)).toEqual(["START", "DEFER", "RESET", "DISCUSS", "SELECT", "END", "RESUME"]);
    expect(changes[4]).toMatchObject({ questionId: "b", questionVersion: 2 });
    expect(new Set(changes.map(({ requestId }) => requestId)).size).toBe(7);
  });

  it("shows only the member question, removes the previous thought on refresh, and clears on a loss of access", async () => {
    fetcher.mockImplementationOnce(async () => Response.json({ ...live, questions: undefined }))
      .mockImplementationOnce(async () => Response.json({ ...live, current: second, version: 4, questions: undefined }))
      .mockImplementationOnce(async () => Response.json({}, { status: 403 }));
    const { queryClient } = show(false);
    expect(await screen.findByText(first.text)).toBeVisible();
    expect(fetcher.mock.calls[0][0]).toBe("/api/bff/api/sessions/s/round?clubSlug=sai");
    expect(screen.queryByText("진행 마치기")).toBeNull();
    fireEvent.click(screen.getByText("글쓴이의 생각"));
    expect(screen.getByText(first.draftThought!)).toBeVisible();
    await queryClient.invalidateQueries();
    expect(await screen.findByText(second.text)).toBeVisible();
    expect(screen.queryByText(first.draftThought!)).toBeNull();
    await queryClient.invalidateQueries();
    expect(await screen.findByRole("alert")).toHaveTextContent("진행을 볼 수 없어요");
    expect(screen.queryByText(second.text)).toBeNull();
    expect(screen.queryByText("다시 연결")).toBeNull();
  });

  it.each([409, 503])("recovers after command status %i by reading the latest state without repeating a write", async (status) => {
    fetcher.mockImplementation(async (_path, init) => init.method === "POST"
      ? Response.json({}, { status }) : Response.json(live));
    show();
    fireEvent.click(await screen.findByRole("button", { name: "이야기했어요" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(status === 409 ? "순서가 바뀌었어요" : "반영됐는지");
    expect(screen.queryByText(first.text)).toBeNull();
    press("최신 순서 보기");
    await screen.findByText("다음에 이어가기");
    expect(fetcher.mock.calls.filter(([, init]) => init.method === "POST")).toHaveLength(1);
  });

  it("hides a failed read, reconnects, and shows the completion route to the member", async () => {
    fetcher.mockRejectedValueOnce(new Error("offline")).mockImplementationOnce(async () =>
      Response.json({ ...live, phase: "ENDED", current: null, questions: undefined }));
    show(false);
    fireEvent.click(await screen.findByRole("button", { name: "다시 연결" }));
    expect(await screen.findByText("질문 나누기를 마쳤어요.")).toBeVisible();
    expect(screen.getByRole("link", { name: "이번 모임으로" })).toHaveAttribute("href", "/app/session/current");
    expect(screen.queryByText("다시 이어가기")).toBeNull();
  });

  it("does not interrupt board reading and offers a return only while the host is live", async () => {
    const queryClient = client();
    const banner = (board: boolean) => <QueryClientProvider client={queryClient}>
      <RoundLink scope={scope} board={board} Link={Link} />
    </QueryClientProvider>;
    fetcher.mockImplementation(async () => Response.json({ ...live, phase: "READY", current: null }));
    const { rerender } = render(banner(false));
    const { queryKey } = roundQuery(scope);
    await waitFor(() => expect(queryClient.getQueryState(queryKey)?.status).toBe("success"));
    expect(screen.queryByRole("link")).toBeNull();
    queryClient.setQueryData(queryKey, { ...live, version: 4 });
    expect(await screen.findByText("지금 나누는 질문")).toHaveAttribute("href", "/app/sessions/s/round");
    rerender(banner(true));
    expect(screen.getByText("지금 질문으로")).toBeVisible();
    queryClient.setQueryData(queryKey, { ...live, version: 5, phase: "ENDED" });
    await waitFor(() => expect(screen.queryByRole("link")).toBeNull());
  });
});
