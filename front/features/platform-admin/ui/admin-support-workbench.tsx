import { AdminPageHeading } from "../ui/admin-page-heading";
import { useEffect, useState } from "react";
import { platformRole } from "../model/club-labels";
import {
  SUPPORT_REASON_PRESETS,
  buildSupportGrantRiskSummary,
  AdminSupportGrantLedgerItem,
  AdminSupportSearchResult,
  type SupportGrantRiskItemState,
  type SupportGrantRiskSummary,
} from "@/features/platform-admin/model/platform-admin-support-model";

export type AdminSupportWorkbenchClub = {
  clubId: string;
  name: string;
};

export type AdminSupportWorkbenchProps = {
  clubs: AdminSupportWorkbenchClub[];
  selectedClubId: string | null;
  query: string;
  results: AdminSupportSearchResult[];
  selectedResult: AdminSupportSearchResult | null;
  hasSearched: boolean;
  ledger: AdminSupportGrantLedgerItem[];
  reason: string;
  expiresAt: string;
  busy: boolean;
  error: string | null;
  canCreateGrant: boolean;
  canSearch?: boolean;
  success?: string;
  ledgerFailed?: boolean;
  retryLedger?: () => void;
  onQueryChange: (value: string) => void;
  onSearch: () => Promise<void>;
  onSelectResult: (result: AdminSupportSearchResult) => void;
  onClubChange: (clubId: string) => void;
  onReasonChange: (value: string) => void;
  onExpiresAtChange: (value: string) => void;
  onCreateGrant: () => Promise<void>;
  onRevokeGrant: (grantId: string) => Promise<void>;
};

