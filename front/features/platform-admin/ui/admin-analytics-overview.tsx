import { AdminPageHeading } from "../ui/admin-page-heading";
import { useState } from "react";
import {
  analyticsActionForKpi,
  analyticsCsvFilename,
  analyticsCsvHref,
  deltaLabel,
  formatKpiValue,
  formatSeriesPointValue,
  labelKpi,
  labelWindow,
  type AdminAnalyticsBenchmarkRow,
  type AdminAnalyticsKpiCard,
  type AdminAnalyticsKpiSeries,
  type AdminAnalyticsOverview,
  type AnalyticsWindow,
} from "@/features/platform-admin/model/platform-admin-analytics-model";

export type AdminAnalyticsOverviewViewProps = {
  retry?: () => void;
  overview: AdminAnalyticsOverview | null;
  window: AnalyticsWindow;
  loading: boolean;
  error: string | null;
  onWindowChange: (window: AnalyticsWindow) => void;
};

const WINDOWS: AnalyticsWindow[] = ["7d", "30d", "90d"];

export function AdminAnalyticsOverviewView({
  retry,
  overview,
  window,
  loading,
  error,
  onWindowChange,
}: AdminAnalyticsOverviewViewProps) {
  return (
    <section className="admin-analytics" aria-labelledby="admin-analytics-heading">
      <AdminPageHeading id="admin-analytics-heading" title="이용 분석" generatedAt={overview?.generatedAt} />
      <header className="admin-analytics__header">
        {overview?.attendance?.length ? <h2>모임 참여 연인원</h2> : null}
        <div className="admin-analytics__windows" role="group" aria-label="분석 기간 선택">
          {WINDOWS.map((value) => (
            <button
              key={value}
              type="button"
              className="admin-analytics__window"
              aria-pressed={value === window}
              onClick={() => onWindowChange(value)}
            >
              <span className="rm-sr-only">최근 </span>{value.replace("d", "일")}
            </button>
          ))}
        </div>
      </header>

      {error ? (
        <p className="admin-analytics__error" role="alert">
          {error}{" "}
          <button className="btn" onClick={retry}>
            다시 시도
          </button>
        </p>
      ) : null}
      {loading && !overview ? <p className="admin-analytics__loading">분석 데이터를 불러오는 중…</p> : null}

      {overview ? (
        <>
          {overview.attendance?.length ? (
            <AttendanceChart buckets={overview.attendance} period={overview.window} />
          ) : null}
          <div className="admin-analytics__actions">
            <a
              className="admin-analytics__export"
              href={analyticsCsvHref(overview)}
              download={analyticsCsvFilename(overview)}
            >
              CSV 내려받기
            </a>
          </div>
          {overview.series.some((s) =>
            s.points.some((point) => point.availability === "AVAILABLE" && point.value !== null),
          ) ? (
            <AdminAnalyticsSeriesTable series={overview.series} />
          ) : (
            !overview.attendance?.length && <PeriodComparison cards={overview.kpis} />
          )}
          <details className="nr-operation-breakdown" open={!overview.attendance?.length}>
          <summary>핵심 지표와 클럽별 비교</summary>
          <ul className="admin-analytics__kpis" aria-label="핵심 지표">
            {overview.kpis.map((card) => (
              <AdminAnalyticsKpiTile key={card.key} card={card} />
            ))}
          </ul>
          <AdminAnalyticsBenchmarkTable benchmark={overview.clubBenchmark} />
          </details>
        </>
      ) : null}
    </section>
  );
}

