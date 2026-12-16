import type { PrivateDraft } from "../model/question-draft-state";
import "./question-draft-notice.css";

function Manuscript({ rows }: { rows: PrivateDraft["inputs"] }) {
  return rows.some(row => row.text.trim()) ? <ol>{rows.map((row, index) =>
    row.text.trim() ? <li key={row.clientId} value={index + 1}>{row.text}</li> : null,
  )}</ol> : <p>남아 있는 질문이 없어요.</p>;
}

export function QuestionDraftNotice({ draft }: { draft: PrivateDraft }) {
  const { phase, published, remote, inputs } = draft;
  const message = {
    loading: "쓰던 질문을 확인하고 있어요.",
    unavailable: "쓰던 질문을 확인하지 못했어요. 연결을 확인하고 다시 시도해 주세요.",
    expired: "로그인 시간이 끝났어요. 작성한 글을 복사한 뒤 다시 로그인해 주세요.",
    denied: "이 모임에는 더 이상 글을 남길 수 없어요.",
    ready: "초안은 나만 볼 수 있어요. 모임이 마감되거나 30일 동안 고치지 않으면 지워져요.",
    restored: "쓰던 질문을 불러왔어요.",
    dirty: "작성 중이에요.",
    saving: "나만 볼 수 있게 저장 중…",
    saved: "나만 볼 수 있게 임시 저장했어요.",
    submitting: "질문을 남기고 있어요.",
    submitted: "질문 저장됨",
    discarding: "초안을 지우고 있어요.",
    discarded: "초안을 지웠어요. 등록한 질문은 그대로예요.",
    failed: "저장하지 못했어요. 탭을 닫으면 글이 사라질 수 있어요.",
    conflict: "다른 곳에서 질문을 고쳤어요. 두 글을 확인해 주세요.",
  }[phase];
  const retry = phase === "failed" || phase === "unavailable";
  return (
    <section className="nr-draft-status" data-state={phase} aria-label="비공개 초안">
      <p role={retry || phase === "conflict" ? "alert" : "status"}>{message}</p>
      {retry && <button type="button" onClick={draft.retry}>
        {phase === "unavailable" ? "다시 불러오기" : "초안으로 다시 저장"}
      </button>}
      {phase === "conflict" && remote && (
        <div className="nr-draft-compare">
          <h3>이 창에서 쓴 질문</h3>
          <Manuscript rows={inputs} />
          <h3>{draft.hasDraft && remote !== published ? "다른 곳에서 저장한 초안" : "현재 등록된 질문"}</h3>
          <Manuscript rows={remote} />
          <button type="button" onClick={draft.keepLocal}>이 창의 글을 초안으로 저장</button>
          <button type="button" onClick={draft.chooseRemote}>
            {remote === published && draft.hasDraft ? "초안 지우고 등록한 글 열기" : "다른 곳의 글 열기"}
          </button>
        </div>
      )}
      {draft.hasDraft && phase !== "expired" && !remote && !draft.loading && (
        <>
          {published.some(row => row.text) && <details>
            <summary>등록한 질문과 비교</summary>
            <Manuscript rows={published} />
          </details>}
          <button type="button" disabled={["saving", "discarding", "submitting"].includes(phase)}
            onClick={() => {
              if (window.confirm("쓰던 초안을 지울까요? 등록한 질문은 그대로 남아요.")) void draft.discard();
            }}>초안 지우기</button>
        </>
      )}
    </section>
  );
}
