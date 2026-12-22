import { flushSync } from "react-dom";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import {
  checkWorkspaceAccess, holdWorkspaceWrites, rejectHeldWorkspaceWrites, type ResumeScope,
} from "@/shared/auth/workspace-resume";

export type ResumeCoverState = "checking" | "failed" | "closed";

type ResumeContext = {
  expected: AuthMeResponse;
  scope: ResumeScope;
  /** The page already shows its own session recovery, which owns the signed-out case. */
  recovering: boolean;
};

type ResumeGuard = {
  moved: () => void;
  retry: () => void;
  stop: () => void;
};

/** One return can raise visibilitychange, pageshow and focus a moment apart. */
const SAME_RETURN_MS = 500;
const COVER_DELAY_MS = 600;
const CHECK_TIMEOUT_MS = 10_000;

// `input` and `change` still pass: an IME or a file picker may finish its edit right after the window returns.
const USER_ACTIONS = [
  "pointerdown", "mousedown", "click", "auxclick", "dblclick", "keydown",
  "beforeinput", "cut", "paste", "dragstart", "drop", "submit",
];

export const RESUME_COVER_ATTRIBUTE = "data-workspace-resume";

function blockUserAction(event: Event) {
  if (event.target instanceof Element && event.target.closest(`[${RESUME_COVER_ATTRIBUTE}]`)) return;
  event.stopImmediatePropagation();
  // Browser shortcuts such as reload stay available.
  if (event instanceof KeyboardEvent && (event.metaKey || event.ctrlKey || event.altKey || /^F\d+$/.test(event.key))) return;
  event.preventDefault();
}

function sameScope(a: ResumeScope, b: ResumeScope) {
  return a.kind === "club" ? b.kind === "club" && a.clubSlug === b.clubSlug : a.kind === b.kind;
}

/** Blocks a workspace from the moment the visitor returns until its account and access are confirmed. */
export function startResumeGuard(
  readContext: () => ResumeContext,
  showCover: (state: ResumeCoverState | null) => void,
): ResumeGuard {
  let releaseWrites: ((confirmed?: boolean) => void) | null = null;
  let writesRejected = false;
  let baseline: Pick<ResumeContext, "expected" | "scope"> | null = null;
  let check: AbortController | null = null;
  let coverTimer: ReturnType<typeof setTimeout> | undefined;
  let timeoutTimer: ReturnType<typeof setTimeout> | undefined;
  let startedAt = Number.NEGATIVE_INFINITY;
  let left = false;
  let covered = false;
  let closed = false;

  const setCover = (state: ResumeCoverState | null) => {
    covered = state !== null;
    showCover(state);
  };

  const cancelCheck = () => {
    clearTimeout(coverTimer);
    clearTimeout(timeoutTimer);
    check?.abort();
    check = null;
  };

  /** Drops the waiting writes and refuses new ones until the next check takes a fresh hold. */
  const rejectWrites = () => {
    if (!releaseWrites || writesRejected) return;
    writesRejected = true;
    rejectHeldWorkspaceWrites();
  };

  const block = () => {
    if (releaseWrites && !writesRejected) return;
    const releaseRejected = releaseWrites;
    // Hold again before the rejected hold ends, so no write goes out in between.
    releaseWrites = holdWorkspaceWrites();
    writesRejected = false;
    if (releaseRejected) releaseRejected(false);
    else for (const type of USER_ACTIONS) window.addEventListener(type, blockUserAction, true);
  };

  const unblock = (confirmed: boolean) => {
    if (!confirmed) rejectWrites();
    for (const type of USER_ACTIONS) window.removeEventListener(type, blockUserAction, true);
    const release = releaseWrites;
    releaseWrites = null;
    writesRejected = false;
    baseline = null;
    release?.(confirmed);
  };

  /** Ends this document for good. Writes and actions stay blocked even if the visitor cancels the reload. */
  const close = () => {
    cancelCheck();
    closed = true;
    rejectWrites();
  };

  const reopen = () => {
    // The leave prompt can keep this document open, so cover it before asking for a new one.
    flushSync(() => setCover("closed"));
    window.location.reload();
  };

  const settle = (current: AbortController, result: "same" | "changed" | "signed-out" | "failed") => {
    if (check !== current) return;
    cancelCheck();

    if (result === "failed") {
      rejectWrites();
      setCover("failed");
      return;
    }
    if (result === "same" || (result === "signed-out" && readContext().recovering)) {
      if (covered) setCover(null);
      unblock(result === "same");
      return;
    }

    close();
    reopen();
  };

  const start = () => {
    cancelCheck();
    left = false;
    startedAt = Date.now();

    // A navigation during the check may bring another account; the page still belongs to the first one.
    const { expected, scope } = readContext();
    if (baseline && !sameScope(baseline.scope, scope)) {
      if (baseline.expected.userId !== expected.userId) {
        close();
        // A club change arrives from a React effect, where flushSync cannot render the cover yet.
        queueMicrotask(reopen);
        return;
      }
      // The next answer covers only the new club, so it cannot confirm a write from the old one.
      rejectWrites();
      baseline = null;
    }
    baseline ??= { expected, scope };
    block();

    const current = new AbortController();
    check = current;
    if (covered) setCover("checking");
    else coverTimer = setTimeout(() => setCover("checking"), COVER_DELAY_MS);
    timeoutTimer = setTimeout(() => settle(current, "failed"), CHECK_TIMEOUT_MS);
    checkWorkspaceAccess(baseline.expected, baseline.scope, current.signal).then(
      (result) => settle(current, result),
      () => settle(current, "failed"),
    );
  };

  const returned = () => {
    if (closed) return;
    if (!left && (check || Date.now() - startedAt < SAME_RETURN_MS)) return;
    start();
  };

  const onBlur = () => { left = true; };
  const onFocus = () => {
    // The visibility change that follows starts the check.
    if (document.visibilityState !== "hidden") returned();
  };
  const onHide = () => {
    left = true;
    cancelCheck();
    rejectWrites();
  };
  const onVisibilityChange = () => {
    if (document.visibilityState === "hidden") onHide();
    else returned();
  };
  const onPageShow = (event: PageTransitionEvent) => {
    if (event.persisted) returned();
  };
  const onPopState = (event: PopStateEvent) => {
    if (!releaseWrites) return;
    // The router could unmount this boundary and lose the account it still has to compare.
    // The address has already changed, so a new document checks access for it.
    event.stopImmediatePropagation();
    close();
    reopen();
  };

  window.addEventListener("blur", onBlur);
  window.addEventListener("focus", onFocus);
  window.addEventListener("pagehide", onHide);
  window.addEventListener("pageshow", onPageShow);
  window.addEventListener("popstate", onPopState, true);
  document.addEventListener("visibilitychange", onVisibilityChange);

  return {
    moved: () => {
      if (releaseWrites && !closed && document.visibilityState !== "hidden") start();
    },
    retry: () => {
      if (closed) window.location.reload();
      else if (!check) start();
    },
    stop: () => {
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("popstate", onPopState, true);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      cancelCheck();
      if (closed) {
        // Leaving by in-app history would keep the old account's memory alive; writes stay held as well.
        for (const type of USER_ACTIONS) window.removeEventListener(type, blockUserAction, true);
        window.location.reload();
        return;
      }
      unblock(false);
    },
  };
}
