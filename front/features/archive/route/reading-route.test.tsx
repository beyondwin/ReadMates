import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ReadingBook } from "../model/reading-year";
import { ReadingRoute } from "./reading-route";

const request = vi.hoisted(() => vi.fn());
vi.mock("@/shared/api/client", () => ({ readmatesFetch: request }));

const passage = {
  id: "00000000-0000-0000-0000-000000000005",
  text: "잊지 않을 문장",
  page: 18,
  revision: 2,
};
const book: ReadingBook = {
  sessionId: "00000000-0000-0000-0000-000000000010",
  number: 1,
  date: "2025-12-31",
  title: "겨울",
  author: "작가",
  attended: true,
  image: null,
  participating: true,
  open: true,
  progress: 0,
  questions: [],
  passages: [passage],
  line: "하얀 산",
  review: null,
};
const other = {
  ...book,
  sessionId: "00000000-0000-0000-0000-000000000011",
  number: 2,
  title: "여름",
  open: false,
  date: "2026-09-01",
  passages: [],
};

function setup(search = "", active = true) {
  const client = new QueryClient();
  const prepare = vi.fn().mockResolvedValue(undefined);
  const router = createMemoryRouter(
    [
      {
        path: "/clubs/:clubSlug/app/me/reading",
        loader: () => ({
          auth: {
            authenticated: true,
            userId: "user",
            membershipId: "member",
            membershipStatus: active ? "ACTIVE" : "VIEWER",
            approvalState: active ? "ACTIVE" : "VIEWER",
          },
        }),
        hydrateFallbackElement: <div />,
        element: <ReadingRoute prepare={prepare} />,
      },
      { path: "/clubs/:clubSlug/app/sessions/:id", element: <h1>모임 기록</h1> },
    ],
    { initialEntries: ["/clubs/test/app/me/reading" + search] },
  );
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, prepare, user: userEvent.setup() };
}

beforeEach(() => {
  request.mockReset().mockResolvedValue([book, other]);
  // jsdom lacks the native modal methods exercised by the browser suite.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
});

it("blocks direct viewer requests without exposing earlier books", async () => {
  const { router } = setup("?view=books", false);
  expect(await screen.findByText(/활동 중인 멤버만/)).toBeVisible();
  expect(request).not.toHaveBeenCalled();
  expect(router.state.location.search).toBe("?view=books");
});

it("recovers a failed load, rejects a foreign selection and changes meeting within the current club", async () => {
  request.mockRejectedValueOnce(new Error("offline"));
  const { user, router } = setup("?book=elsewhere");
  await user.click(await screen.findByRole("button", { name: "다시 시도" }));
  await user.click(await screen.findByRole("button", { name: "내 밑줄 전체 보기" }));
  expect(await screen.findByText(passage.text)).toBeVisible();
  await user.selectOptions(screen.getByLabelText("다른 책으로 바꾸기"), other.sessionId);
  expect(router.state.location.search).toBe("?book=" + other.sessionId);
  expect(await screen.findByRole("link", { name: "그날의 기록으로" })).toHaveAttribute(
    "href",
    "/clubs/test/app/sessions/" + other.sessionId,
  );
  expect(request).toHaveBeenCalledWith("/api/me/reading", undefined, { clubSlug: "test" });
});

it("restores the expanded result and focus on back without exposing a search in navigation state", async () => {
  const { user, router } = setup("?view=books");
  await user.type(await screen.findByRole("searchbox"), "여름");
  await user.click(screen.getByRole("button", { name: /여름/ }));
  await user.click(screen.getByRole("link", { name: "그날의 모임 기록" }));
  expect(router.state.location.pathname).toBe("/clubs/test/app/sessions/" + other.sessionId);
  expect(JSON.stringify(router.state.location)).not.toContain("여름");
  await act(async () => {
    await router.navigate(-1);
  });
  expect(await screen.findByRole("searchbox")).toHaveValue("여름");
  await waitFor(() => expect(screen.getByRole("button", { name: /여름/ })).toHaveFocus());
  await act(async () => {
    await router.navigate("/clubs/another/app/me/reading?view=books");
  });
  expect(await screen.findByRole("searchbox")).toHaveValue("");
});

