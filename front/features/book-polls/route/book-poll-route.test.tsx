import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { apiErrorFromResponse } from "@/shared/api/errors";
import { readmatesFetch } from "@/shared/api/client";
import { BookPollRoute } from "./book-poll-route";

const auth = vi.hoisted(() => ({ authenticated: true, approvalState: "ACTIVE", role: "HOST", membershipStatus: "ACTIVE", membershipId: "m" }));
vi.mock("react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-router")>()),
  useLoaderData: () => ({ allowed: true, auth }),
  useParams: () => ({ clubSlug: "book-room" }),
}));
vi.mock("@/shared/api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/api/client")>()),
  readmatesFetch: vi.fn(),
}));
const fetcher = vi.mocked(readmatesFetch);
const poll = {
  id: "p",
  readingDate: "2099-11-10",
  deadline: "2099-10-31T15:00:00Z",
  closed: false,
  selected: null,
  myVote: null,
  books: [
    { title: "산", author: "한", position: 1, votes: 1 },
    { title: "바다", author: "김", position: 2, votes: 0 },
  ],
};
const Link = ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>;
const view = () => render(<BookPollRoute LinkComponent={Link} />);
const click = async (name: RegExp) => fireEvent.click(await screen.findByRole("button", { name }));
const fill = (label: RegExp, value: string, index = 0) => {
  fireEvent.change(screen.getAllByLabelText(label)[index], { target: { value } });
};

beforeEach(() => {
  fetcher.mockReset();
  auth.membershipStatus = "ACTIVE";
  auth.role = "HOST";
  auth.approvalState = "ACTIVE";
});

it("never fetches protected choices for a viewer", () => {
  auth.membershipStatus = "VIEWER";
  view();
  expect(screen.getByText(/정식 멤버/)).toBeVisible();
  expect(fetcher).not.toHaveBeenCalled();
});

it("edits candidates and validates a Korean local deadline before creating a scoped poll", async () => {
  fetcher.mockResolvedValueOnce({ poll: null }).mockResolvedValueOnce({ poll });
  view();
  await click(/후보 추가/);
  await click(/후보 3 삭제/);
  fill(/독서 예정일/, "2099-11-10");
  fill(/투표 마감/, "2099-10-31T23:30");
  for (const n of [0, 1]) {
    fill(/책 제목/, "산", n);
    fill(/저자/, "한", n);
  }
  await click(/투표 시작/);
  expect(await screen.findByText(/중복된 후보/)).toBeVisible();
  fill(/책 제목/, "바다", 1);
  fill(/저자/, "김", 1);
  fill(/투표 마감/, "2099-11-11T12:00");
  await click(/투표 시작/);
  expect(await screen.findByText(/예정일 사이/)).toBeVisible();
  fill(/투표 마감/, "2099-10-31T23:30");
  await click(/투표 시작/);
  expect(await screen.findByText("바다")).toBeVisible();
  expect(fetcher.mock.calls[1].slice(0, 3)).toEqual([
    "/api/host/book-polls",
    {
      method: "POST",
      body: JSON.stringify({
        books: [
          { title: "산", author: "한" },
          { title: "바다", author: "김" },
        ],
        deadline: "2099-10-31T14:30:00.000Z",
        readingDate: "2099-11-10",
      }),
    },
    { clubSlug: "book-room" },
  ]);
});

it("uses explicit PUT and DELETE for my choice, without host controls", async () => {
  auth.role = "MEMBER";
  fetcher
    .mockResolvedValueOnce({ poll })
    .mockResolvedValueOnce({ poll: { ...poll, myVote: 2 } })
    .mockResolvedValueOnce({ poll });
  view();
  await click(/바다/);
  expect(await screen.findByText(/내 선택/)).toBeVisible();
  await click(/바다/);
  await waitFor(() => expect(screen.queryByText(/내 선택/)).toBeNull());
  expect(fetcher.mock.calls.map(([path, init]) => [path, init?.method])).toEqual([
    ["/api/book-polls/current", undefined],
    ["/api/book-polls/p/my-vote", "PUT"],
    ["/api/book-polls/p/my-vote", "DELETE"],
  ]);
  expect(screen.queryByRole("button", { name: /마감/ })).toBeNull();
});

it("does not render a draft date or a host link in the member view even for a stale host response", async () => {
  auth.role = "MEMBER";
  fetcher.mockResolvedValueOnce({
    poll: { ...poll, closed: true, selected: 2, hostSessionId: "draft", meetingDate: "2099-11-15", currentMeeting: false },
  });
  view();
  expect(await screen.findByText(/투표와 참석 신청은 별개/)).toBeVisible();
  expect(screen.queryByText(/2099. 11. 15/)).toBeNull();
  expect(screen.queryByRole("link", { name: /만든 모임|참석 여부 확인/ })).toBeNull();
});

it("keeps closing separate from book selection and meeting creation", async () => {
  fetcher
    .mockResolvedValueOnce({ poll })
    .mockResolvedValueOnce({ poll: { ...poll, closed: true } })
    .mockResolvedValueOnce({ poll: { ...poll, closed: true, selected: 2, reason: "대출 가능" } });
  view();
  await click(/투표 마감하기/);
  await click(/계속 받기/);
  expect(fetcher).toHaveBeenCalledTimes(1);
  await click(/투표 마감하기/);
  await click(/지금 마감/);
  await screen.findByText(/결과를 보고/);
  await click(/바다/);
  expect(screen.getByRole("button", { name: /이 책으로 결정/ })).toBeDisabled();
  fill(/이 책을 고른 이유/, "대출 가능");
  await click(/이 책으로 결정/);
  expect(await screen.findByText(/선정 이유/)).toBeVisible();
  expect(screen.getByRole("link", { name: /다음 모임에 입력/ })).toHaveAttribute("href", "/app/host/sessions/new");
  expect(fetcher.mock.calls.map(([p]) => p)).toEqual([
    "/api/book-polls/current",
    "/api/host/book-polls/p/close",
    "/api/host/book-polls/p/select",
  ]);
});

