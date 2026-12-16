import { afterEach, expect, it, vi } from "vitest";
import { QuestionWorkspace } from "./question-workspace";

function setup() {
  const initial = { submissionVersion: 1, draftVersion: 0, baseSubmissionVersion: null, updatedAt: null, questions: [] };
  const draft = { ...initial, draftVersion: 1, updatedAt: "today", baseSubmissionVersion: 1, questions: [{ text: "가" }] };
  const api = {
    load: vi.fn().mockResolvedValue({ draft: initial, published: [] }),
    save: vi.fn().mockResolvedValue(draft),
    discard: vi.fn().mockResolvedValue({ ...initial, draftVersion: 2 }),
    submit: vi.fn().mockResolvedValue({
      submissionVersion: 2, draftVersion: 2, questions: [{ priority: 1, questionId: "created", text: "가" }],
    }),
    isConflict: (error: unknown) => error === 409,
    isDenied: (error: unknown) => error === 403,
  };
  const workspace = new QuestionWorkspace(api);
  return { workspace, api, draft };
}
afterEach(() => { vi.useRealTimers(); });

it("waits for composition and serializes edits with the confirmed version", async () => {
  vi.useFakeTimers();
  const { workspace, api, draft } = setup();
  await workspace.load();
  workspace.compose(true);
  workspace.edit([{ clientId: "q", text: "가" }]);
  await vi.advanceTimersByTimeAsync(1200);
  expect(api.save).not.toHaveBeenCalled();
  const slow = Promise.withResolvers<typeof draft>();
  api.save.mockReturnValueOnce(slow.promise);
  workspace.compose(false);
  await vi.advanceTimersByTimeAsync(1000);
  workspace.edit([{ clientId: "q", text: "가나" }]);
  await vi.advanceTimersByTimeAsync(1100);
  expect(api.save).toHaveBeenCalledTimes(1);
  slow.resolve(draft);
  await vi.advanceTimersByTimeAsync(1100);
  expect(api.save).toHaveBeenLastCalledWith({ submissionVersion: 1, draftVersion: 1 }, [{ text: "가나" }]);
  workspace.stop();
});

it("never automatically revives a discarded draft from another tab", async () => {
  const { workspace, api } = setup();
  await workspace.load();
  workspace.edit([{ clientId: "q", text: "가" }]);
  api.save.mockRejectedValueOnce(409);
  await workspace.flush();
  expect(workspace.snapshot().phase).toBe("conflict");
  expect(workspace.snapshot().inputs[0].text).toBe("가");
  workspace.chooseRemote();
  expect(workspace.snapshot().inputs[0].text).toBe("");
  expect(api.save).toHaveBeenCalledTimes(1);
});

it("keeps typing during submission and uses the new ID for the next save", async () => {
  const { workspace, api } = setup();
  await workspace.load();
  workspace.edit([{ clientId: "q", text: "가" }]);
  const result = workspace.submit();
  workspace.edit([{ clientId: "q", text: "가나" }]);
  await result;
  await workspace.flush();
  expect(api.save).toHaveBeenLastCalledWith({ submissionVersion: 2, draftVersion: 2 }, [{ questionId: "created", text: "가나" }]);
});

it("blocks writes on restore failure and removes private text when permission is lost", async () => {
  const { workspace, api } = setup();
  api.load.mockRejectedValueOnce(500);
  await workspace.load();
  await workspace.flush();
  expect(api.save).not.toHaveBeenCalled();
  await workspace.load();
  workspace.edit([{ clientId: "q", text: "가" }]);
  api.save.mockRejectedValueOnce(403);
  await workspace.flush();
  expect(workspace.snapshot().phase).toBe("denied");
  expect(workspace.snapshot().inputs[0].text).toBe("");
});

it("only loads private text after opening an editor and coalesces repeated opens", async () => {
  const { workspace, api } = setup();
  expect(api.load).not.toHaveBeenCalled();
  await Promise.all([workspace.open(), workspace.open()]);
  workspace.edit([{ clientId: "q", text: "쓰는 중" }]);
  await workspace.open();
  expect(api.load).toHaveBeenCalledTimes(1);
  expect(workspace.snapshot().inputs[0].text).toBe("쓰는 중");
  workspace.stop();
});

it("allows an explicit local choice after a conflicting submission without recycling a deleted ID", async () => {
  const { workspace, api, draft } = setup();
  await workspace.load();
  api.load.mockResolvedValueOnce({ draft: { ...draft, submissionVersion: 2, baseSubmissionVersion: 2 }, published: [] });
  workspace.edit([{ clientId: "q", questionId: "deleted", text: "재작성" }]);
  api.submit.mockRejectedValueOnce(409);
  await workspace.submit();
  expect(workspace.snapshot().phase).toBe("conflict");
  workspace.keepLocal();
  await workspace.flush();
  expect(api.save).toHaveBeenCalledWith({ submissionVersion: 2, draftVersion: 1 }, [{ text: "재작성" }]);
});

it("checks a lost successful submission against the stored version without sending it twice", async () => {
  const { workspace, api, draft } = setup();
  await workspace.load();
  workspace.edit([{ clientId: "q", text: "가" }]);
  api.submit.mockRejectedValueOnce(new TypeError("disconnected"));
  api.load.mockResolvedValueOnce({
    draft: { ...draft, updatedAt: null, submissionVersion: 2, baseSubmissionVersion: null, questions: [] },
    published: [{ priority: 1, questionId: "new", text: "가" }],
  });
  await workspace.submit();
  expect(api.submit).toHaveBeenCalledTimes(1);
  expect(workspace.snapshot().phase).toBe("submitted");
  expect(workspace.snapshot().inputs[0].questionId).toBe("new");
});

it("leaves the existing draft untouched until the author resolves a changed submission", async () => {
  const { workspace, api, draft } = setup();
  api.load.mockResolvedValueOnce({
    draft: { ...draft, submissionVersion: 2 },
    published: [{ questionId: "p", priority: 1, text: "이미 남긴 질문" }],
  });
  await workspace.open();
  expect(workspace.snapshot().phase).toBe("conflict");
  await workspace.submit();
  expect(api.submit).not.toHaveBeenCalled();
  workspace.chooseRemote();
  await workspace.flush();
  expect(api.discard).toHaveBeenCalledWith({ submissionVersion: 2, draftVersion: 1 });
  expect(workspace.snapshot().inputs[0].text).toBe("이미 남긴 질문");
});

it("drops a delayed recovery result after switching accounts", async () => {
  const { workspace } = setup();
  const pending = workspace.open();
  workspace.stop();
  await pending;
  expect(workspace.snapshot().phase).toBe("loading");
});

it("retains text on a connection failure and only clears it after a confirmed discard", async () => {
  const { workspace, api } = setup();
  await workspace.open();
  workspace.edit([{ clientId: "q", text: "가" }]);
  api.save.mockRejectedValueOnce(503);
  await workspace.flush();
  expect(workspace.snapshot().inputs[0].text).toBe("가");
  expect(workspace.snapshot().phase).toBe("failed");
  workspace.retry();
  await workspace.flush();
  expect(workspace.snapshot().phase).toBe("saved");
  await workspace.discard();
  expect(workspace.snapshot().inputs[0].text).toBe("");
  expect(workspace.snapshot().phase).toBe("discarded");
});
