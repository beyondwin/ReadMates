import type { AdminNotificationReplayOutcome } from "../model/platform-admin-notifications-model";

export type ReplayReceiptProps = {
  result?: AdminNotificationReplayOutcome;
  auditHref: string;
  failed: boolean;
  fetching: boolean;
  refresh: () => void;
  close: () => void;
};

function Outcome({ result }: { result: AdminNotificationReplayOutcome }) {
  const counts = [
    ["발송 대기", result.pending],
    ["발송 중", result.sending],
    ["발송 완료", result.sent],
    ["재시도 대기", result.failed],
    ["재시도 중단", result.dead],
    ["발송 생략", result.skipped],
    ["미확인", result.unknown],
  ] as const;
  return (
    <>
      <p className="small muted">
        {new Date(result.confirmedAt).toLocaleString("ko-KR")} · 접수 {result.replayedCount}건
        {result.skippedCount > 0 && ` · 확정 시 제외 ${result.skippedCount}건`}
      </p>
      {result.replayedCount === 0 && <p>대상 상태가 달라져 다시 보낸 메일이 없습니다.</p>}
      <dl className="nr-replay-counts">
        {counts.map(
          ([label, count]) =>
            count > 0 && (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{count}건</dd>
              </div>
            ),
        )}
      </dl>
      {result.pending + result.sending + result.failed > 0 && (
        <p className="small muted">처음 1분간 발송 상태를 자동으로 확인합니다. 이후에는 결과를 다시 확인해 주세요.</p>
      )}
      {result.dead > 0 && <p>전달 이력에서 실패 원인을 확인한 뒤 대상을 다시 검토하세요.</p>}
      {result.skipped > 0 && <p>수신 조건이나 원문이 달라져 생략한 메일은 다시 보내지 않습니다.</p>}
      {result.unknown > 0 && <p>다른 요청으로 넘어갔거나 이 요청과 연결할 수 없는 메일이 있습니다.</p>}
      {result.sent > 0 && (
        <p className="small muted">발송 완료는 메일 서비스 기준입니다. 수신함 도착 여부는 확인할 수 없습니다.</p>
      )}
    </>
  );
}

export function ReplayReceipt({ result, failed, fetching, refresh, close, auditHref }: ReplayReceiptProps) {
  return (
    <div className="nr-replay-receipt">
      <div role="status" aria-live="polite">
        {failed ? (
          <p>재처리 결과를 확인하지 못했습니다. 다시 요청하기 전에 접수 여부를 조회하세요.</p>
        ) : result ? (
          <Outcome result={result} />
        ) : (
          <p>접수 여부와 발송 상태를 확인하고 있습니다.</p>
        )}
      </div>
      <div className="admin-notifications__actions">
        <button type="button" className="btn btn-quiet btn-sm" onClick={close}>
          결과 닫기
        </button>
        <button type="button" className="btn btn-primary btn-sm" disabled={fetching} onClick={refresh}>
          결과 다시 확인
        </button>
      </div>
      <a className="nr-mail-audit" href={auditHref}>
        알림 감사 기록 보기
      </a>
    </div>
  );
}
