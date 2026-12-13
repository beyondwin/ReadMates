import { clubHostname } from "../model/club-hostname";
import { useState } from "react";
import { ReaderIcon } from "@readmates/design-system";
import type { PlatformAdminDomainKind } from "../model/platform-admin-domain-types";

type Props = {
  name: string;
  existing?: readonly string[];
  onRequest: (hostname: string, kind: PlatformAdminDomainKind) => Promise<unknown>;
};

export function AdminDomainRequest({ name, onRequest, existing = [] }: Props) {
  const [hostname, setHostname] = useState("");
  const [kind, setKind] = useState<PlatformAdminDomainKind>("CUSTOM_DOMAIN");
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [requested, setRequested] = useState("");
  const address = clubHostname(hostname);
  const duplicate = address && existing.some((host) => clubHostname(host) === address);

  async function submit() {
    if (busy || !review || !address || duplicate) return;
    setBusy(true);
    try {
      await onRequest(address, kind);
      setRequested(address);
      setHostname("");
    } catch {
      setError("등록 결과를 확인하지 못했습니다. 연결 목록과 주소의 사용 여부를 확인하세요.");
    } finally {
      setReview(false);
      setBusy(false);
    }
  }

  return (
    <details className="nr-club-editor">
      <summary>
        <ReaderIcon name="external" size={18} /> 도메인 추가
      </summary>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (busy || review) return;
          if (!address) {
            setError("프로토콜이나 경로 없이 도메인 이름만 입력하세요.");
            return;
          }
          if (duplicate) {
            setError("이미 등록한 주소입니다. 연결 목록에서 상태를 확인하세요.");
            return;
          }
          setError("");
          setReview(true);
        }}
      >
        <label>
          도메인 이름
          <input
            className="input"
            required
            maxLength={253}
            disabled={review || busy}
            value={hostname}
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => {
              setHostname(e.currentTarget.value);
              setError("");
              setRequested("");
            }}
          />
        </label>
        <label>
          주소 유형
          <select
            className="input"
            disabled={review || busy}
            value={kind}
            onChange={(e) => setKind(e.currentTarget.value as PlatformAdminDomainKind)}
          >
            <option value="CUSTOM_DOMAIN">사용자 지정 도메인</option>
            <option value="SUBDOMAIN">하위 도메인</option>
          </select>
        </label>
        {!review && (
          <div className="nr-club-controls">
            <button className="btn" disabled={!hostname.trim() || busy}>
              주소 검토
            </button>
          </div>
        )}
      </form>
      {review && duplicate && <p role="alert">이미 등록한 주소입니다. 연결 목록에서 상태를 확인하세요.</p>}
      {review && (
        <div className="nr-admin-check">
          <strong>
            {name}에 {address} 연결을 요청할까요?
          </strong>
          <p>기존 대표 주소는 유지됩니다. 등록 후 도메인 연결과 인증서 상태를 확인하세요.</p>
          <div className="nr-club-controls">
            <button className="btn" disabled={busy} onClick={() => setReview(false)}>
              수정
            </button>
            <button className="btn btn-primary" disabled={busy || Boolean(duplicate)} onClick={() => void submit()}>
              연결 요청
            </button>
          </div>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {requested && <p role="status">{requested} 연결을 요청했습니다.</p>}
    </details>
  );
}
