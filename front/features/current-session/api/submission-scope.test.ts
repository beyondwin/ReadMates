import { expect, it, vi, afterEach } from "vitest";
import {
  saveCurrentSessionCheckin, saveCurrentSessionLongReview, saveCurrentSessionQuestions, updateCurrentSessionRsvp,
} from "./current-session-api";

afterEach(() => { vi.unstubAllGlobals(); });

it("binds each preparation write to the meeting displayed when editing started", async () => {
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetch);
  const scope = { clubSlug: "my-book" };
  const sessionId = "previous";
  await updateCurrentSessionRsvp("GOING", scope, sessionId);
  await saveCurrentSessionCheckin(25, scope, sessionId);
  await saveCurrentSessionLongReview("글", scope, sessionId);
  await saveCurrentSessionQuestions([], scope, { sessionId, submissionVersion: 2, draftVersion: 7 });
  expect(fetch.mock.calls.map(([, init]) => JSON.parse(init.body))).toEqual([
    { sessionId, status: "GOING" }, { sessionId, readingProgress: 25 }, { sessionId, body: "글" },
    { sessionId, questions: [], submissionVersion: 2, draftVersion: 7 },
  ]);
});
