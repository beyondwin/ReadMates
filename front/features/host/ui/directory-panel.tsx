import { useState } from "react";
import { HostConfirmation } from "./host-confirmation";
import "./directory-panel.css";

type Props = {
  entry: { name: string; slug: string; tagline: string };
  listed: boolean;
  eligible: boolean;
  saving: boolean;
  failed: boolean;
  saved: boolean;
  onConfirm: () => void;
};
export function DirectoryPanel({ entry, listed, eligible, saving, failed, saved, onConfirm }: Props) {
  const [review, setReview] = useState(false);
  const action = listed ? "공개 동의 철회" : "목록 공개에 동의";
  return (
    <>
      <p role="status">
        {saved && "저장했어요. "}
        {listed
          ? eligible
            ? "ReadMates 홈에 소개 중이에요."
            : "공개에 동의했지만 클럽이 비공개라 목록에 보이지 않아요."
          : eligible
            ? "ReadMates 홈에 소개하지 않고 있어요."
            : "클럽이 공개 상태일 때 목록에 소개할 수 있어요."}
      </p>
      {failed && <p role="alert">변경을 확인하지 못했어요. 현재 상태와 소개를 다시 확인해 주세요.</p>}
      {(eligible || listed) && (
        <div>
          <button className="btn" disabled={saving} onClick={() => setReview(true)}>
            {saving ? "저장 중…" : listed ? "목록에서 내리기" : "소개 미리 보기"}
          </button>
        </div>
      )}
      {review && (
        <HostConfirmation
          target="ReadMates 홈"
          title="클럽 소개 공개"
          impact={
            (listed
              ? "홈 목록에서 이 소개를 내립니다."
              : "누구나 홈에서 이 소개를 보고 클럽 페이지를 열 수 있어요.") +
            " 클럽 주소와 초대 방식, 기록 공개 범위는 그대로예요."
          }
          confirmLabel={action}
          onCancel={() => setReview(false)}
          onConfirm={() => {
            setReview(false);
            onConfirm();
          }}
        >
          <section className="nr-intro-proof">
            <strong>{entry.name}</strong>
            <p>{entry.tagline}</p>
            <small>/clubs/{entry.slug}/about</small>
          </section>
        </HostConfirmation>
      )}
    </>
  );
}
