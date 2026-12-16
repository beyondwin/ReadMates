import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  PlatformAdminAiOps,
  type PlatformAdminAiOpsJobView,
  type PlatformAdminAiOpsSummaryView,
} from "@/features/platform-admin/ui/platform-admin-ai-ops";

const summary: PlatformAdminAiOpsSummaryView = {
  activeJobCount: 2,
  failedLast24h: 1,
  monthToDateCostEstimateUsd: "0.2000",
  failureCodes: [{ code: "PROVIDER_RATE_LIMITED", count: 1 }],
  providerCosts: [{ provider: "OPENAI", model: "gpt-model", costEstimateUsd: "0.2000" }],
  staleCandidateCount: 1,
  costTrend: {
    window: "30d",
    currentCostUsd: "0.0000",
    priorCostUsd: "0.0000",
    currentJobCount: 0,
    priorJobCount: 0,
    deltaDirection: "NONE",
    availability: "NOT_ENOUGH_DATA",
  },
};

const runningJob: PlatformAdminAiOpsJobView = {
  jobId: "job-1",
  club: { clubId: "club-1", slug: "reading-sai", name: "읽는사이" },
  session: { sessionId: "session-1", number: 7, bookTitle: "Book" },
  status: "RUNNING",
  stage: "GENERATING_SUMMARY",
  provider: "OPENAI",
  model: "gpt-model",
  errorCode: null,
  safeErrorMessage: null,
  costEstimateUsd: "0.1200",
  createdAt: "2026-05-18T00:00:00Z",
  lastUpdatedAt: "2026-05-18T00:01:00Z",
  expiresAt: "2026-05-18T06:00:00Z",
  staleCandidate: true,
  availableActions: ["FORCE_CANCEL"],
};

const committingJob: PlatformAdminAiOpsJobView = {
  ...runningJob,
  jobId: "job-2",
  status: "COMMITTING",
  stage: "READY",
  availableActions: ["FORCE_CANCEL", "RETRY_COMMIT"],
  revision: 2,
  cleanupPending: true,
};

