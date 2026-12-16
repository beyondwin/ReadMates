import { useId, useState } from "react";
import { ReaderIcon } from "@readmates/design-system";
import { clubDisplayName, type MyPageProfile } from "../../model/archive-model";
import { ProfileUpdateFailure } from "../../model/profile-update";
import { normalizeBookClubAvatarKey, type BookClubAvatarKey } from "@/shared/ui/book-club-avatar";
import { Link } from "../archive-link";
import { AvatarPicker } from "./avatar-picker";
import type { SaveProfile } from "./types";
import "./portrait-page.css";

type Props = {
  profile: MyPageProfile;
  onSaveProfile: SaveProfile;
};

export function PortraitPage({ profile, onSaveProfile }: Props) {
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState("");
  const errorId = useId();
  const selected = normalizeBookClubAvatarKey(profile.avatarKey);
  const saving = status === "saving";

  async function choose(avatarKey: BookClubAvatarKey) {
    if (saving || selected === avatarKey) return;
    setError("");
    setStatus("saving");
    try {
      await onSaveProfile({ displayName: profile.displayName, avatarKey });
      setStatus("saved");
    } catch (failure) {
      setStatus("idle");
      setError(failure instanceof ProfileUpdateFailure ? failure.message : "초상을 바꾸지 못했어요. 다시 선택해 주세요.");
    }
  }

  return (
    <main className="nr-portrait">
      <header>
        <small>{clubDisplayName(profile)}</small>
        <h1>내 초상</h1>
      </header>
      <h2>모임에서 보이는 얼굴</h2>
      <AvatarPicker value={selected} onChange={choose} disabled={false} busy={saving} errorId={error ? errorId : undefined} />
      {error && <p id={errorId} role="alert">{error}</p>}
      <footer>
        <Link to="/app/me" replace>내 공간으로 <ReaderIcon name="next" size={22} /></Link>
        <span role="status">{saving ? "저장 중…" : status === "saved" ? "초상을 바꿨어요." : ""}</span>
      </footer>
    </main>
  );
}
