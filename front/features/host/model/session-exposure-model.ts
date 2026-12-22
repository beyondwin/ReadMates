import type { SessionState } from "@/shared/model/readmates-types";

export type SessionAccessScope = "HOST_ONLY" | "MEMBER_ONLY" | "GUEST_READABLE";
export type PublicSiteVisibility = "HIDDEN" | "PUBLIC_RECORD";
export type CompatibilitySessionVisibility = "HOST_ONLY" | "MEMBER_ONLY" | "MEMBER" | "PUBLIC";

export type SessionExposure = {
  accessScope: SessionAccessScope;
  siteVisibility: PublicSiteVisibility;
};

export const compatibilityExposureLabel = {
  HOST_ONLY: "호스트 전용",
  MEMBER_ONLY: "정식 멤버만",
  MEMBER: "게스트 공개",
  PUBLIC: "게스트 공개 · 공개 기록에 게시",
} as const satisfies Record<CompatibilitySessionVisibility, string>;

export function sessionExposureCopy(
  accessScope: SessionAccessScope,
  siteVisibility: PublicSiteVisibility,
) {
  return {
    accessLabel: accessScope === "GUEST_READABLE" ? "게스트 공개" : compatibilityExposureLabel[accessScope],
    siteLabel: siteVisibility === "PUBLIC_RECORD" ? "공개 기록에 게시" : "공개 기록에 게시 안 함",
  };
}

export function sessionExposureFromCompatibility(
  state: SessionState,
  visibility: CompatibilitySessionVisibility,
): SessionExposure {
  const accessScope: SessionAccessScope = visibility === "MEMBER" || visibility === "PUBLIC" ? "GUEST_READABLE" : visibility;
  return {
    accessScope,
    siteVisibility: accessScope === "GUEST_READABLE"
      && visibility === "PUBLIC"
      && (state === "CLOSED" || state === "PUBLISHED")
      ? "PUBLIC_RECORD"
      : "HIDDEN",
  };
}

export function resolvedSessionExposure(input: {
  state: SessionState;
  visibility: CompatibilitySessionVisibility;
  accessScope?: SessionAccessScope;
  siteVisibility?: PublicSiteVisibility;
}): SessionExposure {
  const compatibility = sessionExposureFromCompatibility(input.state, input.visibility);
  const canonical = input.accessScope !== undefined && input.siteVisibility !== undefined
    ? { accessScope: input.accessScope, siteVisibility: input.siteVisibility }
    : compatibility;
  return {
    accessScope: canonical.accessScope,
    siteVisibility: canonical.accessScope === "GUEST_READABLE"
      && (input.state === "CLOSED" || input.state === "PUBLISHED")
      ? canonical.siteVisibility
      : "HIDDEN",
  };
}

export function compatibilityVisibilityForExposure(
  accessScope: SessionAccessScope,
  siteVisibility: PublicSiteVisibility,
): CompatibilitySessionVisibility {
  if (accessScope !== "GUEST_READABLE") return accessScope;
  return siteVisibility === "PUBLIC_RECORD" ? "PUBLIC" : "MEMBER";
}

export function buildSessionAccessScopeRequest(accessScope: SessionAccessScope) {
  return { accessScope };
}

export function buildSessionPublicationRequest(
  publicSummary: string,
  siteVisibility: PublicSiteVisibility,
) {
  return { publicSummary, siteVisibility };
}
