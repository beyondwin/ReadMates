import "./workspace-resume-boundary.css";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import type { ResumeScope } from "@/shared/auth/workspace-resume";
import { useAuth } from "@/src/app/auth-state";
import { RESUME_COVER_ATTRIBUTE, startResumeGuard, type ResumeCoverState } from "./workspace-resume-guard";

/** Rechecks a signed-in workspace when the visitor returns to it. Render it only around protected screens. */
export function WorkspaceResumeBoundary({ expected, scope, children }: {
  /** Auth that was confirmed for this scope when the page was entered. */
  expected: AuthMeResponse;
  scope: ResumeScope;
  children: ReactNode;
}) {
  const { pathname } = useLocation();
  const auth = useAuth();
  const [cover, setCover] = useState<ResumeCoverState | null>(null);
  const clubSlug = scope.kind === "club" ? scope.clubSlug : null;
  // Only club layouts show the session recovery notice. Legacy guards send an expired session to login.
  const recovering = clubSlug !== null && auth.status === "session_expired" && Boolean(auth.cause);
  const context = useRef({ expected, scope, recovering });
  const guard = useRef<ReturnType<typeof startResumeGuard> | null>(null);

  useLayoutEffect(() => {
    context.current = { expected, scope, recovering };
  }, [expected, scope, recovering]);

  useEffect(() => {
    const started = startResumeGuard(() => context.current, setCover);
    guard.current = started;
    return () => {
      guard.current = null;
      started.stop();
    };
  }, []);

  useEffect(() => {
    guard.current?.moved();
  }, [clubSlug, pathname]);

  return (
    <>
      {children}
      {cover ? (
        <ResumeCover state={cover} admin={scope.kind === "admin"} onAction={() => guard.current?.retry()} />
      ) : null}
    </>
  );
}

const COVER_COPY: Record<ResumeCoverState, { title: string; detail?: string }> = {
  checking: { title: "계정과 권한을 확인하고 있습니다." },
  failed: {
    title: "계정과 권한을 확인하지 못했습니다.",
    detail: "작성 중인 내용은 그대로 있습니다. 연결을 확인한 뒤 다시 시도해 주세요.",
  },
  // Also shown when history moved before the check finished, so it must not claim a change.
  closed: {
    title: "계정과 권한을 다시 확인하려면 화면을 새로 열어 주세요.",
    detail: "이전 화면은 더 이상 사용할 수 없습니다.",
  },
};

const FOCUS_EVENTS = ["focus", "blur", "focusin", "focusout"];

/** Moves focus without the page noticing, so its menus stay open and blur handlers do not run. */
function moveFocusQuietly(move: () => void) {
  const stop = (event: Event) => event.stopImmediatePropagation();
  for (const type of FOCUS_EVENTS) window.addEventListener(type, stop, true);
  try {
    move();
  } finally {
    for (const type of FOCUS_EVENTS) window.removeEventListener(type, stop, true);
  }
}

function openCover(dialog: HTMLDialogElement, action: HTMLButtonElement | null) {
  moveFocusQuietly(() => {
    if (dialog.showModal) dialog.showModal();
    else dialog.open = true;
    action?.focus({ preventScroll: true });
  });
}

/** A modal dialog sits above the page's own dialogs and portals and makes them inert. */
function ResumeCover({ state, admin, onAction }: { state: ResumeCoverState; admin: boolean; onAction: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const actionRef = useRef<HTMLButtonElement>(null);
  const id = useId();
  const { title, detail } = COVER_COPY[state];

  useLayoutEffect(() => {
    const dialog = dialogRef.current!;
    const previous = document.activeElement;
    // The guard blocks every key outside the cover, so focus that leaves it could not come back.
    // Listening on the window also runs before the page's own focus traps and Escape handlers.
    const keepFocus = (event: KeyboardEvent) => {
      if (!(event.target instanceof Node) || !dialog.contains(event.target)) return;
      const tab = event.key === "Tab" && !event.metaKey && !event.ctrlKey && !event.altKey;
      if (!tab && event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      actionRef.current?.focus({ preventScroll: true });
    };
    openCover(dialog, actionRef.current);
    window.addEventListener("keydown", keepFocus, true);
    return () => {
      window.removeEventListener("keydown", keepFocus, true);
      moveFocusQuietly(() => {
        dialog.close?.();
        if (previous instanceof HTMLElement && previous.isConnected && document.activeElement !== previous) {
          previous.focus({ preventScroll: true });
        }
      });
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className={`nr-reader${admin ? " nr-admin" : ""} workspace-resume-cover`}
      aria-modal="true"
      aria-labelledby={id}
      {...{ [RESUME_COVER_ATTRIBUTE]: "" }}
      onCancel={(event) => event.preventDefault()}
      onClose={() => {
        // Some browsers close a dialog on a repeated Escape even when cancel is prevented.
        const dialog = dialogRef.current;
        if (dialog && !dialog.open) openCover(dialog, actionRef.current);
      }}
      // Pressing text, or a button in Safari, would move focus to the body. Clicks still work.
      onMouseDown={(event) => event.preventDefault()}
    >
      <div className="workspace-resume-cover__content">
        <div role="status">
          <h1 id={id}>{title}</h1>
          {detail ? <p>{detail}</p> : null}
        </div>
        <button
          ref={actionRef}
          type="button"
          className="btn btn-primary"
          aria-disabled={state === "checking"}
          onClick={onAction}
        >
          {state === "closed" ? "화면 새로 열기" : "다시 확인"}
        </button>
      </div>
    </dialog>
  );
}
