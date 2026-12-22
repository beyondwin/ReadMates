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
  const members = snapshot.visibility === "MEMBER_ONLY";
  if ((!guest && !members) || !snapshot.publicationSummary.trim()) {
    return <p className="small">열람 범위를 정하고 요약이 있는 기록을 반영한 뒤 게시할 수 있습니다.</p>;
  }
  const scope = members ? "정식 멤버만" : site ? "게스트 앱과 공개 사이트" : "게스트 앱만 허용";
  return <section aria-label="기록 게시 범위" className="nr-publication">
    <div className="eyebrow">{published ? "현재 게시 범위" : "게시 전 확인"}</div>
    <h3>{scope}</h3>
    <dl className="nr-publication-scope">
      <div><dt>앱 열람</dt><dd>{members
        ? "정식 멤버는 지금도 앱에서 읽을 수 있어요. 게스트와 승인 대기 계정은 볼 수 없어요."
        : "공개 클럽에서는 게스트도 읽을 수 있어요."}</dd></div>
      <div><dt>공개 사이트</dt><dd>{site
        ? published ? "공개 클럽의 기록에 표시돼요." : "게시하면 공개 클럽의 기록에 표시돼요."
        : "공개 사이트에는 표시되지 않습니다."}</dd></div>
      <div><dt>멤버 알림</dt><dd>게시해도 알림은 발송되지 않아요. 마감 화면에서 별도로 보내세요.</dd></div>
    </dl>
    <p>피드백 문서는 공개 대상에서 제외됩니다.</p>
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
        confirmLabel={members ? "정식 멤버에게만 게시" : site ? "게스트 앱과 공개 사이트에 게시" : "게스트 앱에만 게시"}
        onCancel={() => setReviewing(false)}
        onConfirm={() => { setReviewing(false); onPublish(); }}>
        <RecordManuscript snapshot={snapshot} />
      </HostConfirmation>}
    </>}
  </section>;
}
