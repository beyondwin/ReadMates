import { LogoutButton } from "@/features/auth/route/logout-button";
import { AccountSettingsRoute } from "@/features/archive/route/account-settings-route";

export default function AccountSettingsRoutePage() {
  return <AccountSettingsRoute logout={<LogoutButton className="nr-settings-logout" />} />;
}