it("passes a private passage only to the preparation callback and allows recovery after failure", async () => {
  const { prepare, user } = setup();
  prepare.mockRejectedValueOnce(new Error()).mockResolvedValueOnce("질문에 빈칸이 없어요.");
  const button = await screen.findByRole("button", { name: "질문으로 옮기기" });
  await user.click(button);
  expect(await screen.findByText(/이번 모임을 확인하지 못했어요/)).toBeVisible();
  await user.click(button);
  expect(await screen.findByText(/질문에 빈칸/)).toBeVisible();
  await user.click(button);
  expect(prepare).toHaveBeenCalledWith(book.sessionId, passage);
  expect(screen.queryByText(/질문에 빈칸/)).toBeNull();
  expect(request).toHaveBeenCalledTimes(1);
});

it("creates, edits and deletes only the chosen revision, retaining edits on conflict", async () => {
  const { user } = setup();
  await user.click(await screen.findByRole("button", { name: "남기기" }));
  await user.type(screen.getByLabelText("책 쪽수"), "42");
  await user.type(screen.getByLabelText("문장"), "   ");
  await user.click(screen.getByRole("button", { name: "밑줄 저장" }));
  expect(screen.getByRole("alert")).toHaveTextContent("문장을 입력해 주세요.");
  await user.type(screen.getByLabelText("문장"), "첫 문장");
  await user.click(screen.getByRole("button", { name: "밑줄 저장" }));
  expect(await screen.findByText("내 밑줄에 저장했어요.")).toBeVisible();
  expect(request).toHaveBeenCalledWith(
    "/api/me/reading/passages",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ sessionId: book.sessionId, page: 42, text: "첫 문장" }),
    }),
    { clubSlug: "test" },
  );
  await user.click(screen.getByRole("button", { name: "수정" }));
  await user.type(screen.getByLabelText("문장"), " 수정");
  request.mockRejectedValueOnce({ status: 409 });
  await user.click(screen.getByRole("button", { name: "밑줄 저장" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("참여 상태가 바뀌었어요");
  expect(screen.getByLabelText("문장")).toHaveValue(passage.text + " 수정");
  expect(request).toHaveBeenCalledWith(
    "/api/me/reading/passages/" + passage.id,
    expect.objectContaining({
      method: "PUT",
      body: expect.stringContaining('"revision":2'),
    }),
    { clubSlug: "test" },
  );
  await user.click(screen.getByRole("button", { name: "취소" }));
  await user.click(screen.getByRole("button", { name: "삭제" }));
  request.mockRejectedValueOnce(new Error());
  await user.click(screen.getByRole("button", { name: "밑줄 삭제" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("저장하지 못했어요");
  await user.click(screen.getByRole("button", { name: "밑줄 삭제" }));
  expect(await screen.findByText("밑줄을 삭제했어요.")).toBeVisible();
  expect(request).toHaveBeenCalledWith(
    "/api/me/reading/passages/" + passage.id + "?revision=2",
    { method: "DELETE" },
    { clubSlug: "test" },
  );
});

it("cancels a new passage without a request and omits transfer for closed meetings", async () => {
  const { user } = setup("?book=" + other.sessionId);
  await user.click(await screen.findByRole("button", { name: "첫 밑줄 남기기" }));
  fireEvent(screen.getByRole("dialog"), new Event("cancel", { cancelable: true }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByRole("button", { name: "질문으로 옮기기" })).toBeNull();
  expect(request).toHaveBeenCalledTimes(1);
});

it("refetches all years for download even when the search shows one book", async () => {
  const create = vi.fn().mockReturnValue("blob:record");
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL = create;
    },
  );
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  try {
    const { user } = setup("?view=books");
    await user.type(await screen.findByRole("searchbox"), "겨울");
    expect(screen.queryByRole("button", { name: /여름/ })).toBeNull();
    await user.click(screen.getByRole("button", { name: "내 기록 내려받기" }));
    expect(await screen.findByText(/파일을 안전한 곳/)).toBeVisible();
    expect(click).toHaveBeenCalledOnce();
    expect(request).toHaveBeenCalledTimes(2);
    const file = create.mock.calls[0][0] as Blob;
    const data = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsText(file);
    });
    expect(JSON.parse(data).map((item: ReadingBook) => item.title)).toEqual(["겨울", "여름"]);
    expect(data).not.toContain(passage.id);
    create.mockImplementationOnce(() => {
      throw new Error();
    });
    await user.click(screen.getByRole("button", { name: "내 기록 내려받기" }));
    expect(await screen.findByText(/기록을 내려받지 못했어요/)).toBeVisible();
  } finally {
    vi.unstubAllGlobals();
  }
});