it("rechecks after a lost response and recovers after a failed read", async () => {
  fetcher
    .mockRejectedValueOnce(new TypeError())
    .mockResolvedValueOnce({ poll })
    .mockRejectedValueOnce(new TypeError())
    .mockResolvedValueOnce({ poll: { ...poll, myVote: 1 } });
  view();
  await click(/다시 확인/);
  await click(/산/);
  expect(await screen.findByText(/내 선택/)).toBeVisible();
  expect(fetcher.mock.calls.filter(([, init]) => init?.method === "PUT")).toHaveLength(1);
});

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
});
afterAll(() => {
  Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
});

const nextBook = { title: "강", author: "박" };
const suggested = { ...poll, myVote: 1, books: [...poll.books, { ...nextBook, position: 3, votes: 0 }] };

it.each(["HOST", "MEMBER"])("lets %s recommend a book separately from their existing vote", async (role) => {
  auth.role = role;
  fetcher.mockResolvedValueOnce({ poll: { ...poll, myVote: 1 } }).mockResolvedValueOnce({ poll: suggested });
  view();
  await click(/^추천$/);
  expect(screen.getByRole("dialog", { name: "다음 책 추천" })).toBeVisible();
  expect(screen.getByLabelText("책 제목")).toHaveFocus();
  fill(/책 제목/, " 산 ");
  fill(/저자/, "한");
  await click(/후보에 추가/);
  expect(screen.getByText(/이미 후보에/)).toBeVisible();
  expect(fetcher).toHaveBeenCalledTimes(1);
  fill(/책 제목/, " 강 ");
  fill(/저자/, " 박 ");
  await click(/후보에 추가/);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(screen.getByRole("button", { name: /^추천$/ })).toHaveFocus();
  expect(fetcher.mock.calls[1].slice(0, 3)).toEqual([
    "/api/book-polls/p/candidates", { method: "POST", body: JSON.stringify(nextBook) }, { clubSlug: "book-room" },
  ]);
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(screen.getByRole("button", { name: /강/ })).toHaveAttribute("aria-pressed", "false");
  expect(screen.getByRole("button", { name: /산/ })).toHaveAttribute("aria-pressed", "true");
});

it("keeps an unsent suggestion after connection loss and allows an explicit retry", async () => {
  fetcher.mockResolvedValueOnce({ poll }).mockRejectedValueOnce(new TypeError())
    .mockResolvedValueOnce({ poll }).mockResolvedValueOnce({ poll: suggested });
  view();
  await click(/^추천$/);
  fill(/책 제목/, "강");
  fill(/저자/, "박");
  await click(/후보에 추가/);
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(3));
  const dialog = screen.getByRole("dialog");
  expect(dialog).toHaveTextContent(/저장 결과/);
  expect(screen.getByLabelText("책 제목")).toHaveValue("강");
  expect(screen.getByLabelText("저자")).toHaveValue("박");
  await click(/후보에 추가/);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(fetcher).toHaveBeenCalledTimes(4);
});

it.each([
  { ...poll, closed: true },
  { ...poll, books: Array.from({ length: 8 }, (_, i) => ({ ...poll.books[0], position: i + 1 })) },
])("hides the suggestion action when closed or full", async (result) => {
  fetcher.mockResolvedValueOnce({ poll: result });
  view();
  await screen.findByText(/11월 10일에 읽을 책/);
  expect(screen.queryByRole("button", { name: /^추천$/ })).toBeNull();
});

it("does not fetch poll candidates while membership approval is pending", () => {
  auth.approvalState = "PENDING";
  view();
  expect(screen.getByText(/정식 멤버/)).toBeVisible();
  expect(fetcher).not.toHaveBeenCalled();
});

it("returns focus to the reading date when someone else filled the last place", async () => {
  const conflict = await apiErrorFromResponse(new Response(null, { status: 409 }));
  const full = { ...poll, books: Array.from({ length: 8 }, (_, i) => ({ ...poll.books[0], position: i + 1 })) };
  fetcher.mockResolvedValueOnce({ poll }).mockRejectedValueOnce(conflict).mockResolvedValueOnce({ poll: full });
  view();
  await click(/^추천$/);
  fill(/책 제목/, " 하늘");
  fill(/저자/, "   ");
  await click(/후보에 추가/);
  expect(screen.getByLabelText("저자")).toHaveFocus();
  expect(fetcher).toHaveBeenCalledTimes(1);
  fill(/저자/, "김");
  await click(/후보에 추가/);
  expect(await screen.findByText(/후보 여덟 권이 모두 찼어요/)).toBeVisible();
  expect(screen.queryByRole("button", { name: /후보에 추가/ })).toBeNull();
  await click(/^닫기$/);
  expect(screen.getByRole("heading", { name: /11월 10일/ })).toHaveFocus();
  expect(screen.queryByRole("button", { name: /^추천$/ })).toBeNull();
});

it("clears the form and ballot on a membership denial", async () => {
  const denied = await apiErrorFromResponse(new Response(null, { status: 403 }));
  fetcher.mockResolvedValueOnce({ poll }).mockRejectedValue(denied);
  view();
  await click(/^추천$/);
  fill(/책 제목/, "아직 쓴 책");
  fill(/저자/, "한");
  await click(/후보에 추가/);
  await screen.findByText(/멤버 자격/);
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByText("바다")).toBeNull();
  expect(screen.queryByDisplayValue("아직 쓴 책")).toBeNull();
});