function AttendanceChart({
  buckets,
  period,
}: {
  buckets: NonNullable<AdminAnalyticsOverview["attendance"]>;
  period: AnalyticsWindow;
}) {
  const max = Math.max(1, ...buckets.map((point) => point.count));
  const sum = buckets.reduce((total, point) => total + point.count, 0);
  return (
    <section className="nr-attendance" data-empty={sum === 0 || undefined} aria-label="모임 참여 연인원">
      <div className="nr-trend-bars" role="list">
        {buckets.map(({ bucketStart, count }) => (
          <div key={bucketStart} role="listitem" aria-label={bucketStart + "부터 " + count + "명"}>
            <strong>{count}</strong>
            <i style={{ height: (count / max) * 152 }} />
            <span>{period === "7d" ? Number(bucketStart.slice(8, 10)) + "일" : bucketStart.slice(5).replace("-", ".")}</span>
          </div>
        ))}
      </div>
      <p>
        {sum === 0 ? <>{labelWindow(period)} 동안 확정된 출석 기록이 없어요.</> :
          <>{labelWindow(period)} 동안 총 <strong>{sum}명</strong>이 참석했어요. 같은 사람도 참석한 모임마다 한 번씩 세요.</>}
      </p>
      {period !== "7d" && (
        <small>표시한 날짜부터 {period === "90d" ? "2주" : "1주"}씩 집계해요. 마지막 구간은 오늘까지예요.</small>
      )}
    </section>
  );
}

function PeriodComparison({ cards }: { cards: AdminAnalyticsKpiCard[] }) {
  const [key, setKey] = useState("");
  const available = cards.filter((item) => item.availability === "AVAILABLE" && item.current !== null);
  const selected =
    available.find((item) => item.key === key) ?? available.find((item) => item.prior !== null) ?? available[0];
  return (
    <section className="nr-trend">
      {selected && (
        <>
          <label>
            기간별 비교
            <select value={selected.key} onChange={(event) => setKey(event.target.value)}>
              {available.map((item) => (
                <option key={item.key} value={item.key}>
                  {labelKpi(item.key)}
                </option>
              ))}
            </select>
          </label>
          <div role="region" aria-label={labelKpi(selected.key) + " 기간 비교"} className="nr-trend-bars">
            {[selected.prior, selected.current].map((value, i) => {
              const maximum =
                selected.unit === "PERCENT" ? 100 : Math.max(selected.current ?? 0, selected.prior ?? 0);
              return (
                <div key={i}>
                  <strong>
                    {value === null ? "측정값 없음" : formatKpiValue({ ...selected, current: value })}
                  </strong>
                  <i style={{ height: maximum > 0 && value !== null ? (value / maximum) * 132 : 0 }} />
                  <span>{i === 0 ? "이전 기간" : "선택한 기간"}</span>
                </div>
              );
            })}
          </div>
        </>
      )}
      <p className="small">
        {selected
          ? "날짜별 측정값이 없어 직전 같은 기간과 비교했어요."
          : "주요 지표 변화를 만들 충분한 데이터가 없습니다."}
      </p>
    </section>
  );
}

function AdminAnalyticsKpiTile({ card }: { card: AdminAnalyticsKpiCard }) {
  const unavailable = card.availability !== "AVAILABLE";
  const action = analyticsActionForKpi(card.key);
  return (
    <li className={`admin-analytics__kpi${unavailable ? " admin-analytics__kpi--empty" : ""}`}>
      <span className="admin-analytics__kpi-label">{labelKpi(card.key)}</span>
      <span className="admin-analytics__kpi-value">{formatKpiValue(card)}</span>
      <span className="admin-analytics__kpi-delta">{deltaLabel(card)}</span>
      <a className="admin-analytics__kpi-action small" href={action.href}>
        {action.label}
      </a>
    </li>
  );
}

