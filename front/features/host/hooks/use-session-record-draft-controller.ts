import { useCallback, useEffect, useRef, useState } from "react";
import type {
  HostSessionRecordDraft,
  HostSessionRecordEditor,
  SaveHostSessionRecordDraftRequest,
  SessionRecordSnapshot,
} from "@/features/host/api/host-session-record-contracts";
import {
  isNewerRecordVersion,
  recordDraftVersion,
} from "@/features/host/model/host-session-record-editor-model";

export type DraftSaveState = "idle" | "dirty" | "saving" | "saved" | "error" | "stale";

function isDraftStaleError(error: unknown) {
  return Boolean(
    error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code?: unknown }).code === "SESSION_RECORD_DRAFT_STALE",
  );
}

function editorVersion(editor: HostSessionRecordEditor) {
  return editor.draft
    ? recordDraftVersion(editor.draft)
    : { liveRevision: editor.liveRevision, draftRevision: 0 };
}

/**
 * The snapshot, its revision, and its save state always describe the same draft:
 * - editing is locked while a draft from outside this editor is being adopted;
 * - if that draft cannot be loaded, the editor becomes "stale" until a reload succeeds;
 * - unsaved input is replaced only when the host explicitly asks for the other draft.
 */
export function useSessionRecordDraftController({
  editor,
  onSave,
  onReload,
}: {
  editor: HostSessionRecordEditor;
  onSave: (variables: {
    sessionId: string;
    request: SaveHostSessionRecordDraftRequest;
  }) => Promise<HostSessionRecordDraft>;
  onReload: () => Promise<HostSessionRecordEditor | undefined>;
}) {
  const [snapshot, setRenderedSnapshot] = useState<SessionRecordSnapshot>(
    () => editor.draft?.snapshot ?? editor.liveSnapshot,
  );
  const snapshotRef = useRef(snapshot);
  const [saveState, setRenderedSaveState] = useState<DraftSaveState>(
    () => editor.draft ? "saved" : "idle",
  );
  const saveStateRef = useRef(saveState);
  const editorRef = useRef(editor);
  const [expectedDraftRevision, setExpectedDraftRevision] = useState<number | null>(
    editor.draft?.draftRevision ?? null,
  );
  const expectedDraftRevisionRef = useRef(expectedDraftRevision);
  const [initialVersion] = useState(() => editorVersion(editor));
  const versionRef = useRef(initialVersion);
  const [editingLocked, setEditingLocked] = useState(false);
  const lockCountRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveInFlightRef = useRef(false);
  const queuedSaveRef = useRef<{
    snapshot: SessionRecordSnapshot;
    version: number;
  } | null>(null);
  const editVersionRef = useRef(0);
  const controllerEpochRef = useRef(0);
  const mountedRef = useRef(true);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const setSnapshot = useCallback((next: SessionRecordSnapshot) => {
    snapshotRef.current = next;
    setRenderedSnapshot(next);
  }, []);

  const setSaveState = useCallback((next: DraftSaveState) => {
    saveStateRef.current = next;
    setRenderedSaveState(next);
  }, []);

  const setDraftRevision = useCallback((revision: number | null) => {
    expectedDraftRevisionRef.current = revision;
    setExpectedDraftRevision(revision);
  }, []);

  const hasUnsavedInput = useCallback(
    () => saveStateRef.current !== "saved" && saveStateRef.current !== "idle",
    [],
  );

  const runLocked = useCallback(async <T,>(operation: () => Promise<T>): Promise<T> => {
    lockCountRef.current += 1;
    setEditingLocked(true);
    try {
      return await operation();
    } finally {
      lockCountRef.current -= 1;
      setEditingLocked(lockCountRef.current > 0);
    }
  }, []);

  const persistSnapshot = useCallback(async (
    nextSnapshot: SessionRecordSnapshot,
    version: number,
  ) => {
    if (saveInFlightRef.current) {
      queuedSaveRef.current = { snapshot: nextSnapshot, version };
      return;
    }
    saveInFlightRef.current = true;
    const epoch = controllerEpochRef.current;
    setSaveState("saving");
    try {
      let pending = { snapshot: nextSnapshot, version };
      while (mountedRef.current && epoch === controllerEpochRef.current) {
        const draft = await onSave({
          sessionId: editor.sessionId,
          request: {
            expectedDraftRevision: expectedDraftRevisionRef.current,
            snapshot: pending.snapshot,
          },
        });
        if (!mountedRef.current || epoch !== controllerEpochRef.current) {
          return;
        }
        setDraftRevision(draft.draftRevision);
        versionRef.current = recordDraftVersion(draft);
        const queued = queuedSaveRef.current;
        queuedSaveRef.current = null;
        if (queued) {
          pending = queued;
          setSaveState("saving");
          continue;
        }
        setSaveState(pending.version === editVersionRef.current ? "saved" : "dirty");
        break;
      }
    } catch (error) {
      if (epoch === controllerEpochRef.current) {
        queuedSaveRef.current = null;
      }
      if (mountedRef.current && epoch === controllerEpochRef.current) {
        setSaveState(isDraftStaleError(error) ? "stale" : "error");
      }
    } finally {
      saveInFlightRef.current = false;
      const queuedAfterAdoption = queuedSaveRef.current;
      if (
        queuedAfterAdoption &&
        mountedRef.current &&
        epoch !== controllerEpochRef.current
      ) {
        queuedSaveRef.current = null;
        queueMicrotask(() => {
          void persistSnapshot(queuedAfterAdoption.snapshot, queuedAfterAdoption.version);
        });
      }
    }
  }, [editor.sessionId, onSave, setDraftRevision, setSaveState]);

  const scheduleSave = useCallback((nextSnapshot: SessionRecordSnapshot) => {
    const version = editVersionRef.current + 1;
    editVersionRef.current = version;
    setSnapshot(nextSnapshot);
    setSaveState("dirty");
    clearTimer();
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      void persistSnapshot(nextSnapshot, version);
    }, 600);
  }, [clearTimer, persistSnapshot, setSaveState, setSnapshot]);

  const updateSnapshot = useCallback((nextSnapshot: SessionRecordSnapshot) => {
    if (lockCountRef.current > 0) {
      return;
    }
    scheduleSave(nextSnapshot);
  }, [scheduleSave]);

  // Later responses to saves started before this point no longer affect the editor.
  const supersedeSaves = useCallback(() => {
    clearTimer();
    controllerEpochRef.current += 1;
    queuedSaveRef.current = null;
    editVersionRef.current = 0;
  }, [clearTimer]);

  const requireReload = useCallback(() => {
    supersedeSaves();
    setSaveState("stale");
  }, [setSaveState, supersedeSaves]);

  const adoptEditor = useCallback((nextEditor: HostSessionRecordEditor) => {
    supersedeSaves();
    versionRef.current = editorVersion(nextEditor);
    setDraftRevision(nextEditor.draft?.draftRevision ?? null);
    setSnapshot(nextEditor.draft?.snapshot ?? nextEditor.liveSnapshot);
    setSaveState(nextEditor.draft ? "saved" : "idle");
  }, [setDraftRevision, setSaveState, setSnapshot, supersedeSaves]);

  // Resolves to false when the editor still does not show the latest draft.
  const reloadDraft = useCallback((
    { preserveUnsaved = false }: { preserveUnsaved?: boolean } = {},
  ) => runLocked(async () => {
    if (preserveUnsaved && hasUnsavedInput()) {
      return saveStateRef.current !== "stale";
    }
    clearTimer();
    let latest: HostSessionRecordEditor | undefined;
    try {
      latest = await onReload();
    } catch {
      latest = undefined;
    }
    if (latest) {
      adoptEditor(latest);
      return true;
    }
    if (!hasUnsavedInput()) {
      // Pair the last loaded snapshot with its own revision, but do not call it the latest draft.
      adoptEditor(editorRef.current);
      requireReload();
    } else if (saveStateRef.current === "dirty" && mountedRef.current) {
      scheduleSave(snapshotRef.current);
    }
    return false;
  }), [adoptEditor, clearTimer, hasUnsavedInput, onReload, requireReload, runLocked, scheduleSave]);

  // Records a revision whose content is not on screen yet. Load that content right after this.
  const adoptDraftRevision = useCallback((revision: number) => {
    if (hasUnsavedInput()) {
      if ((expectedDraftRevisionRef.current ?? 0) < revision) {
        requireReload();
      }
      return;
    }
    supersedeSaves();
    setDraftRevision(revision);
    setSaveState("saved");
  }, [hasUnsavedInput, requireReload, setDraftRevision, setSaveState, supersedeSaves]);

  const copyInput = useCallback(async () => {
    await navigator.clipboard?.writeText(JSON.stringify(snapshot, null, 2));
  }, [snapshot]);

  // A save can finish after the host left and returned. Follow the newer cached draft,
  // unless this editor holds unsaved input or is already adopting a draft.
  useEffect(() => {
    editorRef.current = editor;
    let cancelled = false;
    queueMicrotask(() => {
      if (
        !cancelled
        && lockCountRef.current === 0
        && !hasUnsavedInput()
        && isNewerRecordVersion(editorVersion(editor), versionRef.current)
      ) {
        adoptEditor(editor);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [adoptEditor, editingLocked, editor, hasUnsavedInput, saveState]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearTimer();
    };
  }, [clearTimer]);

  const shouldBlockNavigation =
    saveState === "dirty" || saveState === "saving" || saveState === "error" || saveState === "stale";
  useEffect(() => {
    if (!shouldBlockNavigation) {
      return;
    }
    const onBeforeUnload = (event: BeforeUnloadEvent | Event) => {
      event.preventDefault();
      if ("returnValue" in event) {
        event.returnValue = true;
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [shouldBlockNavigation]);

  return {
    snapshot,
    saveState,
    editingLocked,
    expectedDraftRevision,
    getExpectedDraftRevision: () => expectedDraftRevisionRef.current,
    shouldBlockNavigation,
    updateSnapshot,
    runLocked,
    requireReload,
    reloadDraft,
    copyInput,
    adoptEditor,
    adoptDraftRevision,
  };
}
