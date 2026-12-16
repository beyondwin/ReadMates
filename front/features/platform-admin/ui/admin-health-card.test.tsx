import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MemoryRouter } from "react-router";
import type { HealthCard } from "@/features/platform-admin/model/platform-admin-health-model";
import { AdminHealthCard } from "@/features/platform-admin/ui/admin-health-card";

function card(overrides: Partial<HealthCard> = {}): HealthCard {
  return {
    id: "outbox_backlog",
    title: "Outbox backlog",
    status: "OK",
    metric: { value: 42, unit: "rows", label: "pending" },
    thresholds: { warn: 100, crit: 1000 },
    lastCheckedAt: "2026-05-26T00:00:00Z",
    source: "IN_PROCESS",
    drill: { kind: "ADMIN_ROUTE", target: "/admin/notifications?focus=outbox_backlog" },
    reason: null,
    deployStrip: null,
    ...overrides,
  };
}

describe("AdminHealthCard", () => {
  it("renders title, metric value, and drill link when status OK", () => {
    render(
      <MemoryRouter>
        <AdminHealthCard card={card()} />
      </MemoryRouter>,
    );
    expect(screen.getByText("발송 대기 요청")).toBeInTheDocument();
    expect(screen.getByText("주의 ≥ 100 · 위험 ≥ 1,000")).toBeInTheDocument();
    expect(screen.getByText("42 건")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /자세히/ })).toHaveAttribute(
      "href",
      "/admin/notifications?focus=outbox_backlog",
    );
  });

  it("renders reason when status is UNKNOWN and metric is null", () => {
    render(
      <MemoryRouter>
        <AdminHealthCard card={card({ status: "UNKNOWN", metric: null, reason: "prometheus_unreachable" })} />
      </MemoryRouter>,
    );
    expect(screen.getByText(/모니터링 서비스에 연결/)).toBeInTheDocument();
  });

  it("distinguishes a failed reading from missing samples", () => {
    render(<MemoryRouter>
      <AdminHealthCard card={card({ status: "UNKNOWN", metric: null, reason: "provider_error" })} />
    </MemoryRouter>);
    expect(screen.getByText("조회 실패")).toBeVisible();
    expect(screen.queryByText("미측정")).toBeNull();
  });

  it("does not render drill link when drill is null", () => {
    render(
      <MemoryRouter>
        <AdminHealthCard card={card({ drill: null })} />
      </MemoryRouter>,
    );
    expect(screen.queryByRole("link", { name: /자세히/ })).toBeNull();
  });

  it("does not render NaN for invalid last checked timestamps", () => {
    render(
      <MemoryRouter>
        <AdminHealthCard card={card({ lastCheckedAt: "not-a-date" })} />
      </MemoryRouter>,
    );
    expect(screen.queryByText(/NaN/)).toBeNull();
    expect(screen.getByText(/확인 시각 없음/)).toBeInTheDocument();
  });

  it.each(["ai_provider_availability", "notification_dispatch_success"])("uses lower bounds even when %s has no reading", (id) => {
    render(<MemoryRouter>
      <AdminHealthCard card={card({ id, status: "UNKNOWN", metric: null, thresholds: { warn: 0.99, crit: 0.95 }, reason: "no_data" })} />
    </MemoryRouter>);
    expect(screen.getByText("주의 < 99% · 위험 < 95%")).toBeInTheDocument();
    expect(screen.getByText("측정된 값이 없습니다.")).toBeInTheDocument();
  });

  it("shows only the critical threshold when warning cannot occur", () => {
    render(<MemoryRouter>
      <AdminHealthCard card={card({ id: "outbound_resilience", thresholds: { warn: 1, crit: 1 } })} />
    </MemoryRouter>);
    expect(screen.getByText("위험 ≥ 1")).toBeInTheDocument();
  });
});
