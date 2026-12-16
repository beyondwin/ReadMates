import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ComponentProps, useState } from "react";
import { MemoryRouter, Route, Routes, useLocation, useSearchParams } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import ArchivePageComponent from "@/features/archive/ui/archive-page";
import type {
  ArchiveSessionItem,
  FeedbackDocumentListItem,
  MyArchiveQuestionItem,
  MyArchiveReviewItem,
} from "@/features/archive/api/archive-contracts";
import type { PagedResponse } from "@/shared/model/paging";
import {
  GUEST_READ_SURFACE_CAPABILITIES,
  MEMBER_READ_SURFACE_CAPABILITIES,
  VIEWER_READ_SURFACE_CAPABILITIES,
} from "@/shared/model/read-surface-capabilities";

const ARCHIVE_SCROLL_KEY = "readmates:archive-scroll";

type TestArchivePageProps = Omit<ComponentProps<typeof ArchivePageComponent>, "capabilities"> &
  Partial<Pick<ComponentProps<typeof ArchivePageComponent>, "capabilities">>;

function ArchivePage(props: TestArchivePageProps) {
  return <ArchivePageComponent capabilities={MEMBER_READ_SURFACE_CAPABILITIES} {...props} />;
}

function pageOf<T>(items: T[], nextCursor: string | null = null): PagedResponse<T> {
  return { items, nextCursor };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.sessionStorage.clear();
  Object.defineProperty(window, "scrollY", { configurable: true, value: 0 });
  window.history.pushState({}, "", "/");
});

const seededSessions: ArchiveSessionItem[] = [
  {
    sessionId: "session-6",
    sessionNumber: 6,
    title: "6회차 모임 · 가난한 찰리의 연감",
    bookTitle: "가난한 찰리의 연감",
    bookAuthor: "찰리 멍거",
    bookImageUrl: "https://image.aladin.co.kr/product/35068/81/cover500/8934911387_1.jpg",
    date: "2026-04-15",
    attendance: 6,
    total: 6,
    published: true,
    state: "CLOSED",
  },
  {
    sessionId: "session-5",
    sessionNumber: 5,
    title: "5회차 모임 · 지대넓얕 무한",
    bookTitle: "지대넓얕 무한",
    bookAuthor: "채사장",
    bookImageUrl: "https://image.aladin.co.kr/product/35301/70/cover500/k692035972_1.jpg",
    date: "2026-03-18",
    attendance: 6,
    total: 6,
    published: true,
    state: "CLOSED",
  },
  {
    sessionId: "session-4",
    sessionNumber: 4,
    title: "4회차 모임 · 내 안에서 나를 만드는 것들",
    bookTitle: "내 안에서 나를 만드는 것들",
    bookAuthor: "러셀 로버츠",
    bookImageUrl: "https://image.aladin.co.kr/product/6882/97/cover500/8933870644_2.jpg",
    date: "2026-02-25",
    attendance: 6,
    total: 6,
    published: true,
    state: "CLOSED",
  },
  {
    sessionId: "session-3",
    sessionNumber: 3,
    title: "3회차 모임 · 우리가 겨울을 지나온 방식",
    bookTitle: "우리가 겨울을 지나온 방식",
    bookAuthor: "문미순",
    bookImageUrl: "https://image.aladin.co.kr/product/32901/55/cover500/k602936626_2.jpg",
    date: "2026-01-21",
    attendance: 6,
    total: 6,
    published: true,
    state: "CLOSED",
  },
  {
    sessionId: "session-2",
    sessionNumber: 2,
    title: "2회차 모임 · 냉정한 이타주의자",
    bookTitle: "냉정한 이타주의자",
    bookAuthor: "윌리엄 맥어스킬",
    bookImageUrl: "https://image.aladin.co.kr/product/10044/19/cover500/8960515833_3.jpg",
    date: "2025-12-17",
    attendance: 6,
    total: 6,
    published: true,
    state: "CLOSED",
  },
  {
    sessionId: "session-1",
    sessionNumber: 1,
    title: "1회차 모임 · 팩트풀니스",
    bookTitle: "팩트풀니스",
    bookAuthor: "한스 로슬링",
    bookImageUrl: "https://image.aladin.co.kr/product/34538/43/cover500/8934933879_1.jpg",
    date: "2025-11-26",
    attendance: 6,
    total: 6,
    published: true,
    state: "CLOSED",
  },
];

const seededQuestions: MyArchiveQuestionItem[] = [
  {
    sessionId: "session-1",
    sessionNumber: 1,
    bookTitle: "팩트풀니스",
    date: "2025-11-26",
    priority: 1,
    text: "10가지 본능 중에서 본인에게 가장 강하게 작용한다고 느낀 것은 무엇인가요?",
    draftThought: "데이터 기반 사고가 일상 판단과 멀어지는 순간을 묻는다.",
  },
];

const seededReviews: MyArchiveReviewItem[] = [
  {
    sessionId: "session-6",
    sessionNumber: 6,
    bookTitle: "가난한 찰리의 연감",
    date: "2026-04-15",
    kind: "LONG_REVIEW",
    text: "내가 모르는 영역을 인정하는 태도가 가장 현실적인 지혜처럼 느껴졌다.",
  },
];