describe("PlatformAdminAiOps", () => {
  it("links a filtered AI job list to the same club's audit history", () => {
    render(<PlatformAdminAiOps role="SUPPORT" summary={summary} jobs={[runningJob]}
      activeFilter={{errorCode: null, clubId: "club-1"}} />);
    expect(screen.getByRole("link", {name: "감사 기록"})).toHaveAttribute(
      "href", "/admin/audit?actionCategory=AI_OPS&clubId=club-1",
    );
    expect(screen.queryByRole("button", {name: "강제 취소"})).not.toBeInTheDocument();
  });

  it("shows safe aggregate and job metadata without raw content fields", () => {
    render(<PlatformAdminAiOps role="SUPPORT" summary={summary} jobs={[runningJob]} />);

    const section = screen.getByRole("region", { name: "피드백 초안" });
    expect(within(section).getByText("진행 중")).toBeInTheDocument();
    expect(within(section).getByText("2")).toBeInTheDocument();
    expect(within(section).getByText("$0.2000")).toBeInTheDocument();
    expect(within(section).getByText(/읽는사이/)).toBeInTheDocument();
    expect(within(section).queryByRole("button", { name: "강제 취소" })).not.toBeInTheDocument();
    expect(section.textContent).not.toContain("transcript");
    expect(section.textContent).not.toContain("feedbackDocumentMarkdown");
    expect(section.textContent).not.toContain("instructions");
  });

  it("shows recovery revision and cleanup state without exposing generation content", () => {
    render(<PlatformAdminAiOps role="OWNER" summary={summary} jobs={[committingJob]} />);

    const section = screen.getByRole("region", { name: "피드백 초안" });
    expect(within(section).getByText(/버전 2/)).toBeInTheDocument();
    expect(within(section).getByText(/정리 대기/)).toBeInTheDocument();
    expect(section.textContent).not.toContain("transcript");
    expect(section.textContent).not.toContain("evidence");
    expect(section.textContent).not.toContain("result");
  });

  it("lets owner and operator roles force cancel actionable jobs", async () => {
    const onForceCancel = vi.fn();
    const user = userEvent.setup();

    render(<PlatformAdminAiOps role="OWNER" summary={summary} jobs={[runningJob]} onForceCancel={onForceCancel} />);

    await user.click(screen.getByRole("button", { name: "강제 취소" }));

    expect(onForceCancel).toHaveBeenCalledWith("job-1");
  });

  it("shows errors without hiding the ledger", () => {
    render(<PlatformAdminAiOps role="OPERATOR" summary={summary} jobs={[runningJob]} error="AI 작업 로딩 실패" />);

    expect(screen.getByRole("alert")).toHaveTextContent("AI 작업 로딩 실패");
    expect(screen.getByText(/Book/)).toBeInTheDocument();
  });

  it("renders failure codes as buttons and reports selection", async () => {
    const onSelectFailureCode = vi.fn();
    render(
      <PlatformAdminAiOps
        role="OWNER"
        summary={summary}
        jobs={[]}
        onSelectFailureCode={onSelectFailureCode}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: /PROVIDER_RATE_LIMITED/ }));
    expect(onSelectFailureCode).toHaveBeenCalledWith("PROVIDER_RATE_LIMITED");
  });

  it("shows an active-filter banner with a clear control", async () => {
    const onClearFilter = vi.fn();
    render(
      <PlatformAdminAiOps
        role="OWNER"
        summary={summary}
        jobs={[]}
        activeFilter={{ errorCode: "PROVIDER_RATE_LIMITED", clubId: null }}
        onClearFilter={onClearFilter}
      />,
    );
    const banner = screen.getByRole("status");
    expect(within(banner).getByText(/PROVIDER_RATE_LIMITED/)).toBeInTheDocument();
    await userEvent.click(within(banner).getByRole("button", { name: "오류 필터 해제" }));
    expect(onClearFilter).toHaveBeenCalledTimes(1);
  });

  it("shows an honest filtered empty state when a filter yields no jobs", () => {
    render(
      <PlatformAdminAiOps
        role="OWNER"
        summary={summary}
        jobs={[]}
        activeFilter={{ errorCode: "PROVIDER_RATE_LIMITED", clubId: null }}
      />,
    );
    expect(screen.getByText("이 필터에 해당하는 AI 작업이 없습니다.")).toBeInTheDocument();
  });

  it("lets owner and operator roles retry-commit a committing job", async () => {
    const onRetryCommit = vi.fn();
    const user = userEvent.setup();

    render(
      <PlatformAdminAiOps role="OPERATOR" summary={summary} jobs={[committingJob]} onRetryCommit={onRetryCommit} />,
    );

    await user.click(screen.getByRole("button", { name: "저장 재시도" }));

    expect(onRetryCommit).toHaveBeenCalledWith("job-2");
  });

  it("hides retry-commit from support role", () => {
    render(<PlatformAdminAiOps role="SUPPORT" summary={summary} jobs={[committingJob]} />);

    expect(screen.queryByRole("button", { name: "저장 재시도" })).not.toBeInTheDocument();
  });

  it("does not show retry-commit when the job does not offer it", () => {
    render(<PlatformAdminAiOps role="OWNER" summary={summary} jobs={[runningJob]} onRetryCommit={vi.fn()} />);

    expect(screen.queryByRole("button", { name: "저장 재시도" })).not.toBeInTheDocument();
  });

  it("shows the windowed cost trend with a delta direction", () => {
    render(
      <PlatformAdminAiOps
        role="OWNER"
        summary={{
          activeJobCount: 0,
          failedLast24h: 0,
          monthToDateCostEstimateUsd: "1.0000",
          failureCodes: [],
          providerCosts: [],
          staleCandidateCount: 0,
          costTrend: {
            window: "30d",
            currentCostUsd: "2.0000",
            priorCostUsd: "1.0000",
            currentJobCount: 5,
            priorJobCount: 4,
            deltaDirection: "UP",
            availability: "AVAILABLE",
          },
        }}
        jobs={[]}
        window="30d"
      />,
    );
    expect(screen.getByText(/\$2\.0000/)).toBeInTheDocument();
    expect(screen.getByLabelText(/비용 증감/i)).toHaveTextContent(/▲|UP/);
  });

  it("shows an honest empty state when the trend lacks prior data", () => {
    render(
      <PlatformAdminAiOps
        role="OWNER"
        summary={{
          activeJobCount: 0,
          failedLast24h: 0,
          monthToDateCostEstimateUsd: "0.0000",
          failureCodes: [],
          providerCosts: [],
          staleCandidateCount: 0,
          costTrend: {
            window: "7d",
            currentCostUsd: "0.5000",
            priorCostUsd: "0.0000",
            currentJobCount: 3,
            priorJobCount: 0,
            deltaDirection: "NONE",
            availability: "NOT_ENOUGH_DATA",
          },
        }}
        jobs={[]}
        window="7d"
      />,
    );
    expect(screen.getByText("데이터 부족")).toBeInTheDocument();
  });
});
