import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import { accountMembershipLabel } from "@/features/auth/model/account-menu-model";
import {
  AccountMenu,
  type AccountMenuLinkComponent,
} from "@/features/auth/ui/account-menu";
import { LogoutButton } from "@/features/auth/route/logout-button";

export type AccountMenuControllerProps = {
  auth: AuthMeResponse;
  mobileLabel?: string;
  appBasePath: string;
  LinkComponent: AccountMenuLinkComponent;
  onLoggedOut: () => void;
};

function scopedAccountPath(appBasePath: string, suffix: "/notifications" | "/me/settings") {
  return appBasePath ? `${appBasePath}${suffix}` : `/app${suffix}`;
}

export function AccountMenuController({
  auth,
  mobileLabel,
  appBasePath,
  LinkComponent,
  onLoggedOut,
}: AccountMenuControllerProps) {
  const current = auth.currentMembership ?? auth;
  const memberName = auth.displayName?.trim() || current.displayName?.trim() || auth.accountName?.trim() || "내 계정";

  return (
    <AccountMenu
      memberName={memberName}
      browseOnly={!current.membershipStatus}
      mobileLabel={mobileLabel}
      avatarKey={current.avatarKey}
      membershipLabel={current.role === "HOST" && current.membershipStatus === "ACTIVE"
        ? "클럽 호스트"
        : accountMembershipLabel(current.membershipStatus)}
      notificationsHref={scopedAccountPath(appBasePath, "/notifications")}
      settingsHref={scopedAccountPath(appBasePath, "/me/settings")}
      LinkComponent={LinkComponent}
      LogoutControl={
        <LogoutButton className="rm-account-menu__logout" onLoggedOut={onLoggedOut}>
          로그아웃
        </LogoutButton>
      }
    />
  );
}