const seededReports: FeedbackDocumentListItem[] = [
  {
    sessionId: "session-1",
    sessionNumber: 1,
    title: "독서모임 1차 피드백",
    bookTitle: "팩트풀니스",
    date: "2025-11-26",
    fileName: "251126 1차.md",
    uploadedAt: "2026-04-20T09:00:00Z",
  },
];
const seededSessionPage = pageOf(seededSessions);
const seededQuestionPage = pageOf(seededQuestions);
const seededReviewPage = pageOf(seededReviews);
const seededReportPage = pageOf(seededReports);
const seededReportReadLabel = "1회 팩트풀니스 피드백 문서 읽기";
const seededReportPdfLabel = "1회 팩트풀니스 피드백 문서 PDF로 저장";

function getDesktop(container: HTMLElement) {
  const desktop = container.querySelector(".nr-index");
  expect(desktop).not.toBeNull();
  return within(desktop as HTMLElement);
}

function setScrollY(scrollY: number) {
  Object.defineProperty(window, "scrollY", { configurable: true, value: scrollY });
}

function expectNoArchiveScrollSnapshot() {
  expect(window.sessionStorage.getItem(ARCHIVE_SCROLL_KEY)).toBeNull();
}

function setScrollToMock() {
  const scrollTo = vi.fn();
  Object.defineProperty(window, "scrollTo", { configurable: true, value: scrollTo });
  return scrollTo;
}

function archiveViewFromSearchParam(value: string | null) {
  if (value === "reviews" || value === "questions" || value === "report") {
    return value;
  }

  return "sessions";
}

function ArchiveSearchParamHarness() {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialView = archiveViewFromSearchParam(searchParams.get("view"));

  return (
    <>
      <button type="button" onClick={() => setSearchParams({ view: "report" })}>
        search report
      </button>
      <ArchivePage
        sessions={seededSessionPage}
        questions={seededQuestionPage}
        reviews={seededReviewPage}
        reports={seededReportPage}
        initialView={initialView}
        onViewChange={(nextView) => setSearchParams({ view: nextView })}
        routePathname={location.pathname}
        routeSearch={location.search}
      />
    </>
  );
}

function LocationStateEcho() {
  const location = useLocation();
  const state = location.state as { readmatesReturnTo?: string; readmatesReturnLabel?: string } | null;

  return (
    <main>
      <div data-testid="return-to">{state?.readmatesReturnTo ?? ""}</div>
      <div data-testid="return-label">{state?.readmatesReturnLabel ?? ""}</div>
    </main>
  );
}

