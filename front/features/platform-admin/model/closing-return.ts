import { closingSessionId } from "./platform-admin-club-operations-model";
import {
  isOperationCaseId,
  parseAdminOperationsSearch,
  serializeAdminOperationsSearch,
  type AdminOperationsSearchState,
} from "./platform-admin-operations-model";

export type ClosingReturnState = { closingReturn: { clubId: string; sessionId: string; search: string } };

export function closingReturnState(clubId: string, sessionId: string, search: AdminOperationsSearchState): ClosingReturnState {
  return { closingReturn: { clubId, sessionId, search: serializeAdminOperationsSearch(search).toString() } };
}

// Session numbers repeat across clubs, so both IDs must match the open page.
// Only queue parameters are kept. The caller owns the path.
export function closingReturnSearch(state: unknown, clubId: string, sessionId: string | null): string | null {
  const origin = (state as Partial<ClosingReturnState> | null | undefined)?.closingReturn;
  if (!origin || !closingSessionId(sessionId) || origin.clubId !== clubId || origin.sessionId !== sessionId) return null;
  if (typeof origin.search !== "string") return null;
  const search = parseAdminOperationsSearch(new URLSearchParams(origin.search));
  return isOperationCaseId(search.caseId) ? serializeAdminOperationsSearch(search).toString() : null;
}
