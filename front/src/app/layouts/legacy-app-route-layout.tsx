import { useState } from "react";
import { useAuth } from "@/src/app/auth-state";
import { WorkspaceResumeBoundary } from "@/src/app/workspace-resume-boundary";
import { AppRouteLayout } from "./app-route-layout";

/** Shell for `/app/` screens without a club address. Render it only inside RequireHost or RequireMemberApp. */
export function LegacyAppRouteLayout() {
  const state = useAuth();
  // A refresh can replace the account in place, but the open page still belongs to the one that entered it.
  const [entryAuth] = useState(() => (state.status === "ready" ? state.auth : null));
  if (!entryAuth) return null;

  return (
    <WorkspaceResumeBoundary expected={entryAuth} scope={{ kind: "legacy" }}>
      <AppRouteLayout />
    </WorkspaceResumeBoundary>
  );
}
