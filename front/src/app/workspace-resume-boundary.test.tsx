import { StrictMode, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useNavigate } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import {
  checkWorkspaceAccess, holdWorkspaceWrites, rejectHeldWorkspaceWrites, type ResumeScope,
} from "@/shared/auth/workspace-resume";
import { AuthContext, type AuthState } from "@/src/app/auth-state";
import { WorkspaceResumeBoundary } from "./workspace-resume-boundary";

vi.mock("@/shared/auth/workspace-resume", () => ({
  checkWorkspaceAccess: vi.fn(),
  holdWorkspaceWrites: vi.fn(),
  rejectHeldWorkspaceWrites: vi.fn(),
}));

type Access = Awaited<ReturnType<typeof checkWorkspaceAccess>>;

const member: AuthMeResponse = {
  authenticated: true,
  userId: "user-1",
  membershipId: "membership-1",
  clubId: "club-1",
  email: "member@example.test",
  displayName: "멤버",
  accountName: "멤버",
  role: "MEMBER",
  membershipStatus: "ACTIVE",
  approvalState: "ACTIVE",
};
const alpha: ResumeScope = { kind: "club", clubSlug: "alpha" };
const beta: ResumeScope = { kind: "club", clubSlug: "beta" };
const ready: AuthState = { status: "ready", auth: member };
const expired: AuthState = { status: "session_expired", cause: "write", episode: 1, lastAuth: member };

const releaseWrites = vi.fn();
const reload = vi.fn();
const save = vi.fn();
const mounted = vi.fn();
const fieldBlur = vi.fn();
let checks: { signal: AbortSignal; resolve: (access: Access) => void; reject: (error: Error) => void }[] = [];

function Editor() {
  const [draft, setDraft] = useState("");
  const navigate = useNavigate();
  useEffect(() => { mounted(); }, []);
  useEffect(() => {
    const go = (event: Event) => void navigate((event as CustomEvent<string>).detail);
    window.addEventListener("test:navigate", go);
    return () => window.removeEventListener("test:navigate", go);
  }, [navigate]);
  return (
    <>
      <textarea
        aria-label="초안"
        value={draft}
        onBlur={fieldBlur}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => { if (event.key === "Enter") save("key"); }}
      />
      <button type="button" onClick={() => save("page")}>저장</button>
      {createPortal(<button type="button" onClick={() => save("dialog")}>대화상자 저장</button>, document.body)}
    </>
  );
}

function tree({ scope = alpha, state = ready, expected = member }: {
  scope?: ResumeScope; state?: AuthState; expected?: AuthMeResponse;
} = {}): ReactNode {
  return (
    <AuthContext.Provider value={state}>
      <MemoryRouter initialEntries={["/clubs/alpha/app/notes"]}>
        <WorkspaceResumeBoundary expected={expected} scope={scope}><Editor /></WorkspaceResumeBoundary>
      </MemoryRouter>
    </AuthContext.Provider>
  );
}

function setVisibility(value: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", { configurable: true, value });
  fireEvent(document, new Event("visibilitychange"));
}

function pageShow(persisted: boolean) {
  fireEvent(window, Object.assign(new Event("pageshow"), { persisted }));
}

function returnByFocus() {
  fireEvent(window, new Event("blur"));
  fireEvent(window, new Event("focus"));
}

function goBack() {
  fireEvent(window, new PopStateEvent("popstate"));
}

function openPath(path: string) {
  act(() => { window.dispatchEvent(new CustomEvent("test:navigate", { detail: path })); });
}

async function answer(index: number, access: Access | Error) {
  await act(async () => {
    if (access instanceof Error) checks[index].reject(access);
    else checks[index].resolve(access);
    await vi.advanceTimersByTimeAsync(0);
  });
}

async function wait(ms: number) {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
}

const cover = () => screen.queryByRole("dialog");

