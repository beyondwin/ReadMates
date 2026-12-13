import type {
  PlatformAdminDomainStatus,
  PlatformAdminWorkbenchDomain,
} from "@/features/platform-admin/model/platform-admin-workbench-model";

type DomainProvisioningPanelProps = {
  domains: PlatformAdminWorkbenchDomain[];
  checkingDomainIds?: ReadonlySet<string>;
  domainCheckErrors?: Record<string, string>;
  canManageDomains: boolean;
  onCheckDomain?: (domainId: string) => void;
};

export function DomainProvisioningPanel({
  domains,
  checkingDomainIds = new Set<string>(),
  domainCheckErrors = {},
  canManageDomains,
  onCheckDomain,
}: DomainProvisioningPanelProps) {
  return (
    <section className="platform-admin-domains" aria-labelledby="platform-admin-domains-title">
      <div className="platform-admin-domains__header">
        <div>
          <p className="eyebrow">접속 주소</p>
          <h3 id="platform-admin-domains-title" className="h4 editorial">
            도메인 연결
          </h3>
        </div>
      </div>
      {domains.length > 0 ? (
        <div className="platform-admin-domain-list">
          {domains.map((domain) => (
            <DomainProvisioningRow
              key={domain.id}
              domain={domain}
              isChecking={checkingDomainIds.has(domain.id)}
              busy={checkingDomainIds.size > 0}
              checkError={domainCheckErrors[domain.id]}
              canManageDomains={canManageDomains}
              onCheckDomain={onCheckDomain}
            />
          ))}
        </div>
      ) : (
        <p className="muted platform-admin-domain-empty">선택한 클럽에 등록된 도메인이 없습니다.</p>
      )}
    </section>
  );
}

function DomainProvisioningRow({
  domain,
  isChecking,
  busy,
  checkError,
  canManageDomains,
  onCheckDomain,
}: {
  domain: PlatformAdminWorkbenchDomain;
  isChecking: boolean;
  busy: boolean;
  checkError?: string;
  canManageDomains: boolean;
  onCheckDomain?: (domainId: string) => void;
}) {
  const canCheck =
    canManageDomains && domain.status !== "ACTIVE" && domain.status !== "DISABLED" && Boolean(onCheckDomain);

  return (
    <article className="surface platform-admin-domain-row">
      <div className="platform-admin-domain-row__main">
        <p className="platform-admin-domain-row__hostname">{domain.hostname}</p>
        <p className="tiny muted">
          {domain.isPrimary ? "대표 주소 · " : ""}
          {domain.kind === "CUSTOM_DOMAIN" ? "사용자 지정 도메인" : "하위 도메인"} ·{" "}
          {domain.desiredState === "ENABLED" ? "연결 요청" : "해제 요청"}
        </p>
        {domain.lastCheckedAt && (
          <p className="tiny muted">최근 확인 {new Date(domain.lastCheckedAt).toLocaleString("ko-KR")}</p>
        )}
      </div>
      <div className="platform-admin-domain-row__status">
        <span className="platform-admin-domain-status">
          {
            {
              ACTIVE: "연결됨",
              REQUESTED: "요청됨",
              ACTION_REQUIRED: "연결 필요",
              PROVISIONING: "연결 중",
              FAILED: "실패",
              DISABLED: "사용 중지",
            }[domain.status]
          }
        </span>
        {domain.errorCode ? <span className="tiny danger">{domain.errorCode}</span> : null}
      </div>
      {domain.status === "ACTION_REQUIRED" ? (
        <p className="platform-admin-domain-row__action">
          Cloudflare Pages에서 도메인을 연결한 뒤 상태를 다시 확인하세요.
        </p>
      ) : (
        <p className="platform-admin-domain-row__action">{domainActionText(domain.status)}</p>
      )}
      {canCheck ? (
        <button
          type="button"
          className="btn btn-ghost btn-sm platform-admin-domain-row__check"
          onClick={() => onCheckDomain?.(domain.id)}
          disabled={busy}
          aria-label={domain.hostname + (isChecking ? " 확인 중" : " 상태 확인")}
        >
          {isChecking ? "확인 중" : "상태 확인"}
        </button>
      ) : null}
      {checkError ? (
        <p role="alert" className="tiny danger platform-admin-domain-row__error">
          {checkError}
        </p>
      ) : null}
    </article>
  );
}

function domainActionText(status: PlatformAdminDomainStatus): string {
  switch (status) {
    case "REQUESTED":
      return "연결 작업을 시작하세요.";
    case "PROVISIONING":
      return "DNS와 인증서 발급 상태를 기다리고 있습니다.";
    case "ACTIVE":
      return "추가 조치 없음";
    case "FAILED":
      return "오류 코드를 확인하고 다시 검증하세요.";
    case "DISABLED":
      return "이 주소로는 클럽에 접속할 수 없습니다.";
    case "ACTION_REQUIRED":
      return "Cloudflare Pages에서 도메인을 연결한 뒤 상태를 다시 확인하세요.";
  }
}
