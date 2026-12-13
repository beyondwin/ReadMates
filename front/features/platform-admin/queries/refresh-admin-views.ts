import type { QueryClient } from "@tanstack/react-query";
import { platformAdminAuditKeys } from "./platform-admin-audit-queries";
import { platformAdminClubOperationsKeys } from "./platform-admin-club-operations-queries";
import { adminOperationsKeys } from "./platform-admin-operations-queries";

// Invalidate linked views after a successful action. Inactive tabs refresh when reopened.
export function refreshAdminViews(client: QueryClient) {
  for (const queryKey of [
    platformAdminAuditKeys.all, platformAdminClubOperationsKeys.all, adminOperationsKeys.lists(),
    ["platform-admin", "support-grants"], ["platform-admin", "clubs"], ["platform-admin", "analytics"],
  ]) {
    void client.invalidateQueries({queryKey});
  }
}
