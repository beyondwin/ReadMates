import { Link } from "react-router";
import type { HealthCard } from "@/features/platform-admin/model/platform-admin-health-model";

const healthTitles: Record<string, string> = {
  outbox_backlog: "발송 대기 요청", kafka_consumer_lag: "메시지 처리 지연", db_pool: "데이터베이스 연결",
  notification_dispatch_success: "알림 발송 성공률", ai_provider_availability: "AI 서비스 연결",
  outbound_resilience: "외부 서비스 연결", deploy_attempts_strip: "최근 배포",
};

const metricText: Record<string, string> = {
  records: "건", errors: "건", active: "사용 중", "5m": "최근 5분", "process lifetime": "서비스 시작 후 누적",
  "max across partitions": "파티션별 최대 지연", "min over providers (5m)": "최근 5분 중 제공사별 최저 성공률",
  hikari_gauge_unavailable: "연결 대기 수를 확인할 수 없습니다.", no_data: "측정된 값이 없습니다.",
  rows: "건", connections: "개", "open circuits": "개", pending: "대기 중", current: "현재",
  provider_error: "측정값을 가져오지 못했습니다.", outbox_gauge_unavailable: "발송 통계를 확인할 수 없습니다.",
  redis_metrics_unavailable: "캐시 상태를 확인할 수 없습니다.", prometheus_unreachable: "모니터링 서비스에 연결할 수 없습니다.",
};

const STATUS_LABEL: Record<HealthCard["status"], string> = {
  OK: "정상",
  WARN: "주의",
  CRIT: "위험",
  UNKNOWN: "미측정",
};

const STATUS_PILL_CLASS: Record<HealthCard["status"], string> = {
  OK: "admin-health-card__pill admin-health-card__pill--ok",
  WARN: "admin-health-card__pill admin-health-card__pill--warn",
  CRIT: "admin-health-card__pill admin-health-card__pill--crit",
  UNKNOWN: "admin-health-card__pill admin-health-card__pill--unknown",
};

export function AdminHealthCard({ card }: { card: HealthCard }) {
  const thresholds = formatThresholds(card);
  const failed = card.status === "UNKNOWN" && card.reason === "provider_error";
  return (
    <article className="admin-health-card" data-state={card.status} aria-labelledby={`health-${card.id}`}>
      <header className="admin-health-card__header">
        <h3 id={`health-${card.id}`}>{healthTitles[card.id] ?? (card.title === "Outbound resilience" ? "외부 서비스 연결" : card.title)}</h3>
        <span className={STATUS_PILL_CLASS[card.status]}>{failed ? "조회 실패" : STATUS_LABEL[card.status]}</span>
      </header>
      <div className="admin-health-card__body">
        {card.metric ? (
          <p className="admin-health-card__metric">
            <span className="admin-health-card__metric-value">{formatValue(card.metric.value, card.metric.unit)}</span>
            {card.metric.label ? (
              <span className="admin-health-card__metric-label">{metricText[card.metric.label] ?? card.metric.label}</span>
            ) : null}
          </p>
        ) : null}
        {thresholds ? (
          <p className="admin-health-card__thresholds">{thresholds}</p>
        ) : null}
        {card.reason && card.reason !== "provider_error" ? <p className="admin-health-card__reason">{metricText[card.reason] ?? "상태를 확인할 수 없습니다."}</p> : null}
      </div>
      <footer className="admin-health-card__footer">
        <time dateTime={card.lastCheckedAt} className="admin-health-card__time">
          최근 확인 {relativeFromNow(card.lastCheckedAt)}
        </time>
        {card.drill ? (
          <Link to={card.drill.target} className="admin-health-card__drill">
            자세히 →
          </Link>
        ) : null}
      </footer>
    </article>
  );
}

function formatThresholds({ id, thresholds }: HealthCard): string {
  if (!thresholds) return "";
  const { warn, crit } = thresholds;
  const successRate = id === "notification_dispatch_success" || id === "ai_provider_availability";
  const boundary = (value: number) => successRate
    ? `< ${value.toLocaleString("ko-KR", { style: "percent", maximumFractionDigits: 2 })}`
    : `≥ ${value.toLocaleString("ko-KR")}`;
  return [
    warn !== null && Number.isFinite(warn) && warn !== crit && `주의 ${boundary(warn)}`,
    crit !== null && Number.isFinite(crit) && `위험 ${boundary(crit)}`,
  ].filter(Boolean).join(" · ");
}

function formatValue(value: number | null, unit: string): string {
  if (value === null || Number.isNaN(value)) return "—";
  if (unit === "ratio") return `${(value * 100).toFixed(2)}%`;
  return `${value.toLocaleString()} ${metricText[unit] ?? unit}`;
}

function relativeFromNow(iso: string): string {
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return "확인 시각 없음";

  const seconds = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (seconds < 60) return `${seconds}초 전`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}분 전`;
  return `${Math.round(seconds / 3600)}시간 전`;
}
