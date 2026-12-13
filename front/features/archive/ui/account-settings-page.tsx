import { Link } from "./archive-link";
import type { MyPageProfile } from "@/features/archive/model/archive-model";
import { DangerZone } from "./my-page/danger-zone";
import {
  AccountInformation,
  MembershipIdentity,
} from "./my-page/account-settings-sections";

export type AccountSettingsPageProps = {
  data: MyPageProfile;
  onLeaveMembership: () => Promise<void>;
};

export function AccountSettingsPage({
  data,
  onLeaveMembership,
}: AccountSettingsPageProps) {
  return (
    <main className="rm-account-settings-page">
      <header className="rm-account-settings-page__header">
        <h1>계정 설정</h1>
        <p>현재 계정과 현재 클럽의 멤버십 정보를 확인합니다.</p>
      </header>
      <div className="rm-account-settings-page__content">
        <nav className="nr-settings-menu" aria-label="내 프로필">
          {data.membershipStatus==="ACTIVE" && <Link to="/app/me?edit=profile">이름과 독자 초상 <span>프로필 편집 →</span></Link>}
          <Link to="/app/notifications/settings">알림 설정 <span>→</span></Link>
        </nav>
        <AccountInformation data={data} />
        <MembershipIdentity data={data} />
        <div className="rm-account-settings-page__boundary">
          <DangerZone onLeaveMembership={onLeaveMembership} />
        </div>
      </div>
    </main>
  );
}
