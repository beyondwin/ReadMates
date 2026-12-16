import { ReaderClubName } from "@/shared/ui/reader-club";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { FeedbackDocumentView } from "@/features/feedback/model/feedback-document-model";
import FeedbackDocumentPage, { FeedbackDocumentUnavailablePage } from "@/features/feedback/ui/feedback-document-page";

describe("FeedbackDocumentUnavailablePage return context", () => {
  it("renders a reflection return link when member home supplied the return target", () => {
    render(
      <FeedbackDocumentUnavailablePage
        reason="missing"
        returnTarget={{
          href: "/app",
          label: "지난 모임 회고",
        }}
      />,
    );

    const returnLink = screen.getByRole("link", { name: "지난 모임 회고 돌아가기" });
    expect(returnLink).toHaveAttribute("href", "/app");
    expect(returnLink).toHaveTextContent("← 회고");
  });
});

const v1Participant: FeedbackDocumentView["participants"][number] = {
  number: 1,
  name: "이멤버5",
  role: "사례로 기준을 확인하는 참여자",
  style: ["질문의 전제를 먼저 확인했다."],
  contributions: ["의사결정 기준을 설명했다. [10:00]"],
  problems: [{ title: "적용 범위가 좁았다", core: "확장하지 않았다.", evidence: "근거 문장 [12:00]", interpretation: "조건을 함께 말한다." }],
  actionItems: ["적용 조건을 함께 말한다."],
  revealingQuote: { quote: "피하는 게 맞다고 봤어요.", context: "의사결정 장면", note: "기준이 행동으로 이어졌다." },
};

const v1Document: FeedbackDocumentView = {
  sessionId: "session-2",
  sessionNumber: 2,
  title: "독서모임 2차 피드백",
  subtitle: "테스트 책 · 2026.04.15",
  bookTitle: "테스트 책",
  date: "2026-04-15",
  fileName: "session-2-feedback.md",
  uploadedAt: "2026-04-16T09:00:00Z",
  metadata: [{ label: "일시", value: "2026.04.15 (수) · 19:40" }],
  observerNotes: ["판단 기준을 세우는 연습에 집중했다."],
  participants: [v1Participant],
};

const v2Document: FeedbackDocumentView = {
  ...v1Document,
  templateVersion: 2,
  overview: [{ label: "가장 좋았던 순간", value: "기준이라는 단어를 함께 다듬었다." }],
  highlights: [
    {
      title: "기준이 두 번 다듬어졌다",
      lines: [
        { speaker: "이멤버5", time: "10:00", text: "피하는 게 맞다고 봤어요." },
        { speaker: "김호스트", time: null, text: "시간 범위로 나눠 보면 어때요?" },
      ],
      why: "두 사람의 설명이 쌓였다.",
    },
  ],
  groupFeedback: {
    strengths: [{ title: "말뜻부터 맞췄다", evidence: "기준(10분~22분)", interpretation: "애매한 말을 확인했다." }],
    improvements: [{ title: "결론이 늦게 나온다", evidence: "두 사람에게 같은 지적", interpretation: "결론을 먼저 말한다." }],
    speakingShares: [
      { name: "이멤버5", percent: 55 },
      { name: "김호스트", percent: 45 },
    ],
    speakingNote: "녹음이 온전한 구간 기준",
    nextSteps: ["꼭 다룰 질문을 미리 표시한다."],
  },
  trend: {
    attendance: [
      { label: "1차", count: 3 },
      { label: "2차", count: 2 },
    ],
    phases: [{ label: "1차", text: "일반화 지적이 많았다" }],
    repeatedTasks: [{ task: "결론부터 말하기", detail: "이멤버5 1·2차", status: "진행 중" }],
  },
  followUpQuestions: ["기준은 누가 정하는가?"],
  participants: [
    {
      ...v1Participant,
      badges: ["2회 참여", "발언 55%"],
      journey: [
        { label: "1차", text: "사례가 길었다" },
        { label: "2차", text: "결론을 먼저 말했다" },
      ],
      achievements: ["1차 과제를 2차에 실천했다"],
      sessionQuotes: [{ time: "10:00", quote: "피하는 게 맞다고 봤어요.", note: "기준을 행동으로 옮긴 첫 발언이다." }],
    },
    { ...v1Participant, number: 2, name: "김호스트", badges: ["첫 기록"], baseline: ["결론으로 시작하는지"] },
  ],
};

