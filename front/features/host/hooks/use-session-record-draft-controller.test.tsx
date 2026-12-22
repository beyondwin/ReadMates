import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  HostSessionRecordDraft,
  HostSessionRecordEditor,
  SessionRecordSnapshot,
} from "@/features/host/api/host-session-record-contracts";
import { useSessionRecordDraftController } from "./use-session-record-draft-controller";

const base: SessionRecordSnapshot = {
  schema: "readmates-session-record:v1",
  visibility: "MEMBER",
  publicationSummary: "저장된 초안",
  highlights: [],
  oneLineReviews: [],
  feedbackDocument: { fileName: "", title: "", markdown: "" },
};

function withSummary(publicationSummary: string): SessionRecordSnapshot {
  return { ...base, publicationSummary };
}

function draftOf(
  snapshot: SessionRecordSnapshot,
  draftRevision: number,
  baseLiveRevision = 3,
): HostSessionRecordDraft {
  return {
    sessionId: "session-1",
    baseLiveRevision,
    draftRevision,
    source: "MANUAL",
    restoredFromRevisionId: null,
    snapshot,
    updatedAt: "2026-07-25T00:01:00Z",
  };
}

function editorOf(
  draft: HostSessionRecordDraft | null,
  liveRevision = 3,
  liveSnapshot = base,
): HostSessionRecordEditor {
  return {
    sessionId: "session-1",
    liveRevision,
    liveSessionUpdatedAt: "2026-07-25T00:00:00Z",
    liveSnapshot,
    draft,
    draftLiveBaseStale: false,
    validationSummary: { valid: true, issues: [] },
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function setup(initialEditor = editorOf(draftOf(base, 4))) {
  const onSave = vi.fn();
  const onReload = vi.fn();
  const rendered = renderHook(
    ({ editor }) => useSessionRecordDraftController({ editor, onSave, onReload }),
    { initialProps: { editor: initialEditor } },
  );
  return { ...rendered, onSave, onReload };
}

const autosave = () => act(async () => {
  await vi.advanceTimersByTimeAsync(600);
});

describe("record draft adoption", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("locks editing until a committed draft is loaded so older content cannot overwrite it", async () => {
    const { result, onSave, onReload } = setup();
    const read = deferred<HostSessionRecordEditor>();
    onReload.mockReturnValue(read.promise);

    let reload!: Promise<boolean>;
    act(() => {
      result.current.adoptDraftRevision(8);
      reload = result.current.reloadDraft({ preserveUnsaved: true });
    });
    expect(result.current.editingLocked).toBe(true);
    act(() => result.current.updateSnapshot(withSummary("옛 내용에 덧붙인 입력")));
    await autosave();
    expect(onSave).not.toHaveBeenCalled();

    await act(async () => {
      read.resolve(editorOf(draftOf(withSummary("가져온 초안"), 8)));
      await reload;
    });
    expect(result.current.editingLocked).toBe(false);
    expect(result.current.snapshot).toEqual(withSummary("가져온 초안"));
    expect(result.current.saveState).toBe("saved");
    expect(result.current.expectedDraftRevision).toBe(8);
  });

  it("blocks instead of reporting saved when a committed draft cannot be loaded", async () => {
    const { result, onReload } = setup();
    onReload
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(editorOf(draftOf(withSummary("가져온 초안"), 8)));

    await act(async () => {
      result.current.adoptDraftRevision(8);
      expect(await result.current.reloadDraft({ preserveUnsaved: true })).toBe(false);
    });
    expect(result.current.saveState).toBe("stale");
    expect(result.current.editingLocked).toBe(false);
    expect(result.current.expectedDraftRevision).toBe(4);

    await act(async () => {
      await result.current.reloadDraft();
    });
    expect(result.current.saveState).toBe("saved");
    expect(result.current.snapshot).toEqual(withSummary("가져온 초안"));
  });

  it("keeps unsaved input and blocks when another draft is committed over it", async () => {
    const { result, onSave, onReload } = setup();
    act(() => result.current.updateSnapshot(withSummary("커밋 중 입력")));

    await act(async () => {
      result.current.adoptDraftRevision(8);
      expect(await result.current.reloadDraft({ preserveUnsaved: true })).toBe(false);
    });
    await autosave();

    expect(result.current.snapshot).toEqual(withSummary("커밋 중 입력"));
    expect(result.current.saveState).toBe("stale");
    expect(result.current.shouldBlockNavigation).toBe(true);
    expect(onReload).not.toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("restores the newest queued input when a reload fails during an in-flight save", async () => {
    const { result, onSave, onReload } = setup();
    const firstSave = deferred<HostSessionRecordDraft>();
    const read = deferred<HostSessionRecordEditor>();
    onSave
      .mockReturnValueOnce(firstSave.promise)
      .mockImplementation(async ({ request }) =>
        draftOf(request.snapshot, request.expectedDraftRevision + 1));
    onReload.mockReturnValue(read.promise);

    act(() => result.current.updateSnapshot(withSummary("X1")));
    await autosave();
    act(() => result.current.updateSnapshot(withSummary("X2")));
    await autosave();
    let reload!: Promise<boolean>;
    act(() => {
      reload = result.current.reloadDraft();
    });
    act(() => result.current.updateSnapshot(withSummary("잠긴 동안의 입력")));
    await act(async () => {
      read.reject(new Error("offline"));
      await reload;
    });

    expect(result.current.snapshot).toEqual(withSummary("X2"));
    expect(result.current.shouldBlockNavigation).toBe(true);
    await act(async () => firstSave.resolve(draftOf(withSummary("X1"), 5)));
    await autosave();
    expect(onSave.mock.lastCall?.[0].request.snapshot).toEqual(withSummary("X2"));
    expect(result.current.snapshot).toEqual(withSummary("X2"));
    expect(result.current.saveState).toBe("saved");
  });

  it("does not accept input that a successful reload would discard", async () => {
    const { result, onSave, onReload } = setup();
    onSave.mockRejectedValue({ code: "SESSION_RECORD_DRAFT_STALE" });
    const read = deferred<HostSessionRecordEditor>();
    onReload.mockReturnValue(read.promise);
    act(() => result.current.updateSnapshot(withSummary("충돌한 입력")));
    await autosave();

    let reload!: Promise<boolean>;
    act(() => {
      reload = result.current.reloadDraft();
    });
    act(() => result.current.updateSnapshot(withSummary("조회 중 입력")));
    expect(result.current.snapshot).toEqual(withSummary("충돌한 입력"));

    await act(async () => {
      read.resolve(editorOf(draftOf(withSummary("최신 초안"), 6)));
      await reload;
    });
    act(() => result.current.updateSnapshot(withSummary("이어 쓴 입력")));
    expect(result.current.snapshot).toEqual(withSummary("이어 쓴 입력"));
  });

  it("keeps editing locked until every overlapping operation has finished", async () => {
    const { result } = setup();
    const first = deferred<void>();
    const second = deferred<void>();
    act(() => {
      void result.current.runLocked(() => first.promise);
      void result.current.runLocked(() => second.promise);
    });
    await act(async () => first.resolve());
    expect(result.current.editingLocked).toBe(true);
    await act(async () => second.resolve());
    expect(result.current.editingLocked).toBe(false);
  });
});

describe("record draft cache synchronization", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows a draft whose save finished after the host returned", async () => {
    const { result, rerender } = setup();
    await act(async () => rerender({ editor: editorOf(draftOf(withSummary("늦게 저장된 입력"), 5)) }));

    expect(result.current.snapshot).toEqual(withSummary("늦게 저장된 입력"));
    expect(result.current.expectedDraftRevision).toBe(5);
    expect(result.current.saveState).toBe("saved");
  });

  it("does not replace unsaved input when the cached draft advances", async () => {
    const { result, rerender, onSave } = setup();
    onSave.mockRejectedValue({ code: "SESSION_RECORD_DRAFT_STALE" });
    act(() => result.current.updateSnapshot(withSummary("돌아와서 쓴 입력")));
    await act(async () => rerender({ editor: editorOf(draftOf(withSummary("늦게 저장된 입력"), 5)) }));

    expect(result.current.snapshot).toEqual(withSummary("돌아와서 쓴 입력"));
    expect(result.current.expectedDraftRevision).toBe(4);
    await autosave();
    expect(result.current.saveState).toBe("stale");
    expect(result.current.snapshot).toEqual(withSummary("돌아와서 쓴 입력"));
  });

  it("ignores a cached draft older than the one just saved", async () => {
    const { result, rerender, onSave } = setup(editorOf(null));
    onSave.mockResolvedValue(draftOf(withSummary("첫 저장"), 1));
    act(() => result.current.updateSnapshot(withSummary("첫 저장")));
    await autosave();
    await act(async () => rerender({ editor: editorOf(null) }));

    expect(result.current.snapshot).toEqual(withSummary("첫 저장"));
    expect(result.current.saveState).toBe("saved");
  });

  it("follows an applied record and a new draft whose revision restarts", async () => {
    const { result, rerender } = setup();
    await act(async () => rerender({ editor: editorOf(null, 4, withSummary("반영된 기록")) }));
    expect(result.current.snapshot).toEqual(withSummary("반영된 기록"));
    expect(result.current.saveState).toBe("idle");
    expect(result.current.expectedDraftRevision).toBeNull();

    await act(async () => rerender({ editor: editorOf(draftOf(withSummary("새 초안"), 1, 4), 4) }));
    expect(result.current.snapshot).toEqual(withSummary("새 초안"));
    expect(result.current.expectedDraftRevision).toBe(1);
  });
});
