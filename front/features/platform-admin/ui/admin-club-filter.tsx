import { useContext } from "react";
import { AdminClubNames } from "./admin-club-names";

export function AdminClubFilter({ clubId, onChange, disabled, label = "처리할 클럽" }: {
  clubId?: string | null;
  onChange: (value: string) => void;
  disabled?: boolean;
  label?: string;
}) {
  const clubs = useContext(AdminClubNames);
  return <label className="nr-admin-scope">
    <span>{label}</span>
    <select className="input" value={clubId ?? ""} disabled={disabled} onChange={e => onChange(e.currentTarget.value)}>
      <option value="">전체 클럽</option>
      {clubId && !clubs.has(clubId) && <option value={clubId}>클럽 확인 필요</option>}
      {Array.from(clubs, ([id, name]) => <option key={id} value={id}>{name}</option>)}
    </select>
  </label>;
}
