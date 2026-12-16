import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { readmatesFetch } from "@/shared/api/client";
import type { FeedbackDocumentView } from "../model/feedback-document-model";
import { FeedbackLinkControls } from "./feedback-link-controls";

vi.mock("@/shared/api/client", async (original) => ({
  ...(await original<typeof import("@/shared/api/client")>()),
  readmatesFetch: vi.fn(),
}));
const fetcher = vi.mocked(readmatesFetch);
const speaker = (number: number) => ({
  number,
  name: "봄",
  blockKey: "b" + number,
  role: "",
  style: [],
  contributions: ["발언 " + number],
  problems: [],
  actionItems: [],
  revealingQuote: { quote: "", context: "", note: "" },
});
const document: FeedbackDocumentView = {
  sessionId: "s",
  documentVersion: "d",
  sessionNumber: 3,
  bookTitle: "우주",
  title: "모임",
  subtitle: "",
  date: "2026-09-01",
  fileName: "feedback.md",
  uploadedAt: "2026-09-01",
  metadata: [],
  observerNotes: [],
  participants: [speaker(1), speaker(2)],
};
const link = { proposalId: "p", blockKey: "b2", version: 1, status: "PENDING", expiresAt: "2099-01-01T12:00:00Z" };
const empty = { documentVersion: "d", link: null };
const pending = { documentVersion: "d", link };
const accepted = { documentVersion: "d", link: { ...link, version: 2, status: "ACCEPTED", expiresAt: null } };
const members = [
  { membershipId: "m1", displayName: "봄", accountName: "먼 봄" },
  { membershipId: "m2", displayName: "봄", accountName: "이른 봄" },
];
const choices = { documentVersion: "d", attendees: members, occupiedBlockKeys: [], occupiedMembershipIds: [] };
const show = vi.fn();
const reload = vi.fn();
const view = (host = false) =>
  render(
    <FeedbackLinkControls document={document} host={host} clubSlug="club" onReload={reload} showSpeaker={show} />,
  );
const click = async (name: string) => fireEvent.click(await screen.findByRole("button", { name }));

beforeEach(() => {
  fetcher.mockReset();
  show.mockClear();
  reload.mockClear();
});

it("requires a decision, resolves the exact speaker key despite duplicate names and removes only after confirmation", async () => {
  fetcher.mockResolvedValueOnce(pending).mockResolvedValueOnce(accepted).mockResolvedValueOnce(empty);
  view();
  await click("발언 확인하기");
  expect(screen.getByText("발언 2")).toBeVisible();
  expect(screen.queryByText("발언 1")).toBeNull();
  await click("이 대목 읽기");
  expect(show).toHaveBeenCalledWith(2);
  await click("내 발언으로 연결");
  await click("내 발언으로");
  expect(fetcher.mock.calls[1][1]?.method).toBe("PUT");
  expect(JSON.parse(String(fetcher.mock.calls[1][1]?.body))).toEqual({
    documentVersion: "d",
    proposalId: "p",
    version: 1,
    decision: "ACCEPT",
  });
  expect(screen.getByRole("link", { name: "대화의 변화" })).toHaveAttribute("href", "/app/me/reflections");
  await click("연결 해제");
  expect(screen.getByText(/회고도 삭제/)).toBeVisible();
  await click("취소");
  expect(fetcher).toHaveBeenCalledTimes(2);
  await click("연결 해제");
  await click("연결 지우기");
  await screen.findByText(/연결을 지웠어요/);
  expect(fetcher.mock.calls[2][0]).toBe("/api/me/feedback-links/s?documentVersion=d&proposalId=p&version=2");
  expect(fetcher.mock.calls[2][1]?.method).toBe("DELETE");
  expect(screen.queryByText("내 발언으로")).toBeNull();
});

it("never uses the name or ordinal to guess a missing speaker", async () => {
  fetcher.mockResolvedValueOnce({ ...pending, link: { ...link, blockKey: "other" } });
  const rendered = view();
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
  expect(rendered.container).toBeEmptyDOMElement();
  expect(show).not.toHaveBeenCalled();
});

it("requires a new document on version mismatch", async () => {
  fetcher.mockResolvedValueOnce({ ...accepted, documentVersion: "replaced" });
  view();
  await click("문서 다시 열기");
  expect(reload).toHaveBeenCalledTimes(1);
  expect(screen.queryByText("내 발언으로")).toBeNull();
});

it("allows refusing without losing access to the underlying document", async () => {
  fetcher.mockRejectedValueOnce(new TypeError()).mockResolvedValueOnce(pending).mockResolvedValueOnce(empty);
  view();
  await click("연결 다시 확인");
  await click("발언 확인하기");
  await click("연결하지 않기");
  expect(await screen.findByText(/제안을 거절/)).toBeVisible();
  expect(JSON.parse(String(fetcher.mock.calls[2][1]?.body)).decision).toBe("DECLINE");
  expect(reload).not.toHaveBeenCalled();
});

it("requires explicit host choices and hides occupied speakers and attendees", async () => {
  fetcher
    .mockResolvedValueOnce(empty)
    .mockResolvedValueOnce(empty)
    .mockResolvedValueOnce(choices)
    .mockResolvedValueOnce({ ...choices, occupiedBlockKeys: ["b2"], occupiedMembershipIds: ["m1"] })
    .mockResolvedValueOnce(empty)
    .mockResolvedValueOnce({ ...choices, occupiedBlockKeys: ["b2"], occupiedMembershipIds: ["m1"] });
  view(true);
  await click("발언 연결 제안");
  const people = await screen.findByLabelText("문서 속 발언자");
  expect(screen.getByLabelText("모임 참석자")).toBeDisabled();
  fireEvent.change(people, { target: { value: "b2" } });
  await click("이 대목 읽기");
  expect(show).toHaveBeenCalledWith(2);
  fireEvent.change(screen.getByLabelText("모임 참석자"), { target: { value: "m1" } });
  await click("이 멤버에게 제안");
  await screen.findByText(/연결을 제안했어요/);
  expect(JSON.parse(String(fetcher.mock.calls[3][1]?.body))).toMatchObject({
    documentVersion: "d",
    blockKey: "b2",
    membershipId: "m1",
  });
  expect(screen.queryByText(/참여자 2/)).toBeNull();
  expect(screen.queryByText(/먼 봄/)).toBeNull();
});