describe("FeedbackDocumentPage v2 sections", () => {
  it("renders group sections, trend, and participant journey for v2 documents", () => {
    render(<FeedbackDocumentPage document={v2Document} />);

    const nav = screen.getByRole("navigation", { name: "문서 안 바로 가기" });
    expect(within(nav).getByRole("link", { name: "하이라이트" })).toHaveAttribute("href", "#feedback-highlights");
    expect(within(nav).getByRole("link", { name: "김호스트" })).toHaveAttribute("href", "#feedback-participant-2");

    expect(screen.getByText("가장 좋았던 순간")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "기준이 두 번 다듬어졌다" })).toBeInTheDocument();
    expect(screen.getByText("“시간 범위로 나눠 보면 어때요?”")).toBeInTheDocument();
    expect(screen.getByText("두 사람의 설명이 쌓였다.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "말뜻부터 맞췄다" })).toBeInTheDocument();
    expect(screen.getByText("55%")).toBeInTheDocument();
    expect(screen.getByText("꼭 다룰 질문을 미리 표시한다.")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "회차별 참석 인원: 1차 3명, 2차 2명" })).toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: "결론부터 말하기" })).toBeInTheDocument();
    expect(screen.getByText("기준은 누가 정하는가?")).toBeInTheDocument();

    const first = document.getElementById("feedback-participant-1");
    expect(first).not.toBeNull();
    const firstSection = within(first as HTMLElement);
    expect(firstSection.getByText("발언 55%")).toBeInTheDocument();
    expect(firstSection.getByText("결론을 먼저 말했다")).toBeInTheDocument();
    expect(firstSection.getByText("1차 과제를 2차에 실천했다")).toBeInTheDocument();
    expect(firstSection.getByText("기준을 행동으로 옮긴 첫 발언이다.")).toBeInTheDocument();
    expect(firstSection.getByText("의사결정 기준을 설명했다.")).toBeInTheDocument();

    const second = within(document.getElementById("feedback-participant-2") as HTMLElement);
    expect(second.getByText("첫 기록")).toBeInTheDocument();
    expect(second.getByText("결론으로 시작하는지")).toBeInTheDocument();
  });

  it("keeps v1 documents in the original layout", () => {
    render(<FeedbackDocumentPage document={v1Document} />);

    expect(screen.queryByRole("navigation", { name: "문서 안 바로 가기" })).not.toBeInTheDocument();
    expect(screen.queryByText("오늘의 하이라이트")).not.toBeInTheDocument();
    expect(screen.getByText("의사결정 기준을 설명했다. [10:00]")).toBeInTheDocument();
    expect(screen.getByText("판단 기준을 세우는 연습에 집중했다.")).toBeInTheDocument();
  });
});

it("focuses on a participant without removing the shared document from the print layout", () => {
  render(<FeedbackDocumentPage document={v2Document} />);
  const group = within(screen.getByRole("group", { name: "피드백 읽기 범위" }));
  fireEvent.click(group.getByRole("button", { name: "김호스트" }));
  expect(document.getElementById("feedback-participant-1")).toHaveAttribute("data-excluded","true");
  expect(document.getElementById("feedback-participant-2")).toHaveAttribute("data-excluded","false");
  expect(screen.getByText(/개인별 피드백은/)).toBeVisible();
  fireEvent.click(group.getByRole("button", { name: "모임 전체" }));
  expect(document.getElementById("feedback-participant-1")).toHaveAttribute("data-excluded","false");
});

it("keeps the overview when there are no observer notes", () => {
  render(<FeedbackDocumentPage document={{...v2Document,observerNotes:[]}}/>);
  expect(screen.getByText("가장 좋았던 순간")).toBeVisible();
});