beforeEach(() => {
  vi.useFakeTimers();
  checks = [];
  vi.mocked(holdWorkspaceWrites).mockReturnValue(releaseWrites);
  vi.mocked(checkWorkspaceAccess).mockImplementation((_expected, _scope, signal) =>
    new Promise<Access>((resolve, reject) => { checks.push({ signal, resolve, reject }); }));
  const { origin, href, pathname, search, hash } = window.location;
  vi.stubGlobal("location", { origin, href, pathname, search, hash, reload });
});

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(document, "visibilityState");
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("WorkspaceResumeBoundary return signals", () => {
  it("does not check on entry, on a plain page show, or while the window only loses focus", async () => {
    render(tree());
    pageShow(false);
    fireEvent(window, new Event("blur"));
    await wait(60_000);

    expect(checkWorkspaceAccess).not.toHaveBeenCalled();
    expect(holdWorkspaceWrites).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(save).toHaveBeenCalledOnce();
  });

  it.each([
    ["window focus", returnByFocus],
    ["a hidden tab shown again", () => { setVisibility("hidden"); setVisibility("visible"); }],
    ["a page restored from the back-forward cache", () => pageShow(true)],
  ])("checks the entry auth and club once after %s", (_name, comeBack) => {
    render(tree());
    comeBack();

    expect(checkWorkspaceAccess).toHaveBeenCalledExactlyOnceWith(member, alpha, expect.any(AbortSignal));
    expect(holdWorkspaceWrites).toHaveBeenCalledOnce();
  });

  it("joins the signals of one return, even when the first check has already finished", async () => {
    render(tree());
    fireEvent(window, new Event("blur"));
    setVisibility("hidden");
    setVisibility("visible");
    pageShow(true);
    await answer(0, "same");
    fireEvent(window, new Event("focus"));

    expect(checkWorkspaceAccess).toHaveBeenCalledOnce();
    returnByFocus();
    expect(checkWorkspaceAccess).toHaveBeenCalledTimes(2);
  });

  it("replaces a running check after the window was left again", async () => {
    render(tree());
    returnByFocus();
    returnByFocus();
    expect(checks[0].signal.aborted).toBe(true);

    await answer(0, "changed");
    expect(reload).not.toHaveBeenCalled();
    await answer(1, "same");
    // The window stayed visible, so a write that began on the first return may still go out once.
    expect(rejectHeldWorkspaceWrites).not.toHaveBeenCalled();
    expect(releaseWrites).toHaveBeenCalledExactlyOnceWith(true);
  });
});

