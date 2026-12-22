import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ManualNotificationPreviewResponse } from "@/features/host/model/host-view-types";
import { ManualNotificationPreviewConfirmation } from "./manual-notification-preview";

const previewFixture: ManualNotificationPreviewResponse = {
  previewId: "preview-counts",
  expiresAt: "2030-01-01T00:00:00+09:00",
  template: {
    eventType: "SESSION_REMINDER_DUE",
    label: "모임 전날 리마인더",
    subject: "내일 모임을 확인해 주세요",
    bodyPreview: "모임 시작 시간과 장소를 다시 확인해 주세요.",
  },
  audience: {
    baseGroup: "ALL_ACTIVE_MEMBERS",
    baseCount: 8,
    excludedCount: 1,
    includedCount: 0,
    finalTargetCount: 7,
  },
  channels: {
    requested: "BOTH",
    inAppEligibleCount: 6,
    emailEligibleCount: 5,
    emailSkippedByPreferenceCount: 2,
    emailMissingCount: 0,
  },
  duplicates: {
    requiresResendConfirmation: false,
    recentDispatches: [],
  },
  warnings: [],
};

const duplicatePreview: ManualNotificationPreviewResponse = {
  ...previewFixture,
  previewId: "preview-duplicate",
  duplicates: {
    requiresResendConfirmation: true,
    recentDispatches: [],
  },
};

function renderPreview({
  preview = previewFixture,
  onConfirm = vi.fn(),
}: {
  preview?: ManualNotificationPreviewResponse;
  onConfirm?: (resendConfirmed: boolean) => void;
} = {}) {
  render(
    <ManualNotificationPreviewConfirmation
      preview={preview}
      busy={false}
      presentation="side-sheet"
      onConfirm={onConfirm}
    />,
  );
}

describe("ManualNotificationPreviewConfirmation", () => {
  it("renders server-calculated counts and message content in side-sheet mode", () => {
    renderPreview();

    expect(screen.getByText("최종 대상").nextElementSibling)
      .toHaveTextContent("7명");
    expect(screen.getByText("앱 알림 가능").nextElementSibling)
      .toHaveTextContent("6명");
    expect(screen.getByText("이메일 가능").nextElementSibling)
      .toHaveTextContent("5명");
    expect(screen.getByText(previewFixture.template.subject)).toBeInTheDocument();
    expect(screen.getByText(previewFixture.template.bodyPreview)).toBeInTheDocument();
  });

  it("keeps a failed confirmation visible and requires a new preview", async () => {
    const user = userEvent.setup();
    const onRefreshPreview = vi.fn().mockResolvedValue(undefined);
    render(
      <ManualNotificationPreviewConfirmation
        preview={previewFixture}
        busy={false}
        presentation="side-sheet"
        error="발송을 요청하지 못했습니다. 미리보기를 다시 확인해 주세요."
        onRefreshPreview={onRefreshPreview}
        onConfirm={vi.fn()}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("발송을 요청하지 못했습니다");
    expect(screen.queryByText("이메일 가능")).toBeNull();
    expect(screen.getByRole("button", { name: "미리보기 다시 만들기" })).toBeEnabled();
    expect(screen.getByRole("button", { name: /명에게 알림 발송/ })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "미리보기 다시 만들기" }));
    expect(onRefreshPreview).toHaveBeenCalledTimes(1);
  });

  it("offers a fresh check instead of a second submission before delivery begins", async () => {
    const refresh = vi.fn();
    const onConfirm = vi.fn();
    const preview = {
      ...duplicatePreview,
      duplicates: {
        ...duplicatePreview.duplicates,
        recentDispatches: [{
          manualDispatchId: "first", eventType: duplicatePreview.template.eventType,
          requestedChannels: "BOTH" as const, createdAt: "2026-05-01T00:00:00Z", requestedBy: "호스트",
          targetCount: 1, resendAfter: "2026-05-01T00:05:00Z",
        }],
      },
    };
    render(<ManualNotificationPreviewConfirmation preview={preview} busy={false} onConfirm={onConfirm} onRefreshPreview={refresh} />);
    expect(screen.getByRole("status")).toHaveTextContent("직전 요청의 전달을 기다리고 있어요");
    expect(screen.queryByRole("checkbox")).toBeNull();
    await userEvent.setup().click(screen.getByRole("button", { name: "전달 상태 다시 확인" }));
    expect(refresh).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("still requires explicit duplicate resend confirmation", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    renderPreview({ preview: duplicatePreview, onConfirm });

    const send = screen.getByRole("button", { name: /명에게 알림 발송/ });
    expect(send).toBeDisabled();
    await user.click(screen.getByRole("checkbox", { name: "재발송을 확인했습니다" }));
    await user.click(send);
    expect(onConfirm).toHaveBeenCalledWith(true);
  });

  it("requires duplicate resend confirmation again when previewId changes", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const { rerender } = render(
      <ManualNotificationPreviewConfirmation
        preview={duplicatePreview}
        busy={false}
        presentation="side-sheet"
        onConfirm={onConfirm}
      />,
    );

    await user.click(
      screen.getByRole("checkbox", { name: "재발송을 확인했습니다" }),
    );
    expect(screen.getByRole("button", { name: /명에게 알림 발송/ }))
      .toBeEnabled();

    rerender(
      <ManualNotificationPreviewConfirmation
        preview={{ ...duplicatePreview, previewId: "preview-duplicate-new" }}
        busy={false}
        presentation="side-sheet"
        onConfirm={onConfirm}
      />,
    );

    expect(screen.getByRole("checkbox", { name: "재발송을 확인했습니다" }))
      .not.toBeChecked();
    expect(screen.getByRole("button", { name: /명에게 알림 발송/ }))
      .toBeDisabled();
  });
});

it.each(["centered", "side-sheet"] as const)("shows channel changes for the previous request in %s", presentation => {
  const comparison = {
    eventType: "FEEDBACK_DOCUMENT_PUBLISHED" as const, requestedAt: "2026-12-01T09:00:00Z",
    inApp: { kept: 5, added: 1, removed: 2 }, email: { kept: 3, added: 2, removed: 1 },
  };
  render(<ManualNotificationPreviewConfirmation preview={{ ...previewFixture, comparison }}
    presentation={presentation} onConfirm={vi.fn()} busy={false} />);
  expect(screen.getByRole("table", { name: "직전 공지와 대상 비교" })).toBeVisible();
  expect(screen.getByRole("row", { name: /앱 알림 5명 1명 2명/ })).toBeVisible();
  expect(screen.getByRole("row", { name: /이메일 3명 2명 1명/ })).toBeVisible();
});

it("does not infer people from channel totals when an old list is missing", () => {
  renderPreview({ preview: { ...previewFixture, comparison: {
    eventType: "SESSION_RECORD_UPDATED", requestedAt: "2026-12-01T09:00:00Z", inApp: null, email: null,
  } } });
  expect(screen.queryByRole("table")).toBeNull();
  expect(screen.getByText(/이전 대상 명단을 확인할 수 없어/)).toBeVisible();
});
