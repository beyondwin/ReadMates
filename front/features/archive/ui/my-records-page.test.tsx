import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import type { MyJourneyItem } from "@/features/archive/model/my-reading-shelf-model";
import { MyRecordsPage } from "./my-records-page";

function item(overrides: Partial<MyJourneyItem> = {}): MyJourneyItem {
  return {
    sessionId: "session-9",
    sessionNumber: 9,
    bookTitle: "보이지 않는 도시들",
    bookAuthor: "이탈로 칼비노",
    bookImageUrl: null,
    date: "2026-07-22",
    readingProgress: 100,
    questionCount: 2,
    reviewCount: 1,
    feedbackDocument: { available: true, readable: true, lockedReason: null },
    ...overrides,
  };
}

describe("MyRecordsPage", () => {
  it("frames the full grouped history as a personal reading page", () => {
    render(
      <MemoryRouter>
        <MyRecordsPage
          questions={[
            {
              sessionId: "s1",
              sessionNumber: 4,
              bookTitle: "책 제목",
              date: "2026-03-20",
              priority: 1,
              text: "누구의 시선이었을까?",
              draftThought: "비공개 초안",
            },
          ]}
          reviews={null}
          items={[item()]}
          hasMore={false}
          loadMorePending={false}
          loadMoreError={false}
          onLoadMore={vi.fn().mockResolvedValue(undefined)}
          onRetryLoadMore={vi.fn().mockResolvedValue(undefined)}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { level: 1, name: "내 기록" })).toBeVisible();
    expect(screen.getByRole("link", { name: /누구의 시선이었을까/ })).toHaveAttribute(
      "href",
      "/app/sessions/s1#questions",
    );
    expect(screen.queryByText("비공개 초안")).toBeNull();
    expect(screen.getByText("서평을 불러오지 못했어요.")).toBeVisible();
    expect(screen.getByText("내 공간", { selector: ".rm-my-shelf-kicker" })).toHaveClass("desktop-only");
    expect(screen.getByRole("link", { name: "내 질문 전체 보기" })).toHaveAttribute("href", "/app/archive?view=questions");
    expect(screen.getByRole("link", { name: "책으로 보기" })).toHaveAttribute("href", "/app/me/reading?view=books");
    const history = screen.getByText("책별 기록과 피드백");
    expect(history.closest("details")).not.toHaveAttribute("open");
    history.click();
    expect(screen.getByRole("heading", { level: 2, name: "전체 기록" })).toBeVisible();
    expect(screen.getByRole("region", { name: "2026년 기록" })).toBeVisible();
  });
});
