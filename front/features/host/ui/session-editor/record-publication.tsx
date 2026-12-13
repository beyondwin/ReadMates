import { useState } from "react";
import { HostConfirmation } from "../host-confirmation";
import type { SessionRecordDraftSnapshot } from "./session-record-draft-panel";

type Manuscript = Pick<SessionRecordDraftSnapshot, "publicationSummary" | "highlights" | "oneLineReviews">;

export function RecordManuscript({ snapshot }: { snapshot: Manuscript }) {
  return <article className="nr-manuscript">
    <p>{snapshot.publicationSummary}</p>
    {([["하이라이트", snapshot.highlights], ["한줄평", snapshot.oneLineReviews]] as const).map(([title, entries]) =>
      entries.length > 0 && <section key={title}>
        <h4>{title}</h4>
        {entries.map((entry, index) => <blockquote key={index}>
          {entry.text}<footer>{entry.authorDisplayName}</footer>
        </blockquote>)}
      </section>
    )}
  </article>;
}

export function RecordPublication({ snapshot, published, pending, publicHref, onEdit, onPublish }: {
  snapshot: SessionRecordDraftSnapshot;
  published: boolean;
  pending: boolean;
  publicHref?: string;
  onEdit: () => void;
  onPublish: () => void;
}) {
  const [reviewing, setReviewing] = useState(false);
  const site = snapshot.visibility === "PUBLIC";
  const guest = site || snapshot.visibility === "MEMBER";
  if (!guest || !snapshot.publicationSummary.trim()) {
    return <p className="small">게스트 공개를 선택하고 요약이 있는 기록을 반영한 뒤 게시할 수 있습니다.</p>;
  }
  const scope = site ? "게스트 앱과 공개 사이트" : "게스트 앱만 허용";
  return <section aria-label="기록 게시 범위" className="nr-publication">
    <div className="eyebrow">{published ? "현재 게시 범위" : "게시 전 확인"}</div>
    <h3>{scope}</h3>
    <p>{site ? "공개 클럽의 기록은 로그인 없이 읽을 수 있습니다." : "공개 사이트에는 표시되지 않습니다."}
      {" "}피드백 문서는 공개 대상에서 제외됩니다.</p>
    {published ? <>
      {site && <p>사이트에서만 내리려면 기록 편집에서 ‘공개 기록에 게시’를 해제하고 새 버전으로 반영하세요.</p>}
      <div className="row">
        {site && publicHref && <a className="btn btn-quiet btn-sm" href={publicHref}>공개 기록 확인</a>}
        <button type="button" className="btn btn-primary btn-sm" onClick={onEdit}>게시 범위 변경</button>
      </div>
    </> : <>
      <button type="button" className="btn btn-primary" disabled={pending} onClick={() => setReviewing(true)}>
        {pending ? "게시 중" : "게시 전 미리보기"}
      </button>
      {reviewing && <HostConfirmation target={scope} title="이 원고를 게시할까요?"
        impact="작성자 이름과 인용문을 확인하세요. 작업 중인 초안과 피드백 문서는 포함되지 않습니다. 알림은 별도로 보냅니다."
        confirmLabel={site ? "게스트 앱과 공개 사이트에 게시" : "게스트 앱에만 게시"}
        onCancel={() => setReviewing(false)}
        onConfirm={() => { setReviewing(false); onPublish(); }}>
        <RecordManuscript snapshot={snapshot} />
      </HostConfirmation>}
    </>}
  </section>;
}
