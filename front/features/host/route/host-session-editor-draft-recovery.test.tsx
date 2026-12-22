import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  HostSessionRecordEditor,
  SessionRecordSnapshot,
} from "@/features/host/api/host-session-record-contracts";

const captured = vi.hoisted(() => ({
  props: null as Record<string, unknown> | null,
}));

vi.mock("@/features/host/ui/host-session-editor", () => ({
  default: (props: Record<string, unknown>) => {
    captured.props = props;
    return <div>record editor ready</div>;
  },
}));

vi.mock("@/features/host/route/host-notification-composer-controller", () => ({
  HostNotificationComposerController: () => null,
}));

vi.mock("@/features/host/api/host-session-record-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/host/api/host-session-record-api")>()),
  fetchHostSessionRecordEditor: vi.fn(),
  previewHostSessionRecordApply: vi.fn(),
  rebaseHostSessionRecordDraft: vi.fn(),
  saveHostSessionRecordDraft: vi.fn(),
}));

import {
  fetchHostSessionRecordEditor,
  previewHostSessionRecordApply,
  rebaseHostSessionRecordDraft,
  saveHostSessionRecordDraft,
} from "@/features/host/api/host-session-record-api";
import {
  hostSessionDetailQuery,
  hostSessionManualDispatchesQuery,
} from "@/features/host/queries/host-session-queries";
import {
  hostSessionRecordEditorQuery,
  hostSessionRecordHistoryQuery,
} from "@/features/host/queries/host-session-record-queries";
import { EditHostSessionRoute } from "./host-session-editor-route";

const context = { clubSlug: "club-a" };
const AUTOSAVE_WAIT = { timeout: 3_000 };

const savedSnapshot: SessionRecordSnapshot = {
  schema: "readmates-session-record:v1",
  visibility: "MEMBER",
  publicationSummary: "저장된 초안 요약",
  highlights: [],
  oneLineReviews: [],
  feedbackDocument: { fileName: "session-1.md", title: "피드백", markdown: "# 피드백" },
};

const typedSnapshot: SessionRecordSnapshot = {
  ...savedSnapshot,
  publicationSummary: "아직 저장되지 않은 수정",
};

function draftOf(snapshot: SessionRecordSnapshot, draftRevision: number) {
  return {
    sessionId: "session-1",
    baseLiveRevision: 3,
    draftRevision,
    source: "MANUAL" as const,
    restoredFromRevisionId: null,
    snapshot,
    updatedAt: "2026-07-25T00:01:00Z",
  };
}

function editorOf(snapshot: SessionRecordSnapshot, draftRevision: number): HostSessionRecordEditor {
  return {
    sessionId: "session-1",
    liveRevision: 3,
    liveSessionUpdatedAt: "2026-07-25T00:00:00Z",
    liveSnapshot: savedSnapshot,
    draft: draftOf(snapshot, draftRevision),
    draftLiveBaseStale: false,
    validationSummary: { valid: true, issues: [] },
  };
}

function workflow() {
  return captured.props?.recordWorkflow as {
    snapshot: SessionRecordSnapshot;
    saveState: string;
    expectedDraftRevision: number | null;
    editingLocked: boolean;
    onSnapshotChange: (snapshot: SessionRecordSnapshot) => void;
    onReloadDraft: (options?: { preserveUnsaved?: boolean }) => Promise<void>;
    onRebaseDraft: () => Promise<void>;
    onDraftCommitted: (result: {
      draftRevision: number;
      baseLiveRevision: number | null;
      liveApplied: boolean;
    }) => Promise<void>;
    confirmation: {
      open: boolean;
      preview: { draftRevision: number; visibility: string } | null;
      message: { kind: string; text: string } | null;
      onReview: () => Promise<void>;
    };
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

const afterAutosaveDelay = () => act(async () => {
  await new Promise((resolve) => setTimeout(resolve, 700));
});

async function reopenEditor(initialEditor = editorOf(savedSnapshot, 4)) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Number.POSITIVE_INFINITY },
      mutations: { retry: false },
    },
  });
  client.setQueryData(
    hostSessionDetailQuery("session-1", context).queryKey,
    { sessionId: "session-1" } as never,
  );
  client.setQueryData(
    hostSessionManualDispatchesQuery({ sessionId: "session-1", page: { limit: 20 } }, context).queryKey,
    { items: [], nextCursor: null } as never,
  );
  client.setQueryData(
    hostSessionRecordHistoryQuery("session-1", { limit: 30 }, context).queryKey,
    { items: [], nextCursor: null },
  );
  client.setQueryData(
    hostSessionRecordEditorQuery("session-1", context).queryKey,
    initialEditor,
  );
  const router = createMemoryRouter([{
    path: "/clubs/:clubSlug/app/host/sessions/:sessionId/edit",
    loader: () => ({ sessionId: "session-1" }),
    element: <EditHostSessionRoute onSessionRecordsChanged={vi.fn()} />,
  }, {
    path: "/away",
    element: <div>away</div>,
  }], { initialEntries: ["/clubs/club-a/app/host/sessions/session-1/edit?section=records"] });

  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await screen.findByText("record editor ready");
  return { client, router };
}

