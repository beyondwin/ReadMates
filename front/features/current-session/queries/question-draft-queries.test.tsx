import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { useQuestionDraftHint } from "./question-draft-queries";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function mount(enabled: boolean) {
  const client = new QueryClient();
  return renderHook(
    ({ allowed, user }) => useQuestionDraftHint(user, "club", "reader", "meeting", allowed),
    {
      initialProps: { allowed: enabled, user: "reader" },
      wrapper: ({ children }: { children: ReactNode }) =>
        <QueryClientProvider client={client}>{children}</QueryClientProvider>,
    },
  );
}

it("does not fetch until the participant is authorized and never requests draft text from home", async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({
    draftVersion: 1, submissionVersion: 2, baseSubmissionVersion: 2, updatedAt: "today",
  }));
  vi.stubGlobal("fetch", fetch);
  const { result, rerender } = mount(false);
  expect(fetch).not.toHaveBeenCalled();
  rerender({ allowed: true, user: "reader" });
  await waitFor(() => expect(result.current).toEqual({ kind: "questions", needsAttention: false }));
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledWith("/api/bff/api/sessions/meeting/me/preparation-drafts?clubSlug=club",
    expect.objectContaining({ cache: "no-store" }));
  rerender({ allowed: false, user: "reader" });
  expect(result.current).toBeUndefined();
  rerender({ allowed: true, user: "" });
  expect(result.current).toBeUndefined();
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("distinguishes a failed metadata request from a missing draft", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValueOnce(new TypeError("offline")).mockResolvedValueOnce(
    Response.json({ draftVersion: 2, submissionVersion: 2, updatedAt: null }),
  ));
  const { result, rerender } = mount(true);
  await waitFor(() => expect(result.current?.needsAttention).toBe(true));
  rerender({ allowed: true, user: "other" });
  expect(result.current).toBeUndefined();
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  expect(result.current).toBeUndefined();
});