it("shows the selected speaker's evidence on demand and resets when opening another session", () => {
  const { rerender } = render(<FeedbackDocumentPage document={v1Document} />);
  fireEvent.click(screen.getByRole("button", { name: v1Participant.name }));
  const show = screen.getByRole("button", { name: "대화 근거 보기" });
  const content = document.getElementById(show.getAttribute("aria-controls")!);
  expect(show).toHaveAttribute("aria-expanded", "false");
  expect(content).toHaveAttribute("data-excluded", "true");
  fireEvent.click(show);
  expect(show).toHaveAttribute("aria-expanded", "true");
  expect(content).toHaveAttribute("data-excluded", "false");
  expect(content).toHaveTextContent(v1Participant.contributions[0]);
  rerender(<FeedbackDocumentPage document={{ ...v1Document, sessionId: "different" }} />);
  expect(screen.getByRole("button", { name: "모임 전체" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.queryByRole("button", { name: "대화 근거 접기" })).not.toBeInTheDocument();
});

it("keeps the opening quote with its source and the reading summary before it", () => {
  render(<FeedbackDocumentPage document={v1Document} />);
  fireEvent.click(screen.getByRole("button", { name: v1Participant.name }));
  const toggle = screen.getByRole("button", { name: "대화 근거 보기" });
  const evidence = document.getElementById(toggle.getAttribute("aria-controls")!);
  expect(evidence).toHaveTextContent(v1Participant.revealingQuote.quote);
  expect(screen.getByText(v1Participant.style[0]).compareDocumentPosition(toggle))
    .toBe(Node.DOCUMENT_POSITION_FOLLOWING);
});

it("opens the print edition with the meeting observation before personal feedback", () => {
  render(<FeedbackDocumentPage document={v1Document} printMode />);
  const headline = screen.getByText(v1Participant.role);
  expect(screen.getByText(v1Document.observerNotes[0]).compareDocumentPosition(headline))
    .toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  expect(screen.getByText(v1Participant.revealingQuote.quote)).toBeVisible();
});

it("continues from the last paragraph to the same meeting or feedback list", () => {
  render(<FeedbackDocumentPage document={{ ...v1Document, sessionId: "a/b" }} />);
  const footer = within(screen.getByRole("navigation", { name: "피드백을 읽고 나서" }));
  expect(footer.getByRole("link", { name: "테스트 책 기록으로" })).toHaveAttribute("href", "/app/sessions/a%2Fb");
  expect(footer.getByRole("link", { name: "피드백 목록" })).toHaveAttribute("href", "/app/archive?view=report");
  expect(footer.getByRole("link", { name: "전체 문서 미리보기" })).toHaveAttribute("href", "/app/feedback/a%2Fb/print");
});

it("opens a scoped print preview before the speaker controls without a direct download", () => {
  render(<FeedbackDocumentPage document={{ ...v2Document, sessionId: "a/b" }} />);
  const preview = screen.getByRole("link", { name: "인쇄용 미리보기" });
  expect(preview.closest(".rm-feedback-document-heading")).not.toBeNull();
  expect(preview).toHaveAttribute("href", "/app/feedback/a%2Fb/print");
  expect(preview.compareDocumentPosition(screen.getByRole("group", { name: "피드백 읽기 범위" })))
    .toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  expect(screen.queryByRole("button", { name: /인쇄|PDF/ })).toBeNull();
});

it("keeps preview controls out of unavailable documents", () => {
  render(<FeedbackDocumentUnavailablePage reason="forbidden" printMode />);
  expect(screen.queryByText(/브라우저 메뉴/)).toBeNull();
  expect(screen.queryByRole("link", { name: "인쇄용 미리보기" })).toBeNull();
});

it("keeps member navigation out of the host-only preview", () => {
  render(<FeedbackDocumentPage document={v1Document} presentation="hostPreview" />);
  expect(screen.getByRole("heading", { level: 2, name: "테스트 책" })).toBeVisible();
  expect(screen.getByText("2회")).toBeVisible();
  expect(screen.queryByRole("navigation", { name: "피드백을 읽고 나서" })).toBeNull();
  expect(screen.queryByRole("link", { name: "인쇄용 미리보기" })).toBeNull();
});

it("offers a way back to the reader before the long document starts", () => {
  render(<FeedbackDocumentPage document={v2Document} printMode />);
  expect(screen.getByText(/브라우저 메뉴/)).toHaveTextContent("모든 참여자");
  expect(screen.queryByRole("button", { name: /인쇄|PDF/ })).toBeNull();
  const back = screen.getByRole("link", { name: "개인별로 읽기" });
  expect(back).toHaveAttribute("href", "/app/feedback/session-2");
  expect(back.compareDocumentPosition(screen.getByText(v1Participant.name, {selector: "h2"})))
    .toBe(Node.DOCUMENT_POSITION_FOLLOWING);
});

it("distinguishes speakers who share a display name", () => {
  render(<FeedbackDocumentPage document={{ ...v1Document, participants: [
    v1Participant, { ...v1Participant, number: 7 },
  ] }} />);
  const group = within(screen.getByRole("group", { name: "피드백 읽기 범위" }));
  fireEvent.click(group.getByRole("button", { name: v1Participant.name + " 참여자 7" }));
  expect(document.getElementById("feedback-participant-7")).toHaveAttribute("data-excluded", "false");
  expect(document.getElementById("feedback-participant-1")).toHaveAttribute("data-excluded", "true");
});

it("shows the club context without guessing which speaker is the signed-in reader", () => {
  render(<ReaderClubName.Provider value="토요일 독서회">
    <FeedbackDocumentPage document={v2Document} />
  </ReaderClubName.Provider>);
  expect(screen.getByText("토요일 독서회 정식 멤버 전용")).toBeVisible();
  expect(screen.queryByText(/· 나$/)).toBeNull();
});

it("links the full edition to each speaker and back, disambiguating duplicate names", () => {
  const participants = [v1Participant, { ...v1Participant, number: 7 }];
  render(<FeedbackDocumentPage document={{ ...v1Document, participants }} printMode />);
  const disclosure = screen.getByText("인쇄 안내와 목차").closest("details");
  expect(disclosure).not.toHaveAttribute("open");
  fireEvent.click(screen.getByText("인쇄 안내와 목차"));
  expect(disclosure).toHaveAttribute("open");
  const index = screen.getByRole("navigation", { name: "참여자별 바로 가기" });
  for (const person of participants) {
    const link = within(index).getByRole("link", { name: person.name + " 참여자 " + person.number });
    const target = document.getElementById("feedback-participant-" + person.number)!;
    expect(link).toHaveAttribute("href", "#" + target.id);
    expect(target).toHaveAttribute("tabindex", "-1");
    expect(within(target).getByRole("link", { name: "참여자 목록으로" })).toHaveAttribute("href", "#" + index.id);
  }
});

it("keeps a custom document subtitle instead of replacing it with meeting metadata", () => {
  render(<FeedbackDocumentPage document={{ ...v1Document, subtitle: "봄에 함께 읽은 세 번째 책" }} />);
  expect(screen.getByText("봄에 함께 읽은 세 번째 책")).toBeVisible();
});

it("keeps interpretation outside quotations and restores focus after collapsing", () => {
  render(<FeedbackDocumentPage document={v2Document} />);
  const show = screen.getByRole("button", { name: "대화 근거 보기" });
  fireEvent.click(show);
  const evidence = document.getElementById(show.getAttribute("aria-controls")!)!;
  const quote = evidence.querySelector("blockquote");
  expect(quote).toHaveTextContent(v1Participant.revealingQuote.quote);
  expect(quote).not.toHaveTextContent(v1Participant.revealingQuote.note);
  expect(within(evidence).getAllByText("해석")).toHaveLength(2);
  fireEvent.click(show);
  expect(show).toHaveFocus();
});

it("does not offer a disclosure for a speaker without evidence", () => {
  render(<FeedbackDocumentPage document={{...v2Document, participants:[
    { ...v1Participant, contributions: [], revealingQuote: {quote:"", note:"", context:""} },
    v2Document.participants[1],
  ]}} />);
  expect(screen.queryByRole("button", {name:"대화 근거 보기"})).toBeNull();
});

it("keeps host review read-only with one closing return when that is also the source", () => {
  render(
    <FeedbackDocumentPage
      document={v2Document}
      presentation="hostPreview"
      returnTarget={{ href: "/clubs/club/app/host/sessions/session-2/closing", label: "마감과 공개" }}
      renderLinks={() => <button>개인 발언 연결</button>}
    />,
  );
  const actions = within(screen.getByRole("navigation", { name: "검토를 마치고" }));
  expect(actions.getAllByRole("link")).toHaveLength(1);
  expect(actions.getByRole("link", { name: "마감 검토로" })).toHaveAttribute("href", "/app/host/sessions/session-2/closing");
  expect(screen.queryByRole("button", { name: "개인 발언 연결" })).toBeNull();
  expect(screen.queryByText(/인쇄에는 전체 문서/)).toBeNull();
  expect(screen.getByRole("group", { name: "피드백 읽기 범위" })).toBeVisible();
});