describe("ArchivePage", () => {
  it.each([GUEST_READ_SURFACE_CAPABILITIES, VIEWER_READ_SURFACE_CAPABILITIES, MEMBER_READ_SURFACE_CAPABILITIES])(
    "shows the first permitted sentence or the meeting date when no excerpt exists",
    (capabilities) => {
      const sessions = pageOf([
        { ...seededSessions[0], summaryExcerpt: "  3.5점의 의미를 물었다. 다음 문장은 상세에서 읽는다." },
        { ...seededSessions[1], summaryExcerpt: "  " },
      ]);
      render(
        <ArchivePage capabilities={capabilities} sessions={sessions} questions={pageOf([])} reviews={pageOf([])} reports={pageOf([])} />,
      );
      const first = screen.getByRole("link", { name: "No.6 가난한 찰리의 연감 열기" });
      const second = screen.getByRole("link", { name: "No.5 지대넓얕 무한 열기" });
      expect(within(first).getByText("3.5점의 의미를 물었다.")).toBeVisible();
      expect(first).not.toHaveTextContent("다음 문장");
      expect(first).not.toHaveTextContent("4월 15일");
      expect(within(second).getByText("3월 18일")).toBeVisible();
      expect(second.querySelector("p")).toBeNull();
    },
  );

  it("fails closed without inspecting reports when archive capabilities are omitted at runtime", () => {
    const reportsRead = vi.fn(() => {
      throw new Error("missing capabilities must not open feedback reports");
    });
    const protectedReports = Object.defineProperty(
      { nextCursor: null } as PagedResponse<FeedbackDocumentListItem>,
      "items",
      { get: reportsRead },
    );
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

    expect(() => render(
      <ArchivePage
        sessions={pageOf([])}
        questions={pageOf([])}
        reviews={pageOf([])}
        reports={protectedReports}
        capabilities={undefined as never}
      />,
    )).toThrow();
    expect(reportsRead).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("keeps every viewer archive tab selectable while feedback is generically locked without metadata", async () => {
    const user = userEvent.setup();
    const sessionFeedbackRead = vi.fn(() => {
      throw new Error("guest archive must not inspect session feedback metadata");
    });
    const reportsRead = vi.fn(() => {
      throw new Error("guest archive must not inspect feedback reports");
    });
    const lockedSession: ArchiveSessionItem = {
      ...seededSessions[0],
    };
    Object.defineProperty(lockedSession, "feedbackDocument", { get: sessionFeedbackRead });
    const protectedReports = Object.defineProperty(
      { nextCursor: null } as PagedResponse<FeedbackDocumentListItem>,
      "items",
      { get: reportsRead },
    );
    const { container } = render(
      <ArchivePage
        sessions={pageOf([lockedSession])}
        questions={pageOf([])}
        reviews={pageOf([])}
        reports={protectedReports}
        capabilities={VIEWER_READ_SURFACE_CAPABILITIES}
        feedbackLockedAction={<a href="/login?returnTo=%2Fclubs%2Falpha%2Fapp%2Farchive%3Fview%3Dreport">멤버로 시작</a>}
      />,
    );
    const desktop = getDesktop(container);

    for (const tabName of ["모임", "피드백 문서", "내 질문", "내 서평"]) {
      expect(desktop.getByRole("button", { name: tabName })).toBeVisible();
    }
    expect(screen.queryByText("피드백 문서는 정식 멤버에게 열립니다")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "멤버로 시작" })).not.toBeInTheDocument();

    await user.click(desktop.getByRole("button", { name: "피드백 문서" }));

    expect(screen.getAllByText("피드백 문서는 정식 멤버에게 열립니다")).toHaveLength(1);
    expect(screen.getAllByRole("link", { name: "멤버로 시작" })).toHaveLength(1);
    expect(sessionFeedbackRead).not.toHaveBeenCalled();
    expect(reportsRead).not.toHaveBeenCalled();
  });

  it("groups records in one responsive index without repeating publishing controls", async () => {
    const user=userEvent.setup()
    render(<ArchivePage sessions={seededSessionPage} questions={seededQuestionPage} reviews={seededReviewPage} reports={seededReportPage} />)
    expect(screen.getByRole("heading",{name:"모임 기록"})).toBeVisible()
    expect(screen.getByText("2026년")).toBeVisible()
    expect(screen.queryByText("공개 사이트 게시")).toBeNull()
    expect(screen.queryByText("피드백 있음")).toBeNull()
    expect(document.querySelectorAll(".nr-index-row time")).toHaveLength(seededSessions.length)
    await user.click(screen.getByRole("button",{name:"검색"}))
    await user.type(screen.getByRole("searchbox"),"팩트")
    expect(screen.queryByText("가난한 찰리의 연감")).not.toBeInTheDocument()
    expect(screen.getByText("팩트풀니스")).toBeVisible()
    await user.click(screen.getByRole("button",{name:"내 질문"}))
    expect(screen.getByRole("searchbox")).toHaveValue("")
  })

  it("finds a spaced book title and recovers an empty search without losing focus", async () => {
    const user = userEvent.setup();
    const onSearch = vi.fn();
    render(
      <ArchivePage sessions={seededSessionPage} questions={seededQuestionPage} reviews={seededReviewPage}
        reports={seededReportPage} onSearch={onSearch} />,
    );
    await user.click(screen.getByRole("button", { name: "검색" }));
    const input = screen.getByRole("searchbox");
    await user.type(input, "가난한찰리");
    expect(screen.getByText("가난한 찰리의 연감")).toBeVisible();
    await user.type(input, "불일치");
    await user.click(screen.getByRole("button", { name: "다시 검색" }));
    await waitFor(() => expect(input).toHaveFocus());
    expect(input).toHaveValue("");
    expect(onSearch).toHaveBeenLastCalledWith("");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("searchbox")).toBeNull();
    await waitFor(() => expect(screen.getByRole("button", { name: "검색" })).toHaveFocus());
  });

  it("appends archive sessions when 더 보기 is clicked", async () => {
    const user = userEvent.setup();
    const nextSession: ArchiveSessionItem = {
      sessionId: "session-0",
      sessionNumber: 0,
      title: "0회차 모임 · 오래된 책",
      bookTitle: "오래된 책",
      bookAuthor: "기록 작가",
      bookImageUrl: null,
      date: "2025-10-01",
      attendance: 4,
      total: 6,
      published: true,
      state: "CLOSED",
    };

    function ArchiveLoadMoreHarness() {
      const [sessions, setSessions] = useState<PagedResponse<ArchiveSessionItem>>(
        pageOf([seededSessions[0]], "cursor-next"),
      );

      return (
        <ArchivePage
          sessions={sessions}
          questions={pageOf([])}
          reviews={pageOf([])}
          reports={pageOf([])}
          onLoadMoreSessions={async () => {
            setSessions((current) => ({
              items: [...current.items, nextSession],
              nextCursor: null,
            }));
          }}
        />
      );
    }

    const { container } = render(<ArchiveLoadMoreHarness />);
    const desktop = getDesktop(container);

    expect(desktop.getByText("가난한 찰리의 연감")).toBeInTheDocument();
    expect(desktop.queryByText("오래된 책")).not.toBeInTheDocument();

    await user.click(desktop.getByRole("button", { name: "더 보기" }));

    expect(desktop.getByText("가난한 찰리의 연감")).toBeInTheDocument();
    expect(desktop.getAllByText("오래된 책").length).toBeGreaterThan(0);
    expect(desktop.queryByRole("button", { name: "더 보기" })).not.toBeInTheDocument();
  });

  it("keeps archive item links inside the scoped app route", () => {
    const sessionRender = render(
      <MemoryRouter initialEntries={["/clubs/reading-sai/app/archive"]}>
        <ArchivePage sessions={seededSessionPage} questions={seededQuestionPage} reviews={seededReviewPage} reports={seededReportPage} />
      </MemoryRouter>,
    );

    expect(screen.getAllByRole("link", { name: "No.6 가난한 찰리의 연감 열기" })[0]).toHaveAttribute(
      "href",
      "/clubs/reading-sai/app/sessions/session-6",
    );
    sessionRender.unmount();

    render(
      <MemoryRouter initialEntries={["/clubs/reading-sai/app/archive?view=report"]}>
        <ArchivePage
          sessions={seededSessionPage}
          questions={seededQuestionPage}
          reviews={seededReviewPage}
          reports={seededReportPage}
          initialView="report"
        />
      </MemoryRouter>,
    );

    expect(screen.getAllByRole("link", { name: seededReportReadLabel })[0]).toHaveAttribute(
      "href",
      "/clubs/reading-sai/app/feedback/session-1",
    );
  });

  it("keeps locked feedback off the reading list", () => {
    const lockedSession: ArchiveSessionItem = {
      ...seededSessions[0],
      feedbackDocument: {
        available: true,
        readable: false,
        lockedReason: "ACTIVE_MEMBERSHIP_REQUIRED",
        title: "독서모임 6차 피드백",
        uploadedAt: "2026-04-20T09:00:00Z",
      },
    };

    const { container } = render(
      <ArchivePage sessions={pageOf([lockedSession])} questions={pageOf([])} reviews={pageOf([])} reports={pageOf([])} />,
    );
    const desktop = getDesktop(container);
    const mobile = within(container.querySelector(".nr-index") as HTMLElement);

    for (const scope of [desktop, mobile]) {
      expect(scope.queryByText("피드백 잠김")).toBeNull();
      expect(scope.queryByText("피드백 없음")).not.toBeInTheDocument();
      expect(scope.queryByLabelText("등록된 피드백 문서가 있지만 이 계정에는 열람 권한이 없습니다.")).toBeNull();
    }
  });

  it("keeps fallback dates visible in the desktop session month/day column", () => {
    const sessionWithMissingDate: ArchiveSessionItem = {
      sessionId: "session-missing-date",
      sessionNumber: 9,
      title: "9회차 모임 · 날짜 미정 책",
      bookTitle: "날짜 미정 책",
      bookAuthor: "미정 작가",
      bookImageUrl: null,
      date: "",
      attendance: 0,
      total: 6,
      published: true,
      state: "CLOSED",
    };
    const validRender = render(
      <ArchivePage sessions={pageOf([seededSessions[0]])} questions={pageOf([])} reviews={pageOf([])} reports={pageOf([])} />,
    );

    expect(getDesktop(validRender.container).getByText(/^4월 15일/)).toBeInTheDocument();

    validRender.unmount();

    const fallbackRender = render(
      <ArchivePage
        sessions={pageOf([sessionWithMissingDate])}
        questions={pageOf([])}
        reviews={pageOf([])}
        reports={pageOf([])}
      />,
    );

    expect(getDesktop(fallbackRender.container).getAllByText("미정").length).toBeGreaterThan(0);
  });

  it("groups missing-date sessions without duplicating valid sessions under a blank year", () => {
    const sessionWithMissingDate: ArchiveSessionItem = {
      sessionId: "session-missing-date",
      sessionNumber: 9,
      title: "9회차 모임 · 날짜 미정 책",
      bookTitle: "날짜 미정 책",
      bookAuthor: "미정 작가",
      bookImageUrl: null,
      date: "",
      attendance: 0,
      total: 6,
      published: true,
      state: "CLOSED",
    };

    const { container } = render(
      <ArchivePage
        sessions={pageOf([seededSessions[0], sessionWithMissingDate])}
        questions={pageOf([])}
        reviews={pageOf([])}
        reports={pageOf([])}
      />,
    );
    const desktopElement = container.querySelector(".nr-index") as HTMLElement;
    const desktop = within(desktopElement);
    const yearHeadings = Array.from(desktopElement.querySelectorAll(".nr-index-year h2")).map((heading) => heading.textContent);

    expect(yearHeadings).toEqual(["2026년", "미정"]);
    expect(yearHeadings).not.toContain("");
    expect(desktopElement.querySelectorAll("a.rm-record-row")).toHaveLength(2);
    expect(desktop.getAllByText("가난한 찰리의 연감")).toHaveLength(1);
    expect(desktop.getAllByText("날짜 미정 책").length).toBeGreaterThan(0);
  });

  it("preserves the question and draft when filtering by thought",async()=>{
    const user=userEvent.setup()
    render(<ArchivePage sessions={seededSessionPage} questions={seededQuestionPage} reviews={seededReviewPage} reports={seededReportPage} initialView="questions"/>)
    await user.type(screen.getByRole("searchbox"),"데이터")
    expect(screen.getByText("데이터 기반 사고가 일상 판단과 멀어지는 순간을 묻는다.")).toBeVisible()
    expect(screen.getByRole("link",{name:"Q1 팩트풀니스 모임으로"})).toHaveAttribute("href","/app/sessions/session-1#questions")
  })

  it("navigates when clicking the mobile feedback document row content", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <MemoryRouter initialEntries={["/app/archive?view=report"]}>
        <Routes>
          <Route
            path="/app/archive"
            element={
              <ArchivePage
                sessions={seededSessionPage}
                questions={seededQuestionPage}
                reviews={seededReviewPage}
                reports={seededReportPage}
                initialView="report"
              />
            }
          />
          <Route path="/app/feedback/:sessionId" element={<LocationStateEcho />} />
        </Routes>
      </MemoryRouter>,
    );
    const mobile = within(container.querySelector(".nr-index") as HTMLElement);
    const reportTitle = mobile.getByText("팩트풀니스");
    const reportRow = reportTitle.closest("a.nr-index-row");

    expect(reportRow).not.toBeNull();
    expect(reportRow).toHaveAttribute("href", "/app/feedback/session-1");

    await user.click(reportTitle);

    expect(screen.getByTestId("return-to")).toHaveTextContent("/app/archive?view=report");
    expect(screen.getByTestId("return-label")).toHaveTextContent("모임 기록으로 돌아가기");
  });

  it("navigates when clicking the desktop feedback document row content", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <MemoryRouter initialEntries={["/app/archive?view=report"]}>
        <Routes>
          <Route
            path="/app/archive"
            element={
              <ArchivePage
                sessions={seededSessionPage}
                questions={seededQuestionPage}
                reviews={seededReviewPage}
                reports={seededReportPage}
                initialView="report"
              />
            }
          />
          <Route path="/app/feedback/:sessionId" element={<LocationStateEcho />} />
        </Routes>
      </MemoryRouter>,
    );
    const desktop = getDesktop(container);
    const reportTitle = desktop.getByText("팩트풀니스");
    const reportRow = reportTitle.closest("a");

    expect(reportRow).toHaveAttribute("href", "/app/feedback/session-1");

    await user.click(reportTitle);

    expect(screen.getByTestId("return-to")).toHaveTextContent("/app/archive?view=report");
    expect(screen.getByTestId("return-label")).toHaveTextContent("모임 기록으로 돌아가기");
  });

  it("moves archive tab selection with keyboard arrow keys", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <ArchivePage sessions={seededSessionPage} questions={seededQuestionPage} reviews={seededReviewPage} reports={seededReportPage} />,
    );
    const desktop = getDesktop(container);

    const sessionTab = desktop.getByRole("button", { name: "모임" });
    sessionTab.focus();
    expect(sessionTab).toHaveFocus();

    await user.keyboard("{ArrowRight}");

    expect(desktop.getByRole("button", { name: "피드백 문서" })).toHaveAttribute("aria-pressed", "true");
    expect(desktop.getByRole("button", { name: "피드백 문서" })).toHaveFocus();

    await user.keyboard("{End}");

    expect(desktop.getByRole("button", { name: "내 서평" })).toHaveAttribute("aria-pressed", "true");
    expect(desktop.getByText("서평 · 2026.04.15")).toBeInTheDocument();
  });

  it("uses contextual session actions only for available app session routes", () => {
    const { container } = render(
      <ArchivePage sessions={seededSessionPage} questions={seededQuestionPage} reviews={seededReviewPage} reports={seededReportPage} />,
    );
    const desktop = getDesktop(container);

    const latestSessionLink = desktop.getByRole("link", { name: "No.6 가난한 찰리의 연감 열기" });
    expect(latestSessionLink).toHaveAttribute(
      "href",
      "/app/sessions/session-6",
    );
    expect(latestSessionLink).not.toHaveClass("btn");
    expect(latestSessionLink).toHaveClass("rm-record-row");
    expect(desktop.getByRole("link", { name: "No.1 팩트풀니스 열기" })).toHaveAttribute(
      "href",
      "/app/sessions/session-1",
    );
    expect(desktop.queryByText("열기 →")).not.toBeInTheDocument();
  });

  it("navigates when clicking the desktop session row content", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <MemoryRouter initialEntries={["/app/archive?view=sessions"]}>
        <Routes>
          <Route
            path="/app/archive"
            element={
              <ArchivePage
                sessions={seededSessionPage}
                questions={seededQuestionPage}
                reviews={seededReviewPage}
                reports={seededReportPage}
              />
            }
          />
          <Route path="/app/sessions/:sessionId" element={<LocationStateEcho />} />
        </Routes>
      </MemoryRouter>,
    );
    const desktop = getDesktop(container);
    const latestSessionRow = desktop.getByRole("link", { name: "No.6 가난한 찰리의 연감 열기" });

    await user.click(within(latestSessionRow).getByText("가난한 찰리의 연감"));

    expect(screen.getByTestId("return-to")).toHaveTextContent("/app/archive?view=sessions");
    expect(screen.getByTestId("return-label")).toHaveTextContent("모임 기록으로");
  });

  it("uses router navigation without preserving archive scroll before session and feedback links", async () => {
    const user = userEvent.setup();

    setScrollY(720);
    window.sessionStorage.setItem(ARCHIVE_SCROLL_KEY, "stale");
    const desktopRender = render(
      <MemoryRouter initialEntries={["/app/archive?view=sessions"]}>
        <ArchivePage sessions={seededSessionPage} questions={seededQuestionPage} reviews={seededReviewPage} reports={seededReportPage} />
      </MemoryRouter>,
    );

    await user.click(getDesktop(desktopRender.container).getByRole("link", { name: "No.6 가난한 찰리의 연감 열기" }));

    expectNoArchiveScrollSnapshot();

    desktopRender.unmount();
    window.sessionStorage.clear();
    setScrollY(360);
    window.sessionStorage.setItem(ARCHIVE_SCROLL_KEY, "stale");

    const mobileRender = render(
      <MemoryRouter initialEntries={["/app/archive?view=sessions"]}>
        <ArchivePage sessions={seededSessionPage} questions={seededQuestionPage} reviews={seededReviewPage} reports={seededReportPage} />
      </MemoryRouter>,
    );
    const mobile = within(mobileRender.container.querySelector(".nr-index") as HTMLElement);

    await user.click(mobile.getByRole("link", { name: "No.6 가난한 찰리의 연감 열기" }));

    expectNoArchiveScrollSnapshot();

    mobileRender.unmount();
    window.sessionStorage.clear();
    setScrollY(540);
    window.sessionStorage.setItem(ARCHIVE_SCROLL_KEY, "stale");

    const feedbackRender = render(
      <MemoryRouter initialEntries={["/app/archive?view=report"]}>
        <ArchivePage
          sessions={seededSessionPage}
          questions={seededQuestionPage}
          reviews={seededReviewPage}
          reports={seededReportPage}
          initialView="report"
        />
      </MemoryRouter>,
    );

    const feedbackDesktop = getDesktop(feedbackRender.container);
    expect(feedbackDesktop.queryByRole("link", { name: seededReportPdfLabel })).not.toBeInTheDocument();

    await user.click(feedbackDesktop.getByRole("link", { name: seededReportReadLabel }));

    expectNoArchiveScrollSnapshot();
  });

  it("links unpublished showcase sessions to member archive detail on desktop and mobile", () => {
    const unpublishedArchiveSession: ArchiveSessionItem = {
      sessionId: "session-unpublished-showcase",
      sessionNumber: 8,
      title: "8회차 모임 · 비공개 쇼케이스 책",
      bookTitle: "비공개 쇼케이스 책",
      bookAuthor: "모임 기록 작가",
      bookImageUrl: null,
      date: "2026-06-17",
      attendance: 5,
      total: 6,
      published: false,
      state: "CLOSED",
    };

    const { container } = render(
      <ArchivePage sessions={pageOf([unpublishedArchiveSession])} questions={pageOf([])} reviews={pageOf([])} reports={pageOf([])} />,
    );
    const desktop = getDesktop(container);
    const mobile = within(container.querySelector(".nr-index") as HTMLElement);

    expect(desktop.getByRole("link", { name: "No.8 비공개 쇼케이스 책 열기" })).toHaveAttribute(
      "href",
      "/app/sessions/session-unpublished-showcase",
    );
    expect(mobile.getByRole("link", { name: "No.8 비공개 쇼케이스 책 열기" })).toHaveAttribute(
      "href",
      "/app/sessions/session-unpublished-showcase",
    );
    expect(desktop.queryByText("준비 중")).not.toBeInTheDocument();
    expect(mobile.queryByText("준비 중")).not.toBeInTheDocument();
    expect(desktop.queryByText("공개")).not.toBeInTheDocument();
    expect(mobile.queryByText("공개")).not.toBeInTheDocument();
    expect(desktop.queryByText("공개 사이트 미게시")).toBeNull();
    expect(mobile.queryByText("공개 사이트 미게시")).toBeNull();
  });

  it("switches archive tabs to reviews, questions, and feedback document listings", async () => {
    const user = userEvent.setup();

    const { container } = render(
      <ArchivePage sessions={seededSessionPage} questions={seededQuestionPage} reviews={seededReviewPage} reports={seededReportPage} />,
    );
    const desktop = getDesktop(container);

    await user.click(desktop.getByRole("button", { name: "내 서평" }));
    expect(desktop.queryByText("AI-assisted")).not.toBeInTheDocument();
    expect(desktop.getByRole("heading",{name:"내 서평"})).toBeInTheDocument();
    expect(desktop.getByText("서평 · 2026.04.15")).toBeInTheDocument();
    expect(desktop.getByText("가난한 찰리의 연감")).toBeInTheDocument();
    expect(desktop.getByText(/나 · 6회/)).toBeInTheDocument();
    expect(desktop.getByRole("link", { name: "No.6 가난한 찰리의 연감 모임으로" })).toHaveAttribute(
      "href",
      "/app/sessions/session-6#long-reviews",
    );
    expect(desktop.queryByText("맡겨진 소녀")).not.toBeInTheDocument();

    await user.click(desktop.getByRole("button", { name: "내 질문" }));
    expect(desktop.queryByText("AI-assisted")).not.toBeInTheDocument();
    expect(desktop.getByRole("heading",{name:"내 질문"})).toBeInTheDocument();
    expect(desktop.getByText("Q1 · 2025.11.26")).toBeVisible();
    expect(desktop.queryByText("저장된 질문 Q1 · 2025.11.26")).not.toBeInTheDocument();
    expect(desktop.getByText("10가지 본능 중에서 본인에게 가장 강하게 작용한다고 느낀 것은 무엇인가요?")).toBeInTheDocument();
    expect(desktop.getByRole("link", { name: "Q1 팩트풀니스 모임으로" })).toHaveAttribute(
      "href",
      "/app/sessions/session-1#questions",
    );

    await user.click(desktop.getByRole("button", { name: "피드백 문서" }));
    expect(desktop.queryByText("AI-assisted")).not.toBeInTheDocument();
    expect(desktop.getByRole("heading",{name:"모임 피드백"})).toBeInTheDocument();
    expect(desktop.getByText("팩트풀니스")).toBeInTheDocument();
    expect(desktop.getByText("11월 26일").closest("small")).toHaveTextContent("1회 · 11월 26일");
    expect(desktop.queryByText("독서모임 1차 피드백")).not.toBeInTheDocument();
    expect(desktop.getByText("팩트풀니스").closest("article")?.querySelector("img")).toHaveAttribute(
      "src",
      "https://image.aladin.co.kr/product/34538/43/cover500/8934933879_1.jpg",
    );
    expect(desktop.queryByText("DOC")).not.toBeInTheDocument();
    expect(desktop.getByText("2026년 4월 20일 등록")).toBeVisible();
    const readAction = desktop.getByRole("link", { name: seededReportReadLabel });
    expect(readAction).toHaveAttribute("href", "/app/feedback/session-1");
    expect(readAction).toHaveAttribute("aria-label", seededReportReadLabel);
    expect(readAction).toHaveAttribute("title", seededReportReadLabel);
    expect(readAction).toHaveClass("rm-record-row");
    expect(readAction).not.toHaveClass("btn-quiet");
    expect(readAction).not.toHaveClass("btn-ghost");
    expect(readAction).not.toHaveTextContent("읽기");
    expect(desktop.queryByRole("link", { name: seededReportPdfLabel })).not.toBeInTheDocument();
    expect(desktop.queryByText("feedback-13.html")).not.toBeInTheDocument();
  });

  it("uses contextual icon-only labels when multiple feedback reports are listed", () => {
    const { container } = render(
      <ArchivePage
        sessions={pageOf([])}
        questions={pageOf([])}
        reviews={pageOf([])}
        reports={pageOf([
          ...seededReports,
          {
            sessionId: "session-2",
            sessionNumber: 2,
            title: "독서모임 2차 피드백",
            bookTitle: "냉정한 이타주의자",
            date: "2025-12-17",
            fileName: "251217 2차.md",
            uploadedAt: "2026-04-21T09:00:00Z",
          },
        ])}
        initialView="report"
      />,
    );
    const desktop = getDesktop(container);

    expect(desktop.queryByRole("link", { name: "읽기" })).not.toBeInTheDocument();
    expect(desktop.queryByRole("link", { name: "PDF로 저장" })).not.toBeInTheDocument();
    expect(desktop.getByRole("link", { name: seededReportReadLabel })).toHaveAttribute("href", "/app/feedback/session-1");
    expect(desktop.queryByRole("link", { name: seededReportPdfLabel })).not.toBeInTheDocument();
    expect(desktop.getByRole("link", { name: "2회 냉정한 이타주의자 피드백 문서 읽기" })).toHaveAttribute(
      "href",
      "/app/feedback/session-2",
    );
    expect(
      desktop.queryByRole("link", { name: "2회 냉정한 이타주의자 피드백 문서 PDF로 저장" }),
    ).not.toBeInTheDocument();
  });

  it("passes source archive tab state to session detail links", async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={["/app/archive?view=reviews"]}>
        <Routes>
          <Route
            path="/app/archive"
            element={
              <ArchivePage
                sessions={seededSessionPage}
                questions={seededQuestionPage}
                reviews={seededReviewPage}
                reports={seededReportPage}
                initialView="reviews"
              />
            }
          />
          <Route path="/app/sessions/:sessionId" element={<LocationStateEcho />} />
        </Routes>
      </MemoryRouter>,
    );

    await user.click(screen.getAllByRole("link", { name: "No.6 가난한 찰리의 연감 모임으로" })[0]);

    expect(screen.getByTestId("return-to")).toHaveTextContent("/app/archive?view=reviews");
    expect(screen.getByTestId("return-label")).toHaveTextContent("모임 기록으로");
  });

  it("can open directly with the feedback document tab selected", () => {
    const { container } = render(
      <ArchivePage
        sessions={seededSessionPage}
        questions={seededQuestionPage}
        reviews={seededReviewPage}
        reports={seededReportPage}
        initialView="report"
      />,
    );
    const desktop = getDesktop(container);

    expect(desktop.getByRole("button", { name: "피드백 문서" })).toHaveAttribute("aria-pressed", "true");
    expect(desktop.getByText("팩트풀니스")).toBeInTheDocument();
    expect(desktop.getByText("11월 26일").closest("small")).toHaveTextContent("1회 · 11월 26일");
  });

  it("syncs the visible archive tab when search params change after initial render", async () => {
    const user = userEvent.setup();
    const { container, getByRole } = render(
      <MemoryRouter initialEntries={["/app/archive?view=sessions"]}>
        <ArchiveSearchParamHarness />
      </MemoryRouter>,
    );

    expect(getDesktop(container).getByRole("button", { name: "모임" })).toHaveAttribute("aria-pressed", "true");

    await user.click(getByRole("button", { name: "search report" }));

    await waitFor(() => {
      expect(getDesktop(container).getByRole("button", { name: "피드백 문서" })).toHaveAttribute("aria-pressed", "true");
    });
    expect(getDesktop(container).getByText("팩트풀니스")).toBeInTheDocument();
    expect(getDesktop(container).getByText("11월 26일").closest("small")).toHaveTextContent("1회 · 11월 26일");
  });

  it("clears stale archive scroll snapshots after archive content renders", () => {
    const scrollTo = setScrollToMock();
    window.sessionStorage.setItem(
      ARCHIVE_SCROLL_KEY,
      JSON.stringify({
        pathname: "/app/archive",
        search: "?view=sessions",
        scrollY: 640,
      }),
    );
    window.history.pushState({}, "", "/app/archive?view=sessions");

    render(
      <ArchivePage
        sessions={seededSessionPage}
        questions={seededQuestionPage}
        reviews={seededReviewPage}
        reports={seededReportPage}
        routePathname="/app/archive"
        routeSearch="?view=sessions"
      />,
    );

    expect(scrollTo).not.toHaveBeenCalled();
    expect(window.sessionStorage.getItem(ARCHIVE_SCROLL_KEY)).toBeNull();
  });

  it("encodes app session ids without encoding the section hash", async () => {
    const user = userEvent.setup();
    const encodedSessionId = "session 7/slash";
    const encodedSessionHref = "/app/sessions/session%207%2Fslash";
    const encodedRecordsHref = `${encodedSessionHref}#long-reviews`;
    const sessionsWithEncodedId: ArchiveSessionItem[] = [
      {
        sessionId: encodedSessionId,
        sessionNumber: 7,
        title: "7회차 모임 · URL 책",
        bookTitle: "URL 책",
        bookAuthor: "링크 작가",
        bookImageUrl: null,
        date: "2026-05-20",
        attendance: 5,
        total: 6,
        published: true,
        state: "CLOSED",
      },
    ];
    const questionsWithEncodedId: MyArchiveQuestionItem[] = [
      {
        sessionId: encodedSessionId,
        sessionNumber: 7,
        bookTitle: "URL 책",
        date: "2026-05-20",
        priority: 2,
        text: "특수 문자가 있는 모임도 열리나요?",
        draftThought: null,
      },
    ];
    const reviewsWithEncodedId: MyArchiveReviewItem[] = [
      {
        sessionId: encodedSessionId,
        sessionNumber: 7,
        bookTitle: "URL 책",
        date: "2026-05-20",
        kind: "LONG_REVIEW",
        text: "링크 인코딩을 확인한다.",
      },
    ];
    const reportsWithEncodedId: FeedbackDocumentListItem[] = [
      {
        sessionId: encodedSessionId,
        sessionNumber: 7,
        title: "독서모임 7차 피드백",
        bookTitle: "URL 책",
        date: "2026-05-20",
        fileName: "260520 7차.md",
        uploadedAt: "2026-05-21T09:00:00Z",
      },
    ];

    const { container } = render(
      <ArchivePage
        sessions={pageOf(sessionsWithEncodedId)}
        questions={pageOf(questionsWithEncodedId)}
        reviews={pageOf(reviewsWithEncodedId)}
        reports={pageOf(reportsWithEncodedId)}
      />,
    );
    const desktop = getDesktop(container);

    expect(desktop.getByRole("link", { name: "No.7 URL 책 열기" })).toHaveAttribute("href", encodedSessionHref);

    await user.click(desktop.getByRole("button", { name: "내 서평" }));
    expect(desktop.getByRole("link", { name: "No.7 URL 책 모임으로" })).toHaveAttribute("href", encodedRecordsHref);

    await user.click(desktop.getByRole("button", { name: "내 질문" }));
    expect(desktop.getByRole("link", { name: "Q2 URL 책 모임으로" })).toHaveAttribute("href", `${encodedSessionHref}#questions`);

    await user.click(desktop.getByRole("button", { name: "피드백 문서" }));
    expect(desktop.getByRole("link", { name: "7회 URL 책 피드백 문서 읽기" })).toHaveAttribute(
      "href",
      "/app/feedback/session%207%2Fslash",
    );
    expect(desktop.queryByRole("link", { name: "7회 URL 책 피드백 문서 PDF로 저장" })).not.toBeInTheDocument();
  });

  it("renders empty states instead of fallback samples", async () => {
    const user = userEvent.setup();

    const { container } = render(<ArchivePage sessions={pageOf([])} questions={pageOf([])} reviews={pageOf([])} reports={pageOf([])} />);
    const desktop = getDesktop(container);

    expect(desktop.getByText("아직 저장된 모임 기록이 없습니다.")).toBeInTheDocument();

    await user.click(desktop.getByRole("button", { name: "내 서평" }));
    const reviewEmptyText = desktop.getByText("아직 작성된 서평이 없습니다.");
    expect(reviewEmptyText).toBeInTheDocument();
    expect(reviewEmptyText.closest(".rm-empty-state")).toHaveAttribute("role", "status");
    expect(desktop.getByRole("link", { name: "이번 모임 보기" })).toHaveAttribute("href", "/app/session/current");
    expect(desktop.queryByText("맡겨진 소녀")).not.toBeInTheDocument();

    await user.click(desktop.getByRole("button", { name: "내 질문" }));
    expect(desktop.getByText("아직 저장된 질문이 없습니다.")).toBeInTheDocument();

    await user.click(desktop.getByRole("button", { name: "피드백 문서" }));
    expect(desktop.getByText("아직 열람 가능한 피드백 문서가 없습니다.")).toBeInTheDocument();
  });

  it("keeps a path back to this meeting when no review has been written",()=>{
    render(<ArchivePage sessions={pageOf([])} questions={pageOf([])} reviews={pageOf([])} reports={pageOf([])} initialView="reviews"/>)
    expect(screen.getByRole("link",{name:"이번 모임 보기"})).toHaveAttribute("href","/app/session/current")
  })
})

it.each([
  ["forbidden", "이 클럽의 피드백을 열람할 권한이 없어요."],
  ["temporary", "피드백 목록을 불러오지 못했어요."],
] as const)("distinguishes %s feedback from an empty archive and keeps other tabs usable", async (unavailable, message) => {
  const user = userEvent.setup();
  const retry = vi.fn();
  render(<ArchivePage
    sessions={seededSessionPage}
    questions={seededQuestionPage}
    reviews={seededReviewPage}
    reports={{...pageOf([]), unavailable}}
    initialView="report"
    onRetryReports={retry}
  />);
  expect(screen.getByRole("status")).toHaveTextContent(message);
  expect(screen.queryByRole("searchbox")).toBeNull();
  await user.click(screen.getByRole("button", { name:"다시 확인" }));
  expect(retry).toHaveBeenCalledTimes(1);
  await user.click(screen.getByRole("button", { name:"내 질문" }));
  expect(screen.getByRole("heading", {name:"내 질문",level:1})).toBeVisible();
});
