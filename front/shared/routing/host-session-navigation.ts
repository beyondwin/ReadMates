export type CurrentSessionNavigationStatus = "ready" | "loading" | "error" | "retrying";

export function hostSessionNavigation(status: CurrentSessionNavigationStatus, sessionId?: string | null) {
  const ledger = "/app/host/sessions";
  const current = status === "ready" && sessionId;
  const create = ledger + "/new";

  // Keep the ledger reachable while the current session is unknown or absent.
  return {
    sessionHref: status !== "ready" ? null : current ? ledger : create,
    recordsHref: current ? ledger + "/" + current + "/closing" : ledger,
    isSession: (pathname: string) =>
      (Boolean(current) && pathname === ledger) ||
      pathname === create ||
      /^\/app\/host\/sessions\/[^/]+\/edit$/.test(pathname),
    isRecords: (pathname: string) =>
      (!current && pathname === ledger) ||
      /^\/app\/host\/sessions\/[^/]+\/(?:closing|feedback-document)$/.test(pathname),
  };
}
