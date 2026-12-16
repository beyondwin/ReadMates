import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { describe, expect, it, vi } from "vitest";
import { GuestScopedAppRoute } from "@/features/guest-browse/route/guest-scoped-app-route";
import { GuestCurrentSessionContent } from "@/src/pages/guest-current-session";

const LinkComponent = ({ to, children, ...props }: { to: string; children: React.ReactNode; className?: string; style?: React.CSSProperties }) => <a {...props} href={to}>{children}</a>;

const guestCurrentSession = {
  currentSession: {
    sessionId: "session-open",
    sessionNumber: 12,
    title: "여름의 독서",
    bookTitle: "파도",
    bookAuthor: "작가",
    bookLink: null,
    bookImageUrl: null,
    date: "2026-08-09",
    startTime: "19:00",
    endTime: "21:00",
    questionDeadlineAt: "2026-08-08T23:59:00",
    attendees: [{ displayName: "읽는이", avatarKey: "book", rsvpStatus: "GOING", attendanceStatus: "UNKNOWN" }],
    board: {
      questions: [{ priority: 1, text: "다가오는 질문 (85쪽)", draftThought: "초안 생각", authorName: "읽는이", authorShortName: "읽는", avatarKey: "book" }],
      longReviews: [{ title: "서평", content: "공개 서평", authorName: "읽는이", authorShortName: "읽는", avatarKey: "book" }],
    },
  },
} as const;

describe("guest current session page", () => {
  it("shows shared reading without personal controls or unscoped links", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const router = createMemoryRouter([{
      path: "/clubs/:clubSlug/app/session/current",
      loader: () => ({ guestRoute: true, guestData: guestCurrentSession }),
      element: <GuestScopedAppRoute LinkComponent={LinkComponent} GuestCurrentSessionContent={GuestCurrentSessionContent} />,
    }], { initialEntries: ["/clubs/alpha/app/session/current"] });

    render(<RouterProvider router={router} />);
    expect(await screen.findByRole("heading", { name: "파도" })).toBeVisible();
    expect(screen.getByText("읽는이 · 85쪽")).toBeVisible();
    expect(screen.getByText("다가오는 질문")).toBeVisible();
    expect(screen.getByText("공개 서평")).toBeVisible();
    expect(screen.getByRole("link", { name: "모임 기록 보기" })).toHaveAttribute("href", "/clubs/alpha/app/archive");
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("slider")).toBeNull();
    expect(screen.queryByText(/참석 의사|내 준비|내 기록|Passcode|모임 링크 열기/)).toBeNull();
    await user.click(screen.getByText("질문에 담긴 생각"));
    expect(screen.getByText("초안 생각")).toBeVisible();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
