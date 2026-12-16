import type { ReactNode } from "react";
import { ReaderAction } from "@readmates/design-system";
import { clubDisplayName } from "../model/archive-model";
import { readerPortrait } from "@/shared/ui/book-club-avatar";
import { Link } from "./archive-link";
import type { MyPageProfile } from "@/features/archive/model/archive-model";
import { DangerZone } from "./my-page/danger-zone";
import {
  AccountInformation,
  MembershipIdentity,
} from "./my-page/account-settings-sections";

export type AccountSettingsPageProps = {
  data: MyPageProfile;
  logout?: ReactNode;
  onLeaveMembership: () => Promise<void>;
};

export function AccountSettingsPage({
  data,
  onLeaveMembership,
  logout,
}: AccountSettingsPageProps) {
  return (
    <main className="rm-account-settings-page">
      <header className="rm-account-settings-page__header">
        <h1>계정 설정</h1>
        <p className="eyebrow">{clubDisplayName(data)}</p>
      </header>
      <div className="rm-account-settings-page__content">
        <nav className="nr-settings-menu" aria-label="내 프로필">
          <h2>내 프로필</h2>
          {data.membershipStatus==="ACTIVE" && <>
            <Link to="/app/me?edit=profile"><ReaderAction detail={data.displayName} end="pen">클럽에서 쓸 이름</ReaderAction></Link>
            <Link to="/app/me?edit=avatar"><ReaderAction detail={readerPortrait(data.avatarKey).label}>내 초상</ReaderAction></Link>
          </>}
          <a href="#club-membership-heading"><ReaderAction detail={clubDisplayName(data)}>내 클럽</ReaderAction></a>
          <Link to="/app/notifications/settings"><ReaderAction>알림 설정</ReaderAction></Link>
        </nav>
        {logout}
        <details className="nr-account-information">
          <summary>계정 정보 확인</summary>
          <AccountInformation data={data} />
        </details>
        <MembershipIdentity data={data} />
        <div className="rm-account-settings-page__boundary">
          <DangerZone onLeaveMembership={onLeaveMembership} />
        </div>
      </div>
    </main>
  );
}
