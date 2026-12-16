import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getCurrentSession } from "@/features/current-session/api/current-session-api";
import { preparationKey } from "@/features/current-session/queries/preparation-drafts";
import { fetchReading } from "@/features/archive/api/personal-reading";
import { emptyMyJourneyPage } from "@/features/archive/model/my-reading-shelf-model";
import { currentSessionContractFixture } from "@/tests/unit/api-contract-fixtures";
import MyRecordsRoutePage from "./my-records";

vi.mock("@/features/current-session/api/current-session-api", () => ({ getCurrentSession: vi.fn() }));

vi.mock("@/features/archive/api/personal-reading", () => ({ fetchReading: vi.fn(), savePassage: vi.fn() }));

const previousBook = {
  sessionId: "past-book", number: 3, date: "2026-01-11", title: "밤의 산책", author: "나무", image: null,
  open: false, participating: true, attended: true, progress: 90, line: "천천히 걸어야 보였다.",
  questions: [], passages: [], review: null,
};
const reader = { userId: "reader-user", membershipId: "member-guest" };
const session = currentSessionContractFixture.currentSession;
const club = "/clubs/reading-sai/app";

function renderRecords({ draft, readOnly = false }: { draft?: string[]; readOnly?: boolean } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  if (draft) {
    const key = preparationKey(reader.userId, "reading-sai", reader.membershipId, session.sessionId);
    client.setQueryData([...key, "question"], draft);
  }
  const router = createMemoryRouter([{
    path: "/clubs/:clubSlug/app/me/records",
    loader: () => ({
      ...emptyMyJourneyPage(),
      ...(readOnly ? {} : { reader, questions: [], reviews: [] }),
    }),
    Component: MyRecordsRoutePage,
    hydrateFallbackElement: <p>불러오는 중</p>,
  }], { initialEntries: [club + "/me/records"] });
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>);
}