describe("WorkspaceResumeBoundary while checking", () => {
  it("blocks page and portal actions, then keeps the draft and focus when access is the same", async () => {
    render(tree());
    const draft = screen.getByRole("textbox", { name: "초안" });
    fireEvent.change(draft, { target: { value: "아직 저장하지 않은 글" } });
    draft.focus();
    returnByFocus();

    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    fireEvent.click(screen.getByRole("button", { name: "대화상자 저장" }));
    expect(fireEvent.keyDown(draft, { key: "Enter" })).toBe(false);
    expect(save).not.toHaveBeenCalled();
    expect(releaseWrites).not.toHaveBeenCalled();
    expect(cover()).toBeNull();

    await answer(0, "same");
    expect(releaseWrites).toHaveBeenCalledExactlyOnceWith(true);
    expect(rejectHeldWorkspaceWrites).not.toHaveBeenCalled();
    expect(draft).toHaveValue("아직 저장하지 않은 글");
    expect(draft).toHaveFocus();
    expect(fieldBlur).not.toHaveBeenCalled();
    expect(mounted).toHaveBeenCalledOnce();
    expect(reload).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "대화상자 저장" }));
    expect(save).toHaveBeenCalledExactlyOnceWith("dialog");
  });

  it("covers a slow check and returns focus without a blur reaching the form", async () => {
    render(tree());
    const draft = screen.getByRole("textbox", { name: "초안" });
    draft.focus();
    returnByFocus();
    await wait(1_000);

    expect(cover()).toHaveAccessibleName("계정과 권한을 확인하고 있습니다.");
    expect(draft).not.toHaveFocus();
    await answer(0, "same");
    expect(cover()).toBeNull();
    expect(draft).toHaveFocus();
    expect(fieldBlur).not.toHaveBeenCalled();
  });

  it("drops the check when hidden and stays blocked until the next return is confirmed", async () => {
    render(tree());
    returnByFocus();
    setVisibility("hidden");
    expect(checks[0].signal.aborted).toBe(true);
    expect(rejectHeldWorkspaceWrites).toHaveBeenCalledOnce();
    await answer(0, "changed");
    await wait(60_000);
    expect(reload).not.toHaveBeenCalled();
    expect(releaseWrites).not.toHaveBeenCalled();
    expect(cover()).toBeNull();

    setVisibility("visible");
    // The new hold starts before the rejected one ends, so no write slips out in between.
    expect(holdWorkspaceWrites).toHaveBeenCalledTimes(2);
    expect(releaseWrites).toHaveBeenCalledExactlyOnceWith(false);
    expect(vi.mocked(holdWorkspaceWrites).mock.invocationCallOrder[1])
      .toBeLessThan(releaseWrites.mock.invocationCallOrder[0]);
    await answer(1, "same");
    expect(releaseWrites.mock.calls).toEqual([[false], [true]]);
    expect(rejectHeldWorkspaceWrites).toHaveBeenCalledOnce();
  });

  it("does not reject writes when the tab is hidden without a check", () => {
    render(tree());
    setVisibility("hidden");
    expect(rejectHeldWorkspaceWrites).not.toHaveBeenCalled();
  });

  it("discards an answer for the previous address and checks again", async () => {
    render(tree());
    returnByFocus();
    openPath("/clubs/alpha/app/archive");

    expect(checks).toHaveLength(2);
    expect(checks[0].signal.aborted).toBe(true);
    await answer(0, "changed");
    expect(reload).not.toHaveBeenCalled();
    await answer(1, "same");
    expect(releaseWrites).toHaveBeenCalledExactlyOnceWith(true);
  });

  it("keeps the entry auth within one club, even when a navigation brings another account", () => {
    const view = render(tree());
    returnByFocus();
    view.rerender(tree({ expected: { ...member, userId: "user-2" } }));
    openPath("/clubs/alpha/app/archive");
    expect(checkWorkspaceAccess).toHaveBeenCalledTimes(2);
    expect(checkWorkspaceAccess).toHaveBeenLastCalledWith(member, alpha, expect.any(AbortSignal));
  });

  it("checks again with the entry auth when a legacy page moves without a club", async () => {
    const legacy: ResumeScope = { kind: "legacy" };
    const view = render(tree({ scope: legacy }));
    returnByFocus();
    view.rerender(tree({ expected: { ...member, userId: "user-2" }, scope: { ...legacy } }));
    openPath("/app/archive");
    await wait(0);

    expect(reload).not.toHaveBeenCalled();
    expect(checkWorkspaceAccess).toHaveBeenCalledTimes(2);
    expect(checkWorkspaceAccess).toHaveBeenLastCalledWith(member, legacy, expect.any(AbortSignal));
    await answer(1, "same");
    expect(releaseWrites).toHaveBeenCalledExactlyOnceWith(true);
  });

  it("compares with the new club after the same account changes clubs, without the old club's writes", async () => {
    const inBeta = { ...member, clubId: "club-2", membershipId: "membership-2" };
    const view = render(tree());
    returnByFocus();
    view.rerender(tree({ expected: inBeta, scope: beta }));

    expect(checkWorkspaceAccess).toHaveBeenLastCalledWith(inBeta, beta, expect.any(AbortSignal));
    expect(rejectHeldWorkspaceWrites).toHaveBeenCalledOnce();
    expect(releaseWrites).toHaveBeenCalledExactlyOnceWith(false);
    await answer(0, "changed");
    expect(reload).not.toHaveBeenCalled();
    await answer(1, "same");
    expect(releaseWrites.mock.calls).toEqual([[false], [true]]);
  });

  it.each([
    ["during the check", () => {}],
    ["while the tab is hidden", () => setVisibility("hidden")],
  ])("closes the page when a club change %s brings another account", async (_name, leave) => {
    let coveredAtReload = false;
    reload.mockImplementationOnce(() => { coveredAtReload = cover() !== null; });
    const view = render(tree());
    returnByFocus();
    leave();
    view.rerender(tree({ expected: { ...member, userId: "user-2" }, scope: beta }));
    setVisibility("visible");
    await wait(0);

    expect(reload).toHaveBeenCalledOnce();
    expect(coveredAtReload).toBe(true);
    expect(checks).toHaveLength(1);
    expect(checks[0].signal.aborted).toBe(true);
    expect(rejectHeldWorkspaceWrites).toHaveBeenCalled();
    expect(releaseWrites).not.toHaveBeenCalledWith(true);
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(save).not.toHaveBeenCalled();
  });
});