describe("record draft recovery in the host session editor", () => {
  beforeEach(() => {
    captured.props = null;
    vi.mocked(fetchHostSessionRecordEditor).mockReset();
    vi.mocked(previewHostSessionRecordApply).mockReset();
    vi.mocked(rebaseHostSessionRecordDraft).mockReset();
    vi.mocked(saveHostSessionRecordDraft).mockReset();
  });

  it("keeps an unsaved edit retryable when both the save and the reload fail", async () => {
    vi.mocked(saveHostSessionRecordDraft)
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue(draftOf(typedSnapshot, 5));
    vi.mocked(fetchHostSessionRecordEditor).mockRejectedValue(new Error("offline"));
    await reopenEditor();

    act(() => workflow().onSnapshotChange(typedSnapshot));
    await waitFor(() => expect(workflow().saveState).toBe("error"), AUTOSAVE_WAIT);
    await act(async () => workflow().onReloadDraft());

    expect(fetchHostSessionRecordEditor).toHaveBeenCalledTimes(1);
    expect(workflow().snapshot).toEqual(typedSnapshot);
    expect(workflow().saveState).toBe("error");
    expect(workflow().confirmation.message).toMatchObject({ kind: "alert" });

    act(() => workflow().onSnapshotChange(workflow().snapshot));
    await waitFor(() => expect(workflow().saveState).toBe("saved"), AUTOSAVE_WAIT);
    expect(saveHostSessionRecordDraft).toHaveBeenLastCalledWith(
      "session-1",
      { expectedDraftRevision: 4, snapshot: typedSnapshot },
      context,
    );
    expect(workflow().expectedDraftRevision).toBe(5);
  });

  it("stays blocked on a draft conflict until the latest draft is actually loaded", async () => {
    const otherHostSnapshot = { ...savedSnapshot, publicationSummary: "다른 호스트의 최신 초안" };
    vi.mocked(saveHostSessionRecordDraft).mockRejectedValue({ code: "SESSION_RECORD_DRAFT_STALE" });
    vi.mocked(fetchHostSessionRecordEditor)
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue(editorOf(otherHostSnapshot, 6));
    await reopenEditor();

    act(() => workflow().onSnapshotChange(typedSnapshot));
    await waitFor(() => expect(workflow().saveState).toBe("stale"), AUTOSAVE_WAIT);
    await act(async () => workflow().onReloadDraft());

    expect(workflow().saveState).toBe("stale");
    expect(workflow().snapshot).toEqual(typedSnapshot);

    await act(async () => workflow().onReloadDraft());

    expect(workflow().saveState).toBe("saved");
    expect(workflow().snapshot).toEqual(otherHostSnapshot);
    expect(workflow().expectedDraftRevision).toBe(6);
    expect(workflow().confirmation.message).toBeNull();
  });

  it("reviews exactly the rebased draft when the refresh after rebase is slow and fails", async () => {
    const read = deferred<HostSessionRecordEditor>();
    vi.mocked(rebaseHostSessionRecordDraft).mockResolvedValue(draftOf(savedSnapshot, 5));
    vi.mocked(fetchHostSessionRecordEditor).mockReturnValue(read.promise);
    vi.mocked(previewHostSessionRecordApply).mockResolvedValue({
      eventType: "SESSION_RECORD_UPDATED",
      expectedDraftHash: "a".repeat(64),
    } as never);
    await reopenEditor({ ...editorOf(savedSnapshot, 4), draftLiveBaseStale: true });

    let rebase!: Promise<void>;
    act(() => {
      rebase = workflow().onRebaseDraft();
    });
    await waitFor(() => expect(fetchHostSessionRecordEditor).toHaveBeenCalledTimes(1));
    expect(workflow().editingLocked).toBe(true);
    act(() => workflow().onSnapshotChange({ ...typedSnapshot, visibility: "PUBLIC" }));
    await afterAutosaveDelay();
    expect(saveHostSessionRecordDraft).not.toHaveBeenCalled();
    await act(async () => {
      read.reject(new Error("offline"));
      await rebase;
    });

    expect(workflow()).toMatchObject({
      editingLocked: false,
      snapshot: savedSnapshot,
      saveState: "saved",
      expectedDraftRevision: 5,
    });
    vi.stubGlobal("crypto", { randomUUID: () => "00000000-0000-4000-8000-000000000001" });
    try {
      await act(async () => workflow().confirmation.onReview());
    } finally {
      vi.unstubAllGlobals();
    }
    expect(workflow().confirmation.open).toBe(true);
    expect(workflow().confirmation.preview).toMatchObject({ draftRevision: 5, visibility: "MEMBER" });
    // The review dialog shows the snapshot on screen, so it must stay equal to the reviewed draft.
    act(() => workflow().onSnapshotChange(typedSnapshot));
    expect(workflow().snapshot).toEqual(savedSnapshot);
  });

  it("blocks when neither the rebase outcome nor the latest draft can be confirmed", async () => {
    vi.mocked(rebaseHostSessionRecordDraft).mockRejectedValue(new Error("offline"));
    vi.mocked(fetchHostSessionRecordEditor).mockRejectedValue(new Error("offline"));
    await reopenEditor({ ...editorOf(savedSnapshot, 4), draftLiveBaseStale: true });

    await act(async () => workflow().onRebaseDraft());

    expect(workflow().saveState).toBe("stale");
    expect(workflow().editingLocked).toBe(false);
  });

  it("does not let input typed during a slow import reload overwrite the imported draft", async () => {
    const imported = { ...savedSnapshot, publicationSummary: "가져온 초안" };
    const read = deferred<HostSessionRecordEditor>();
    vi.mocked(fetchHostSessionRecordEditor).mockReturnValue(read.promise);
    await reopenEditor();

    let committed!: Promise<void>;
    act(() => {
      committed = workflow().onDraftCommitted({ draftRevision: 8, baseLiveRevision: 3, liveApplied: false });
    });
    expect(workflow().editingLocked).toBe(true);
    expect(workflow().saveState).not.toBe("saved");
    act(() => workflow().onSnapshotChange(typedSnapshot));
    await afterAutosaveDelay();
    expect(saveHostSessionRecordDraft).not.toHaveBeenCalled();

    await act(async () => {
      read.resolve(editorOf(imported, 8));
      await committed;
    });
    expect(workflow()).toMatchObject({
      editingLocked: false,
      snapshot: imported,
      saveState: "saved",
      expectedDraftRevision: 8,
    });
  });

  it("offers a reload instead of saved when an imported draft cannot be loaded", async () => {
    const imported = { ...savedSnapshot, publicationSummary: "가져온 초안" };
    vi.mocked(fetchHostSessionRecordEditor)
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue(editorOf(imported, 8));
    const { client } = await reopenEditor();

    await act(async () => workflow().onDraftCommitted({
      draftRevision: 8,
      baseLiveRevision: 3,
      liveApplied: false,
    }));
    expect(workflow().saveState).toBe("stale");
    expect(workflow().confirmation.message).toMatchObject({ kind: "alert" });
    // Returning to the editor must read again instead of reusing the older cached draft.
    expect(client.getQueryState(
      hostSessionRecordEditorQuery("session-1", context).queryKey,
    )?.isInvalidated).toBe(true);

    await act(async () => workflow().onReloadDraft());
    expect(workflow().snapshot).toEqual(imported);
    expect(workflow().saveState).toBe("saved");
  });

  it("keeps input when a background AI completion asks for a reload", async () => {
    vi.mocked(saveHostSessionRecordDraft).mockResolvedValue(draftOf(typedSnapshot, 5));
    await reopenEditor();

    act(() => workflow().onSnapshotChange(typedSnapshot));
    await act(async () => workflow().onReloadDraft({ preserveUnsaved: true }));
    expect(fetchHostSessionRecordEditor).not.toHaveBeenCalled();
    expect(workflow().snapshot).toEqual(typedSnapshot);
    await waitFor(() => expect(workflow().saveState).toBe("saved"), AUTOSAVE_WAIT);
  });

  it("shows a save that finishes after the host leaves and returns", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    const lateSave = deferred<ReturnType<typeof draftOf>>();
    vi.mocked(saveHostSessionRecordDraft).mockReturnValue(lateSave.promise);
    const { router } = await reopenEditor();

    act(() => workflow().onSnapshotChange(typedSnapshot));
    await waitFor(() => expect(saveHostSessionRecordDraft).toHaveBeenCalledTimes(1), AUTOSAVE_WAIT);
    await act(async () => router.navigate("/away"));
    await screen.findByText("away");
    await act(async () => router.navigate("/clubs/club-a/app/host/sessions/session-1/edit?section=records"));
    await screen.findByText("record editor ready");
    expect(workflow().expectedDraftRevision).toBe(4);

    await act(async () => lateSave.resolve(draftOf(typedSnapshot, 5)));
    await waitFor(() => expect(workflow().snapshot).toEqual(typedSnapshot));
    expect(workflow().saveState).toBe("saved");
    expect(workflow().expectedDraftRevision).toBe(5);
    confirm.mockRestore();
  });
});