describe("my records current meeting", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(fetchReading).mockResolvedValue([]);
    vi.mocked(getCurrentSession).mockResolvedValue(currentSessionContractFixture);
  });
  afterEach(cleanup);

  it("links only previous personal lines to the matching club record", async () => {
    vi.mocked(fetchReading).mockResolvedValue([
      { ...previousBook, open: true, line: "지금 쓰는 글" },
      previousBook,
      { ...previousBook, participating: false, line: "참여 해제" },
      { ...previousBook, line: "  ", title: "빈 문장" },
    ]);
    renderRecords();
    const lines = within(await screen.findByRole("region", { name: "지난 한줄평" }));
    expect(await lines.findByRole("link", { name: /천천히 걸어야/ })).toHaveAttribute(
      "href", club + "/sessions/past-book#my-line",
    );
    expect(fetchReading).toHaveBeenCalledWith("reading-sai");
    expect(lines.getAllByRole("link")).toHaveLength(1);
    expect(lines.queryByText("지금 쓰는 글")).toBeNull();
  });

  it("reveals older lines in order without fetching another copy of the personal history", async () => {
    vi.mocked(fetchReading).mockResolvedValue(Array.from({ length: 7 }, (_, index) => ({
      ...previousBook, sessionId: String(index), line: "기록 " + index,
    })));
    renderRecords();
    const expand = await screen.findByRole("button", { name: "지난 한줄평 더 보기" });
    expect(screen.queryByText("기록 6")).toBeNull();
    await userEvent.click(expand);
    expect(screen.getByText("기록 6")).toBeVisible();
    expect(expand).not.toBeInTheDocument();
    expect(fetchReading).toHaveBeenCalledTimes(1);
  });

  it("retries a failed personal history independently from the current meeting", async () => {
    vi.mocked(fetchReading).mockRejectedValueOnce(new Error("offline")).mockResolvedValue([previousBook]);
    renderRecords();
    await userEvent.click(await screen.findByRole("button", { name: "한줄평 다시 불러오기" }));
    expect(await screen.findByText(previousBook.line)).toBeVisible();
    expect(getCurrentSession).toHaveBeenCalledTimes(1);
    expect(fetchReading).toHaveBeenCalledTimes(2);
  });

  it("opens the first free question, keeping saved questions, lines and reviews in the current club", async () => {
    vi.mocked(getCurrentSession).mockResolvedValue({
      currentSession: { ...session, myQuestions: [{ ...session.myQuestions[0], text: "누구의 이야기일까요? (17쪽)" }] },
    });
    renderRecords();
    expect(await screen.findByRole("link", { name: "두 번째 질문" })).toHaveAttribute(
      "href", club + "/session/current?panel=write&question=2",
    );
    expect(getCurrentSession).toHaveBeenCalledWith({ clubSlug: "reading-sai" });
    const current = within(screen.getByRole("region", { name: "이번 모임" }));
    expect(current.getByRole("link", { name: /17쪽.*누구의 이야기/ })).toHaveAttribute(
      "href", club + "/session/current?panel=write&question=1",
    );
    expect(current.getByRole("link", { name: /한줄평/ })).toHaveAttribute("href", club + "/session/current?panel=after");
    expect(current.getByRole("link", { name: /장문 서평/ })).toHaveAttribute("href", club + "/session/current?panel=review");
    expect(screen.queryByText(/내 초안/)).toBeNull();
    expect(screen.queryByText(/공동 서평/)).toBeNull();
  });

  it("targets the saved slot even when the first priority is empty", async () => {
    vi.mocked(getCurrentSession).mockResolvedValue({ currentSession: { ...session, myQuestions: [session.myQuestions[1]] } });
    renderRecords();
    expect(await screen.findByRole("link", { name: /내 질문 2/ })).toHaveAttribute(
      "href", club + "/session/current?panel=write&question=2",
    );
    expect(screen.getByRole("link", { name: "두 번째 질문" })).toHaveAttribute(
      "href", club + "/session/current?panel=write&question=1",
    );
  });

  it("links directly to the editor for an empty meeting", async () => {
    vi.mocked(getCurrentSession).mockResolvedValue({ currentSession: { ...session, myQuestions: [] } });
    renderRecords();
    expect(await screen.findByRole("link", { name: "질문 쓰기" })).toHaveAttribute("href", club + "/session/current?panel=write");
    expect(screen.getByText("아직 질문이 없어요.")).toBeVisible();
  });

  it("lets readers review their prepared questions", async () => {
    renderRecords();
    expect(await screen.findByRole("link", { name: "내 질문 보기" })).toHaveAttribute(
      "href", club + "/session/current?panel=write&question=1",
    );
  });

  it("offers management when all five question slots are occupied", async () => {
    const myQuestions = Array.from({ length: 5 }, (_, index) => ({
      ...session.myQuestions[0], priority: index + 1, text: "이 작품을 어떻게 읽었나요? " + (index + 1),
    }));
    vi.mocked(getCurrentSession).mockResolvedValue({ currentSession: { ...session, myQuestions } });
    renderRecords();
    expect(await screen.findByRole("link", { name: "내 질문 관리" })).toHaveAttribute(
      "href", club + "/session/current?panel=write&question=1",
    );
    expect(screen.getByRole("link", { name: /질문 5 수정/ })).toHaveAttribute(
      "href", club + "/session/current?panel=write&question=5",
    );
  });

  it("resumes a changed question in its own slot without rendering private drafts", async () => {
    renderRecords({ draft: [session.myQuestions[0].text, "작성 중인 질문"] });
    expect(await screen.findByRole("link", { name: "이어서 쓰기" })).toHaveAttribute(
      "href", club + "/session/current?panel=write&question=2",
    );
    expect(screen.queryByText("작성 중인 질문")).toBeNull();
  });

  it("keeps previous records and retries just the failed meeting", async () => {
    vi.mocked(getCurrentSession).mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ currentSession: null });
    renderRecords();
    const retry = await screen.findByRole("button", { name: "다시 시도" });
    expect(screen.getByRole("heading", { name: "지난 질문" })).toBeVisible();
    await userEvent.click(retry);
    expect(await screen.findByText("아직 열린 모임이 없어요.")).toBeVisible();
    expect(getCurrentSession).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("link", { name: "질문 쓰기" })).toBeNull();
  });

  it("does not offer writing actions when removed from this session", async () => {
    vi.mocked(getCurrentSession).mockResolvedValue({
      currentSession: { ...session, attendees: [{ ...session.attendees[1], participationStatus: "REMOVED" }] },
    });
    renderRecords();
    expect(await screen.findByRole("link", { name: "모임 질문 보기" })).toHaveAttribute(
      "href", club + "/session/current?panel=board",
    );
    expect(screen.queryByText(/API에서 온/)).toBeNull();
  });

  it("does not request current private writing without active membership", async () => {
    renderRecords({ readOnly: true });
    expect(await screen.findByRole("heading", { name: "내 기록" })).toBeVisible();
    expect(screen.queryByRole("region", { name: "이번 모임" })).toBeNull();
    expect(getCurrentSession).not.toHaveBeenCalled();
    expect(fetchReading).not.toHaveBeenCalled();
  });
});