describe("WorkspaceResumeBoundary browser history", () => {
  const routerPop = vi.fn();
  // The router listens before the boundary mounts.
  beforeEach(() => window.addEventListener("popstate", routerPop));
  afterEach(() => window.removeEventListener("popstate", routerPop));

  it("leaves history to the router before a return and after it is confirmed", async () => {
    render(tree());
    goBack();
    returnByFocus();
    await answer(0, "same");
    goBack();

    expect(routerPop).toHaveBeenCalledTimes(2);
    expect(reload).not.toHaveBeenCalled();
    expect(cover()).toBeNull();
  });

  it.each([
    ["checking", async () => {}],
    ["failed", () => answer(0, new Error("offline"))],
  ])("covers the old page and opens the address in a new document while %s", async (_name, reach) => {
    let coveredAtReload: string | null | undefined;
    reload.mockImplementationOnce(() => { coveredAtReload = cover()?.textContent; });
    render(tree());
    returnByFocus();
    await reach();
    goBack();

    expect(routerPop).not.toHaveBeenCalled();
    expect(reload).toHaveBeenCalledOnce();
    // Nothing was confirmed yet, so the cover must not claim that the account or access changed.
    expect(coveredAtReload).toContain("계정과 권한을 다시 확인하려면 화면을 새로 열어 주세요.");
    expect(coveredAtReload).not.toContain("바뀌었습니다");
    expect(checks[0].signal.aborted).toBe(true);
    expect(rejectHeldWorkspaceWrites).toHaveBeenCalledOnce();

    // The visitor cancelled the leave prompt: a late answer, a return or more history must not reopen this page.
    await answer(0, "same");
    returnByFocus();
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(checks).toHaveLength(1);
    expect(save).not.toHaveBeenCalled();
    expect(releaseWrites).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "화면 새로 열기" })).toHaveFocus();
    goBack();
    expect(routerPop).not.toHaveBeenCalled();
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("stops listening after unmount", () => {
    const view = render(<StrictMode>{tree()}</StrictMode>);
    returnByFocus();
    view.unmount();
    goBack();
    expect(routerPop).toHaveBeenCalledOnce();
    expect(reload).not.toHaveBeenCalled();
  });
});