function TrendChart({ series, dates }: { series: AdminAnalyticsKpiSeries[]; dates: string[] }) {
  const [selected, setSelected] = useState("");
  const available = series.filter((item) =>
    item.points.some((point) => point.availability === "AVAILABLE" && point.value !== null),
  );
  const metric = available.find((item) => item.key === selected) ?? available[0];
  if (!metric) {
    return <p>이 기간에는 그래프로 표시할 측정값이 없습니다. 지표별 상태는 아래 표에서 확인할 수 있습니다.</p>;
  }

  const values = dates.map((date) => {
    const point = metric.points.find((candidate) => candidate.bucketStart === date);
    return point?.availability === "AVAILABLE" ? point.value : null;
  });
  const max = metric.unit === "PERCENT" ? 100 : Math.max(0, ...values.map((value) => value ?? 0));
  return (
    <div className="nr-trend">
      <label>
        그래프로 볼 지표
        <select value={metric.key} onChange={(event) => setSelected(event.target.value)}>
          {available.map((item) => (
            <option key={item.key} value={item.key}>
              {labelKpi(item.key)}
            </option>
          ))}
        </select>
      </label>
      <div className="nr-trend-bars" tabIndex={0} role="region" aria-label={labelKpi(metric.key) + " 추이 그래프"}>
        {dates.map((date, i) => {
          const value = values[i];
          const height = value !== null && max > 0 ? (value / max) * 100 : 0;
          const label =
            value === null
              ? "—"
              : formatSeriesPointValue({ bucketStart: date, availability: "AVAILABLE", value }, metric.unit);
          return (
            <div key={date} aria-hidden="true">
              <strong>{label}</strong>
              <i style={{ height: height + "px" }} />
              <span>{date.slice(5).replace("-", ".")}</span>
            </div>
          );
        })}
      </div>
      {values.includes(null) && <small>— 표시된 기간은 측정값이 없습니다.</small>}
    </div>
  );
}

function AdminAnalyticsSeriesTable({ series }: { series: AdminAnalyticsKpiSeries[] }) {
  const bucketStarts = [
    ...new Set(series.flatMap((item) => item.points.map((point) => point.bucketStart))),
  ].sort();

  return (
    <section className="admin-analytics__trend" aria-labelledby="admin-analytics-trends-heading">
      <h2 id="admin-analytics-trends-heading">주요 지표 변화</h2>
      <TrendChart series={series} dates={bucketStarts} />
      <div className="admin-analytics__trend-scroll" tabIndex={0} role="region" aria-label="기간별 추이 표">
        <table className="admin-analytics__trend-table" aria-label="주요 지표 변화">
          <thead>
            <tr>
              <th scope="col">지표</th>
              {bucketStarts.map((bucketStart) => (
                <th key={bucketStart} scope="col">
                  {bucketStart}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {series.map((item) => (
              <tr key={item.key}>
                <th scope="row">{labelKpi(item.key)}</th>
                {bucketStarts.map((bucketStart) => {
                  const point = item.points.find((candidate) => candidate.bucketStart === bucketStart);
                  return (
                    <td key={bucketStart}>{point ? formatSeriesPointValue(point, item.unit) : "데이터 부족"}</td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function AdminAnalyticsBenchmarkTable({ benchmark }: { benchmark: AdminAnalyticsOverview["clubBenchmark"] }) {
  if (benchmark.availability === "NOT_ENOUGH_DATA" || benchmark.rows.length === 0) {
    return <p className="admin-analytics__benchmark-empty">클럽 비교에 충분한 데이터가 없습니다.</p>;
  }
  return (
    <table className="admin-analytics__benchmark" aria-label="클럽 비교">
      <thead>
        <tr>
          <th scope="col">클럽</th>
          <th scope="col">활성 멤버</th>
          <th scope="col">모임 완료율</th>
          <th scope="col">참석 응답률</th>
          <th scope="col">AI 비용</th>
          <th scope="col">알림 도달률</th>
        </tr>
      </thead>
      <tbody>
        {benchmark.rows.map((row) => (
          <AdminAnalyticsBenchmarkRowView key={row.clubId} row={row} />
        ))}
      </tbody>
    </table>
  );
}

function AdminAnalyticsBenchmarkRowView({ row }: { row: AdminAnalyticsBenchmarkRow }) {
  return (
    <tr>
      <th scope="row">{row.name}</th>
      <td>{row.activeMembers}</td>
      <td>{percentOrDash(row.sessionCompletionRate)}</td>
      <td>{percentOrDash(row.rsvpRate)}</td>
      <td>${row.aiCostUsd}</td>
      <td>{percentOrDash(row.notificationDeliveryRate)}</td>
    </tr>
  );
}

function percentOrDash(value: number | null): string {
  return value === null ? "—" : `${value}%`;
}
