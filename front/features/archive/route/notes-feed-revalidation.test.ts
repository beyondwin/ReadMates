import { createMemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NoteFeedPage, NoteSessionPage } from "@/features/archive/api/archive-contracts";
import { notesFeedLoader, type NotesFeedRouteData } from "@/features/archive/route/notes-feed-data";
import { notesFeedShouldRevalidate } from "@/features/archive/route/notes-feed-revalidation";
import type { ReadmatesApiContext } from "@/shared/api/client";

const { fetchNoteSessions, fetchNotesFeed } = vi.hoisted(() => ({
  fetchNoteSessions: vi.fn(),
  fetchNotesFeed: vi.fn(),
}));

vi.mock("@/features/archive/api/archive-api", () => ({ fetchNoteSessions, fetchNotesFeed }));
vi.mock("@/features/archive/route/archive-loader-auth", () => ({
  loadArchiveMemberAuth: async () => ({ allowed: true, auth: { membershipStatus: "ACTIVE" } }),
}));

function sessionsFor(clubSlug: string | undefined): NoteSessionPage {
  return {
    items: ["session-1", "session-2"].map((sessionId, index) => ({
      sessionId,
      sessionNumber: index + 1,
      bookTitle: `${clubSlug} 책`,
      date: "2026-05-20",
      questionCount: 1,
      oneLinerCount: 0,
      longReviewCount: 0,
      highlightCount: 0,
      totalCount: 1,
    })),
    nextCursor: null,
  };
}

function feedFor(sessionId: string, clubSlug: string | undefined): NoteFeedPage {
  return {
    items: [{
      sessionId,
      sessionNumber: 1,
      bookTitle: `${clubSlug} 책`,
      date: "2026-05-20",
      authorName: null,
      authorShortName: null,
      avatarKey: "cloud-green-book",
      kind: "QUESTION",
      text: `${clubSlug} ${sessionId} 노트`,
    }],
    nextCursor: null,
  };
}

let router: ReturnType<typeof createMemoryRouter> | undefined;

async function openNotes(initialEntry: string) {
  const opened = createMemoryRouter(
    [{
      path: "/clubs/:clubSlug/app",
      children: [{
        id: "notes",
        path: "notes",
        loader: notesFeedLoader,
        shouldRevalidate: notesFeedShouldRevalidate,
      }],
    }],
    { initialEntries: [initialEntry] },
  );
  router = opened;
  await vi.waitFor(() => expect(opened.state.initialized).toBe(true));
  expect(opened.state.errors ?? null).toBeNull();
  expect(fetchNotesFeed).toHaveBeenCalledTimes(1);
  return opened;
}

function shownNotes(opened: ReturnType<typeof createMemoryRouter>) {
  const data = opened.state.loaderData.notes as NotesFeedRouteData;
  return {
    books: data.noteSessions.items.map((session) => session.bookTitle),
    notes: data.items.items.map((item) => item.text),
  };
}

beforeEach(() => {
  fetchNoteSessions.mockImplementation(async (context?: ReadmatesApiContext) => sessionsFor(context?.clubSlug));
  fetchNotesFeed.mockImplementation(
    async (sessionId: string, context?: ReadmatesApiContext) => feedFor(sessionId, context?.clubSlug),
  );
});

afterEach(() => {
  router?.dispose();
  router = undefined;
  vi.resetAllMocks();
});

describe("notes feed revalidation", () => {
  it.each([
    { name: "sessionId가 없을 때", search: "" },
    { name: "sessionId가 같을 때", search: "?sessionId=session-1" },
  ])("$name 클럽을 바꾸면 새 클럽의 노트를 다시 불러온다", async ({ search }) => {
    const opened = await openNotes(`/clubs/alpha/app/notes${search}`);
    const sessionId = (opened.state.loaderData.notes as NotesFeedRouteData).selectedSessionId;
    expect(shownNotes(opened)).toEqual({
      books: ["alpha 책", "alpha 책"],
      notes: [`alpha ${sessionId} 노트`],
    });

    await opened.navigate(`/clubs/beta/app/notes${search}`);

    expect(opened.state.location.pathname).toBe("/clubs/beta/app/notes");
    expect(shownNotes(opened)).toEqual({
      books: ["beta 책", "beta 책"],
      notes: [`beta ${sessionId} 노트`],
    });
    expect(fetchNoteSessions).toHaveBeenCalledTimes(2);
    expect(fetchNoteSessions).toHaveBeenLastCalledWith({ clubSlug: "beta" }, expect.anything());
    expect(fetchNotesFeed).toHaveBeenCalledTimes(2);
    expect(fetchNotesFeed).toHaveBeenLastCalledWith(sessionId, { clubSlug: "beta" }, expect.anything());
  });

  it("같은 클럽과 회차에서 필터나 보기만 바꾸면 다시 불러오지 않는다", async () => {
    const opened = await openNotes("/clubs/alpha/app/notes?sessionId=session-1");

    await opened.navigate("/clubs/alpha/app/notes?sessionId=session-1&filter=questions");
    await opened.navigate("/clubs/alpha/app/notes?sessionId=session-1&view=feed");

    expect(opened.state.location.search).toBe("?sessionId=session-1&view=feed");
    expect(fetchNoteSessions).toHaveBeenCalledTimes(1);
    expect(fetchNotesFeed).toHaveBeenCalledTimes(1);
  });

  it("같은 주소에서 재시도하면 노트를 다시 불러온다", async () => {
    const opened = await openNotes("/clubs/alpha/app/notes?sessionId=session-1&filter=questions");

    await opened.revalidate();

    expect(fetchNoteSessions).toHaveBeenCalledTimes(2);
    expect(fetchNotesFeed).toHaveBeenCalledTimes(2);
  });

  it("같은 클럽에서 회차를 바꾸면 해당 회차의 노트를 불러온다", async () => {
    const opened = await openNotes("/clubs/alpha/app/notes?sessionId=session-1");

    await opened.navigate("/clubs/alpha/app/notes?sessionId=session-2");

    expect(shownNotes(opened).notes).toEqual(["alpha session-2 노트"]);
    expect(fetchNotesFeed).toHaveBeenCalledTimes(2);
  });
});