export function AdminSupportWorkbench(props: AdminSupportWorkbenchProps) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const expiryTimes = [props.expiresAt, ...props.ledger.map(item => item.expiresAt)].map(Date.parse);
    const next = Math.min(...expiryTimes.filter(time => time > now));
    if (!Number.isFinite(next)) return;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.min(60000, Math.max(0, next - Date.now())));
    return () => window.clearTimeout(timer);
  }, [now, props.expiresAt, props.ledger]);
  const [pendingRevoke, setPendingRevoke] = useState<string | null>(null);
  const riskSummary = buildSupportGrantRiskSummary({
    now: new Date(now),
    selectedResult: props.selectedResult,
    selectedClubId: props.selectedClubId,
    canCreateGrant: props.canCreateGrant,
    reason: props.reason,
    expiresAt: props.expiresAt,
  });
  const createDisabled =
    riskSummary.status === "BLOCKED" ||
    !props.selectedResult?.grantEligible ||
    !props.selectedClubId ||
    !props.reason.trim() ||
    !props.expiresAt ||
    !props.canCreateGrant ||
    props.busy;

  return (
    <section className="admin-support-workbench" aria-labelledby="admin-support-title">
      <AdminPageHeading id="admin-support-title" title="지원 권한" />
      <header className="admin-support-workbench__header">
        <label className="field-group">
          <span className="label">클럽</span>
          <select disabled={props.busy} className="input" value={props.selectedClubId ?? ""} onChange={(event) => props.onClubChange(event.currentTarget.value)}>
            <option value="">전체</option>
            {props.clubs.map((club) => (
              <option key={club.clubId} value={club.clubId}>{club.name}</option>
            ))}
          </select>
        </label>
      </header>

      {props.success && <p role="status">{props.success}</p>}
      {props.error ? <p className="admin-support-workbench__error" role="alert">{props.error}</p> : null}

      {props.canSearch === false ? <p>지원 담당자는 권한 이력만 조회할 수 있습니다.</p> :
      <section className="admin-support-workbench__panel" aria-labelledby="support-search-title">
        <h2 id="support-search-title" className="h3 editorial">지원 대상 검색</h2>
        {props.canCreateGrant && !props.selectedClubId && (
          <p className="muted">권한을 발급하려면 먼저 클럽을 선택하세요.</p>
        )}
        <form className="admin-support-workbench__search" onSubmit={(event) => {
          event.preventDefault();
          void props.onSearch();
        }}>
          <input
            className="input"
            aria-label="지원 대상 이름 또는 이메일"
            value={props.query}
            onChange={(event) => props.onQueryChange(event.currentTarget.value)}
            placeholder="이름 또는 이메일"
          />
          <button type="submit" className="btn btn-primary btn-sm" disabled={props.busy || !props.query.trim()}>
            검색
          </button>
        </form>
        {props.busy && props.hasSearched ? (
          <p className="muted">지원 대상을 검색하는 중입니다.</p>
        ) : props.results.length > 0 ? (
          <div className="admin-support-workbench__results">
            {props.results.map((result) => (
              <button key={result.subjectId} type="button" onClick={() => props.onSelectResult(result)}>
                <strong>{result.displayName}</strong>
                <span>{result.maskedEmail}</span>
                <em>{result.platformAdminRole ? platformRole[result.platformAdminRole] : "회원"}</em>
              </button>
            ))}
          </div>
        ) : props.hasSearched ? (
          <p className="muted">검색 결과가 없습니다.</p>
        ) : (
          <p className="muted">이름 또는 이메일로 지원 대상을 검색하세요.</p>
        )}
      </section>}

      {props.selectedResult ? (
        <section className="admin-support-workbench__panel" aria-labelledby="support-grant-title">
          <h2 id="support-grant-title" className="h3 editorial">지원 접근 권한 발급</h2>
          <p className="small muted">
            대상: {props.selectedResult.displayName} · {props.selectedResult.maskedEmail}
          </p>
          <div className="admin-support-workbench__presets" aria-label="지원 사유 프리셋">
            {SUPPORT_REASON_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                className="btn btn-quiet btn-sm"
                onClick={() => props.onReasonChange(preset)}
              >
                {preset}
              </button>
            ))}
          </div>
          {!props.canCreateGrant ? <p className="muted">현재 역할은 지원 접근 권한을 발급할 수 없습니다.</p> : null}
          {props.selectedResult.grantBlockedReason ? <p className="muted">{props.selectedResult.grantBlockedReason}</p> : null}
          <label className="field-group">
            <span className="label">사유</span>
            <input className="input" value={props.reason} onChange={(event) => props.onReasonChange(event.currentTarget.value)} />
          </label>
          <label className="field-group">
            <span className="label">만료 시각</span>
            <input
              className="input"
              type="datetime-local"
              value={props.expiresAt}
              onChange={(event) => props.onExpiresAtChange(event.currentTarget.value)}
            />
          </label>
          <SupportRiskSummaryView summary={riskSummary} />
          <button type="button" className="btn btn-primary btn-sm" disabled={createDisabled} onClick={() => void props.onCreateGrant()}>
            발급
          </button>
        </section>
      ) : null}

      <section className="admin-support-workbench__panel" aria-labelledby="support-ledger-title">
        <h2 id="support-ledger-title" className="h3 editorial">권한 발급 이력</h2>
        {props.ledgerFailed ? <p role="alert">권한 이력을 불러오지 못했습니다. <button className="btn" onClick={props.retryLedger}>다시 시도</button></p> : props.ledger.length > 0 ? (
          <div className="admin-support-workbench__ledger">
            {props.ledger.map((item) => {
              const expired = !(Date.parse(item.expiresAt) > now);
              const active = item.status === "ACTIVE" && !item.revokedAt && !expired;
              const status = item.revokedAt || item.status === "REVOKED" ? "취소됨" : expired || item.status === "EXPIRED" ? "만료" : active ? "사용 중" : "상태 확인 필요";
              return (
              <article key={item.grantId} className="admin-support-workbench__ledger-row">
                <div>
                  <p>{item.clubName} · {item.granteeDisplayName}</p>
                  <p className="small muted">{item.granteeMaskedEmail} · {status} · {item.reason}</p>
                  <p className="small muted">만료 시각 {new Date(item.expiresAt).toLocaleString("ko-KR")}</p>
                </div>
                {props.canCreateGrant && active && (pendingRevoke === item.grantId ? (
                  <div className="nr-admin-check">
                    <p>{item.granteeDisplayName}님의 {item.clubName} 지원 권한을 지금 종료할까요?</p>
                    <div className="nr-club-controls">
                      <button className="btn" disabled={props.busy} onClick={() => setPendingRevoke(null)}>돌아가기</button>
                      <button className="btn btn-primary" disabled={props.busy} onClick={() => {
                        setPendingRevoke(null);
                        void props.onRevokeGrant(item.grantId);
                      }}>권한 취소 확정</button>
                    </div>
                  </div>
                ) : (
                  <button type="button" className="btn btn-ghost btn-sm" disabled={props.busy} onClick={() => setPendingRevoke(item.grantId)}>
                    권한 취소
                  </button>
                ))}
              </article>
            );})}
          </div>
        ) : (
          <p className="muted">권한 발급 이력이 없습니다.</p>
        )}
      </section>
    </section>
  );
}

function SupportRiskSummaryView({ summary }: { summary: SupportGrantRiskSummary }) {
  return (
    <section className="admin-support-risk" aria-labelledby="support-risk-title">
      <div className="admin-support-risk__header">
        <h3 id="support-risk-title" className="h3 editorial">
          지원 접근 검토
        </h3>
        <span className={supportRiskBadgeClass(summary.status)}>{summary.primaryMessage}</span>
      </div>
      <dl className="admin-support-risk__items">
        {summary.items.map((item) => (
          <div key={item.id}>
            <dt>
              {item.label}
              <span className={supportRiskItemClass(item.state)}>{supportRiskItemLabel(item.state)}</span>
            </dt>
            <dd>{item.detail}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function supportRiskBadgeClass(status: SupportGrantRiskSummary["status"]) {
  if (status === "READY") return "badge badge-ok badge-dot";
  if (status === "WARNING") return "badge badge-warn badge-dot";
  return "badge badge-danger badge-dot";
}

function supportRiskItemClass(state: SupportGrantRiskItemState) {
  if (state === "PASS") return "badge badge-ok badge-dot";
  if (state === "WARNING") return "badge badge-warn badge-dot";
  return "badge badge-danger badge-dot";
}

function supportRiskItemLabel(state: SupportGrantRiskItemState) {
  if (state === "PASS") return "확인";
  if (state === "WARNING") return "검토";
  return "차단";
}