describe("WorkspaceResumeBoundary results", () => {
  it.each(["changed", "signed-out"] as const)("closes the old page before reopening it when access is %s", async (access) => {
    let coveredAtReload = false;
    reload.mockImplementationOnce(() => { coveredAtReload = cover() !== null; });
    render(tree());
    returnByFocus();
    await answer(0, access);

    expect(reload).toHaveBeenCalledOnce();
    expect(coveredAtReload).toBe(true);
    expect(rejectHeldWorkspaceWrites).toHaveBeenCalledOnce();

    // The visitor cancelled the leave prompt, so this document is still open.
    expect(cover()).toHaveAccessibleName("계정과 권한을 다시 확인하려면 화면을 새로 열어 주세요.");
    returnByFocus();
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    fireEvent.click(screen.getByRole("button", { name: "대화상자 저장" }));
    expect(checkWorkspaceAccess).toHaveBeenCalledOnce();
    expect(save).not.toHaveBeenCalled();
    expect(releaseWrites).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "화면 새로 열기" }));
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("covers the page after a failure and lets the visitor check again from the keyboard", async () => {
    render(tree());
    const draft = screen.getByRole("textbox", { name: "초안" });
    fireEvent.change(draft, { target: { value: "남아야 하는 글" } });
    draft.focus();
    returnByFocus();
    await answer(0, new Error("offline"));

    const retry = screen.getByRole("button", { name: "다시 확인" });
    expect(cover()).toHaveAccessibleName("계정과 권한을 확인하지 못했습니다.");
    expect(retry).toHaveFocus();
    expect(fireEvent.keyDown(retry, { key: "Enter" })).toBe(true);
    expect(reload).not.toHaveBeenCalled();
    expect(releaseWrites).not.toHaveBeenCalled();
    expect(rejectHeldWorkspaceWrites).toHaveBeenCalledOnce();

    fireEvent.click(retry);
    fireEvent.click(retry);
    expect(checks).toHaveLength(2);
    expect(holdWorkspaceWrites).toHaveBeenCalledTimes(2);
    expect(releaseWrites).toHaveBeenCalledExactlyOnceWith(false);
    expect(retry).toHaveFocus();
    await answer(1, "same");
    expect(cover()).toBeNull();
    expect(draft).toHaveValue("남아야 하는 글");
    expect(draft).toHaveFocus();
    expect(mounted).toHaveBeenCalledOnce();
    expect(releaseWrites.mock.calls).toEqual([[false], [true]]);
  });

  it("keeps keyboard and pointer focus on the only action until the retry succeeds", async () => {
    const pageKeys = vi.fn();
    document.addEventListener("keydown", pageKeys, true);
    // jsdom does not move focus on Tab, so leave the dialog as a browser does at its last stop.
    const pressTab = (shiftKey: boolean) => {
      const from = document.activeElement as HTMLElement;
      if (fireEvent.keyDown(from, { key: "Tab", shiftKey })) from.blur();
    };
    try {
      render(tree());
      const draft = screen.getByRole("textbox", { name: "초안" });
      draft.focus();
      returnByFocus();
      await answer(0, new Error("offline"));
      const retry = screen.getByRole("button", { name: "다시 확인" });

      // A prevented Escape keeps the browser from asking the dialog to close.
      expect(fireEvent.keyDown(retry, { key: "Escape" })).toBe(false);
      expect(cover()).toBeVisible();
      for (const shiftKey of [false, false, true, true, false]) {
        pressTab(shiftKey);
        expect(retry).toHaveFocus();
      }
      // Pressing plain text would otherwise move focus to the body, where the guard blocks every key.
      expect(fireEvent.mouseDown(screen.getByRole("heading", { name: "계정과 권한을 확인하지 못했습니다." }))).toBe(false);
      expect(pageKeys).not.toHaveBeenCalled();

      expect(fireEvent.keyDown(retry, { key: "Enter" })).toBe(true);
      fireEvent.click(retry);
      expect(checks).toHaveLength(2);
      pressTab(false);
      expect(retry).toHaveFocus();

      await answer(1, "same");
      expect(cover()).toBeNull();
      expect(draft).toHaveFocus();
      expect(fieldBlur).not.toHaveBeenCalled();
      expect(fireEvent.keyDown(draft, { key: "Tab" })).toBe(true);
    } finally {
      document.removeEventListener("keydown", pageKeys, true);
    }
  });

  it("reopens with focus on the action when the browser closes the dialog anyway", async () => {
    render(tree());
    const draft = screen.getByRole("textbox", { name: "초안" });
    draft.focus();
    returnByFocus();
    await answer(0, new Error("offline"));
    const dialog = screen.getByRole<HTMLDialogElement>("dialog");
    dialog.showModal = vi.fn(() => { dialog.open = true; });

    // A closing dialog hands focus back to the page.
    dialog.open = false;
    draft.focus();
    fireEvent(dialog, new Event("close"));

    expect(dialog.showModal).toHaveBeenCalledOnce();
    expect(cover()).toBe(dialog);
    expect(screen.getByRole("button", { name: "다시 확인" })).toHaveFocus();
    expect(fieldBlur).not.toHaveBeenCalled();
    expect(releaseWrites).not.toHaveBeenCalled();
  });

  it("treats a timeout as a failure and ignores the late answer", async () => {
    render(tree());
    returnByFocus();
    await wait(10_000);
    expect(checks[0].signal.aborted).toBe(true);
    await answer(0, "signed-out");

    expect(cover()).toHaveAccessibleName("계정과 권한을 확인하지 못했습니다.");
    expect(reload).not.toHaveBeenCalled();
    returnByFocus();
    await answer(1, "changed");
    expect(reload).toHaveBeenCalledOnce();
  });

  it("leaves a club page to its session recovery when the expiry arrives during the check", async () => {
    const view = render(tree());
    returnByFocus();
    view.rerender(tree({ state: expired }));
    await answer(0, "signed-out");

    expect(reload).not.toHaveBeenCalled();
    expect(rejectHeldWorkspaceWrites).toHaveBeenCalledOnce();
    expect(releaseWrites).toHaveBeenCalledExactlyOnceWith(false);
    returnByFocus();
    await answer(1, "changed");
    expect(reload).toHaveBeenCalledOnce();
  });

  it.each(["admin", "legacy"] as const)("reopens the %s page when signed out, because it has no session recovery", async (kind) => {
    render(tree({ scope: { kind }, state: expired }));
    returnByFocus();
    await answer(0, "signed-out");
    expect(reload).toHaveBeenCalledOnce();
  });
});

describe("WorkspaceResumeBoundary cleanup", () => {
  it("releases writes, listeners and the request on unmount in StrictMode", async () => {
    const view = render(<StrictMode>{tree()}</StrictMode>);
    returnByFocus();
    expect(checks).toHaveLength(1);
    view.unmount();

    expect(checks[0].signal.aborted).toBe(true);
    expect(rejectHeldWorkspaceWrites).toHaveBeenCalledOnce();
    expect(releaseWrites).toHaveBeenCalledExactlyOnceWith(false);
    await answer(0, "changed");
    returnByFocus();
    expect(checks).toHaveLength(1);
    expect(reload).not.toHaveBeenCalled();
  });

  it("does not hand a closed document over to another screen", async () => {
    const view = render(tree());
    returnByFocus();
    await answer(0, "changed");
    view.unmount();

    expect(reload).toHaveBeenCalledTimes(2);
    expect(releaseWrites).not.toHaveBeenCalled();
  });
});
