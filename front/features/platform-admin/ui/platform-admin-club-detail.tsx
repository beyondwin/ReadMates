import { useState } from "react";
import { ReaderIcon } from "@readmates/design-system";
import type { PlatformAdminClubRegistryItem } from "./platform-admin-club-registry";
import type { UpdatePlatformAdminClubRequest } from "../model/platform-admin-domain-types";

type Props = {
  club: PlatformAdminClubRegistryItem | null;
  onUpdateClub?: (clubId: string, request: UpdatePlatformAdminClubRequest) => Promise<PlatformAdminClubRegistryItem>;
};

export function PlatformAdminClubDetail({ club, onUpdateClub }: Props) {
  if (!club || !onUpdateClub) return null;
  return <ClubEditor key={club.clubId} club={club} onSave={onUpdateClub} />;
}

function ClubEditor({ club, onSave }: {
  club: PlatformAdminClubRegistryItem;
  onSave: NonNullable<Props["onUpdateClub"]>;
}) {
  const [changes, setChanges] = useState<UpdatePlatformAdminClubRequest>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirm, setConfirm] = useState<"PRIVATE" | "PUBLIC" | null>(null);
  const fields = { name: "클럽 이름", tagline: "한 줄 소개", about: "클럽 소개" } as const;
  const keys = Object.keys(fields) as Array<keyof typeof fields>;
  const dirty = keys.some(key => changes[key] !== undefined && changes[key] !== club[key]);
  const valid = keys.every(key => (changes[key] ?? club[key]).trim());
  const next = club.publicVisibility === "PUBLIC" ? "PRIVATE" : "PUBLIC";
  const blocked = next === "PUBLIC" && (club.status === "SUSPENDED" || club.status === "ARCHIVED" ||
    (club.status === "SETUP_REQUIRED" && club.firstHostOnboardingState !== "ASSIGNED"));

  async function save(patch: UpdatePlatformAdminClubRequest) {
    if (busy || !valid) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const saved = await onSave(club.clubId, patch);
      setChanges({});
      setConfirm(null);
      setNotice(patch.publicVisibility ? (saved.publicVisibility === "PUBLIC" ? "클럽을 공개했습니다." : "클럽을 비공개로 바꿨습니다.") : "클럽 소개를 저장했습니다.");
    } catch {
      setError("변경을 저장하지 못했습니다. 입력 내용과 권한을 확인한 뒤 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="nr-club-editor">
      <summary><ReaderIcon name="pen" size={18} /> 소개와 공개 설정</summary>
      <form onSubmit={event => { event.preventDefault(); if (dirty) void save(changes); }}>
        {keys.map(key => {
          const Field = key === "about" ? "textarea" : "input";
          return <label key={key}>{fields[key]}
            <Field required className="input" disabled={busy} value={changes[key] ?? club[key]}
              onChange={event => {
                setChanges({...changes, [key]: event.currentTarget.value});
                setConfirm(null);
                setNotice("");
                setError("");
              }} />
          </label>;
        })}
        <div className="nr-club-controls">
          {((changes.name ?? club.name).trim() !== club.name || (changes.tagline ?? club.tagline).trim() !== club.tagline) &&
            <p>이름이나 한 줄 소개를 바꾸면 홈 목록에서 내려갑니다. 호스트가 새 소개에 다시 동의해야 목록에 표시됩니다.</p>}
          <button className="btn btn-primary" disabled={busy || !dirty || !valid}>소개 저장</button>
          {dirty && <button type="button" className="btn" disabled={busy} onClick={() => {setChanges({}); setError("");}}>변경 취소</button>}
        </div>
      </form>
      <h3>클럽 공개 범위</h3>
      {blocked ? <p>정지·보관 상태이거나 첫 호스트가 정해지지 않은 클럽은 공개할 수 없습니다.</p> :
        dirty || !valid ? <p>소개를 먼저 저장해 주세요.</p> :
        confirm !== next ? <button className="btn" type="button" disabled={busy}
          onClick={() => {setConfirm(next); setNotice(""); setError("");}}>{next === "PUBLIC" ? "공개로 변경" : "비공개로 변경"}</button> :
        <div className="nr-admin-check">
          <strong>{club.name} · {next === "PUBLIC" ? "클럽을 공개할까요?" : "클럽을 비공개로 바꿀까요?"}</strong>
          <p>{next === "PUBLIC" ? "로그인하지 않은 사람도 클럽 소개와 게시된 공개 기록을 볼 수 있습니다. 홈 목록에는 호스트가 동의한 소개만 표시됩니다." : "공개 사이트에서 이 클럽을 볼 수 없게 됩니다."} 모임별 공개 설정은 유지됩니다.</p>
          <div className="nr-club-controls">
            <button type="button" className="btn" disabled={busy} onClick={() => setConfirm(null)}>취소</button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save({publicVisibility:next})}>{next === "PUBLIC" ? "클럽 공개 확정" : "비공개 확정"}</button>
          </div>
        </div>}
      {error && <p role="alert">{error}</p>}
      <p role="status">{busy ? "저장 중" : notice}</p>
    </details>
  );
}
