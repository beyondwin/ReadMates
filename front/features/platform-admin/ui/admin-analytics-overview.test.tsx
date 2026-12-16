import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { AdminAnalyticsOverview } from "@/features/platform-admin/model/platform-admin-analytics-model";
import { AdminAnalyticsOverviewView } from "./admin-analytics-overview";

const overview: AdminAnalyticsOverview = {
  schema: "admin.analytics_overview.v2",
  generatedAt: "2026-05-30T00:00:00Z",
  window: "30d",
  kpis: [
    {
      key: "SESSION_COMPLETION",
      unit: "PERCENT",
      availability: "AVAILABLE",
      current: 80,
      prior: 50,
      deltaDirection: "UP",
    },
    {
      key: "RSVP_RATE",
      unit: "PERCENT",
      availability: "NOT_ENOUGH_DATA",
      current: null,
      prior: null,
      deltaDirection: "NONE",
    },
    { key: "ACTIVE_MEMBERS", unit: "COUNT", availability: "AVAILABLE", current: 12, prior: 9, deltaDirection: "UP" },
    {
      key: "AI_COST_PER_SESSION",
      unit: "USD",
      availability: "AVAILABLE",
      current: 1.5,
      prior: 1.2,
      deltaDirection: "UP",
    },
    {
      key: "NOTIFICATION_DELIVERY",
      unit: "PERCENT",
      availability: "AVAILABLE",
      current: 95,
      prior: 95,
      deltaDirection: "FLAT",
    },
  ],
  clubBenchmark: { availability: "NOT_ENOUGH_DATA", rows: [] },
  series: [
    {
      key: "SESSION_COMPLETION",
      unit: "PERCENT",
      points: [
        { bucketStart: "2026-05-01", availability: "AVAILABLE", value: 75 },
        { bucketStart: "2026-05-08", availability: "NOT_ENOUGH_DATA", value: null },
      ],
    },
  ],
};

describe("AdminAnalyticsOverviewView", () => {
  it("renders KPI values and a not-enough-data benchmark empty state", () => {
    render(
      <AdminAnalyticsOverviewView
        overview={overview}
        window="30d"
        loading={false}
        error={null}
        onWindowChange={vi.fn()}
      />,
    );

    expect(screen.getByRole("heading", { name: "이용 분석" })).toBeInTheDocument();
    expect(screen.getAllByText("모임 완료율").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("80%")).toBeInTheDocument();
    expect(screen.getAllByText("데이터 부족").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("클럽 비교에 충분한 데이터가 없습니다.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "주요 지표 변화" })).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "주요 지표 변화" })).toBeInTheDocument();
    expect(screen.getByText("2026-05-01")).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "75%" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "모임 완료율 추이 그래프" })).toBeVisible();
    expect(screen.getAllByRole("link", { name: "클럽 운영 보기" }).at(0)).toHaveAttribute("href", "/admin/clubs");
    expect(screen.getByRole("link", { name: "AI 작업 보기" })).toHaveAttribute("href", "/admin/ai-ops");
    expect(screen.getByRole("link", { name: "알림 운영 보기" })).toHaveAttribute("href", "/admin/notifications");
    expect(screen.getByRole("link", { name: "AI 작업 보기" })).toHaveClass("small");
    expect(screen.getByRole("link", { name: "알림 운영 보기" })).toHaveClass("small");
    const exportLink = screen.getByRole("link", { name: "CSV 내려받기" });
    expect(exportLink).toHaveAttribute("download", "readmates-admin-analytics-30d-2026-05-30.csv");
    expect(exportLink.getAttribute("href")).toContain("data:text/csv");
  });

  it("keeps unavailable dates separate from measured zeros even when the first series is empty", () => {
    render(
      <AdminAnalyticsOverviewView
        overview={{
          ...overview,
          series: [
            { key: "ACTIVE_MEMBERS", unit: "COUNT", points: [] },
            {
              key: "SESSION_COMPLETION",
              unit: "PERCENT",
              points: [
                { bucketStart: "2026-05-01", availability: "AVAILABLE", value: 0 },
                { bucketStart: "2026-05-08", availability: "MEASUREMENT_UNAVAILABLE", value: null },
              ],
            },
          ],
        }}
        window="30d"
        loading={false}
        error={null}
        onWindowChange={vi.fn()}
      />,
    );
    expect(screen.getByRole("columnheader", { name: "2026-05-08" })).toBeVisible();
    expect(screen.getByRole("cell", { name: "0%" })).toBeVisible();
    expect(screen.getByRole("cell", { name: "측정 불가" })).toBeVisible();
    expect(screen.getByRole("combobox", { name: "그래프로 볼 지표" })).toHaveValue("SESSION_COMPLETION");
  });

  it("explains a period without confirmed attendance instead of leaving an empty chart", () => {
    render(<AdminAnalyticsOverviewView overview={{ ...overview, attendance: [
      { bucketStart: "2026-05-01", count: 0 },
    ] }} window="30d" loading={false} error={null} onWindowChange={vi.fn()} />);
    expect(screen.getByText("5월 30일 (토) · 09:00 기준")).toHaveAttribute("datetime", overview.generatedAt);
    expect(screen.getByRole("listitem", { name: "2026-05-01부터 0명" })).toBeVisible();
    expect(screen.getByRole("region", { name: "모임 참여 연인원" })).toHaveTextContent(
      "최근 30일 동안 확정된 출석 기록이 없어요.",
    );
  });

  it("counts actual attendance across meetings, including dates with zero attendees",()=>{
    render(<AdminAnalyticsOverviewView overview={{...overview,attendance:[
      {bucketStart:"2026-05-01",count:2},{bucketStart:"2026-05-08",count:0},{bucketStart:"2026-05-15",count:3}
    ]}} window="30d" loading={false} error={null} onWindowChange={vi.fn()} />);
    expect(screen.getByRole("region",{name:"모임 참여 연인원"})).toHaveTextContent("총 5명");
    expect(screen.getByRole("listitem",{name:"2026-05-08부터 0명"})).toBeVisible();
  });

  it("renders an honest empty trend state when KPI series are unavailable", () => {
    render(
      <AdminAnalyticsOverviewView
        overview={{ ...overview, series: [] }}
        window="30d"
        loading={false}
        error={null}
        onWindowChange={vi.fn()}
      />,
    );

    expect(screen.getByText("날짜별 측정값이 없어 직전 같은 기간과 비교했어요.")).toBeInTheDocument();
    expect(screen.getByRole("region",{name:"모임 완료율 기간 비교"})).toHaveTextContent("50%이전 기간80%선택한 기간");
    expect(screen.queryByRole("table", { name: "주요 지표 변화" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "CSV 내려받기" })).toHaveAttribute(
      "download",
      "readmates-admin-analytics-30d-2026-05-30.csv",
    );
  });
});
