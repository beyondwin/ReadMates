import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import { authMePath } from "@/shared/auth/member-app-loader";

export { holdWorkspaceWrites, rejectHeldWorkspaceWrites } from "@/shared/api/client";

export type ResumeScope =
  | { kind: "admin" }
  | { kind: "club"; clubSlug: string }
  /** Member and host screens under `/app/`, which have no club in their address. */
  | { kind: "legacy" };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value !== "";
}

function incompleteResponse() {
  return new Error("Workspace access check returned an incomplete response");
}

function hasSameMembership(expected: AuthMeResponse, current: Record<string, unknown>) {
  const { clubId, membershipId, membershipStatus, approvalState, role } = current;
  const membership = [clubId, membershipId, membershipStatus, role];
  const complete = membership.every(isText) || membership.every((value) => value === null);
  if (!complete || !isText(approvalState)) {
    throw incompleteResponse();
  }

  return clubId === expected.clubId
    && membershipId === expected.membershipId
    && membershipStatus === expected.membershipStatus
    && approvalState === expected.approvalState
    && role === expected.role;
}

function hasSameAdminAccess(expected: AuthMeResponse, current: Record<string, unknown>) {
  const { platformAdmin } = current;
  if (platformAdmin === null) {
    return expected.platformAdmin == null;
  }
  if (!isRecord(platformAdmin) || !isText(platformAdmin.userId) || !isText(platformAdmin.role)) {
    throw incompleteResponse();
  }

  return platformAdmin.userId === expected.platformAdmin?.userId
    && platformAdmin.role === expected.platformAdmin?.role;
}

/**
 * Compares the access a page was opened with against the current session (ADR-0131).
 * Rejects when the answer is unknown. Uses fetch directly because readmatesFetchResponse redirects to login on 401.
 */
export async function checkWorkspaceAccess(
  expected: AuthMeResponse,
  scope: ResumeScope,
  signal: AbortSignal,
): Promise<"same" | "changed" | "signed-out"> {
  if (scope.kind === "club" && !scope.clubSlug) {
    throw new Error("Workspace access check requires a club slug");
  }

  const path = authMePath(scope.kind === "club" ? scope.clubSlug : undefined);
  const response = await fetch(`/api/bff${path}`, { cache: "no-store", signal });
  if (response.status !== 200) {
    throw new Error(`Workspace access check failed with status ${response.status}`);
  }

  const current: unknown = await response.json();
  signal.throwIfAborted();

  if (!isRecord(current)) {
    throw incompleteResponse();
  }
  if (current.authenticated === false) {
    return "signed-out";
  }
  if (current.authenticated !== true || !isText(current.userId)) {
    throw incompleteResponse();
  }

  const sameAccess = scope.kind === "admin"
    ? hasSameAdminAccess(expected, current)
    : hasSameMembership(expected, current);
  return sameAccess && current.userId === expected.userId ? "same" : "changed";
}
