import { useId, type CSSProperties } from "react";
import type { SessionState } from "@/shared/model/readmates-types";
import {
  sessionExposureCopy,
  type PublicSiteVisibility,
  type SessionAccessScope,
} from "@/features/host/model/session-exposure-model";

export function SessionExposureControls({
  state,
  accessScope,
  siteVisibility,
  onAccessScopeChange,
  onSiteVisibilityChange,
  disabled = false,
}: {
  state: SessionState;
  accessScope: SessionAccessScope;
  siteVisibility: PublicSiteVisibility;
  onAccessScopeChange: (accessScope: SessionAccessScope) => void;
  onSiteVisibilityChange: (siteVisibility: PublicSiteVisibility) => void;
  disabled?: boolean;
}) {
  const accessHint = useId();
  const siteHint = useId();
  const canPlaceOnPublicSite = state === "CLOSED" || state === "PUBLISHED";

  const choices: SessionAccessScope[] = canPlaceOnPublicSite
    ? ["HOST_ONLY", "MEMBER_ONLY", "GUEST_READABLE"]
    : ["HOST_ONLY", "GUEST_READABLE"];

  return (
    <div className="stack" style={{ "--stack": "10px" } as CSSProperties}>
      <fieldset aria-describedby={accessHint} style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="field-label">{canPlaceOnPublicSite ? "기록 열람 범위" : "게스트 접근"}</legend>
        <div className="row" style={{ gap: 12, flexWrap: "wrap" }}>
          {choices.map((value) => (
            <label className="small" key={value}>
              <input
                type="radio"
                name="session-access-scope"
                checked={accessScope === value}
                disabled={disabled}
                onChange={() => onAccessScopeChange(value)}
              />{" "}
              {sessionExposureCopy(value, siteVisibility).accessLabel}
            </label>
          ))}
        </div>
        <p className="small" id={accessHint}>
          {accessScope === "HOST_ONLY"
            ? "게스트 앱에서는 보이지 않아요."
            : accessScope === "MEMBER_ONLY" ? "이 클럽의 정식 멤버와 호스트만 읽을 수 있어요. 승인 대기 중에는 보이지 않아요."
            : "공개 클럽에서는 로그인하지 않은 게스트도 앱에서 읽을 수 있어요."}
        </p>
      </fieldset>
      {canPlaceOnPublicSite ? (
        <div>
          <label className="small">
            <input
              type="checkbox"
              aria-describedby={siteHint}
              checked={accessScope === "GUEST_READABLE" && siteVisibility === "PUBLIC_RECORD"}
              disabled={disabled || accessScope !== "GUEST_READABLE"}
              onChange={(event) => onSiteVisibilityChange(event.target.checked ? "PUBLIC_RECORD" : "HIDDEN")}
            />{" "}
            공개 기록에 게시
          </label>
          <p className="small" id={siteHint}>
            {accessScope !== "GUEST_READABLE"
              ? "게스트 공개를 선택하면 사이트 게시 여부를 정할 수 있어요."
              : siteVisibility !== "PUBLIC_RECORD" ? "공개 사이트의 기록 목록에는 표시되지 않아요."
              : state === "CLOSED" ? "발행하면 공개 클럽의 사이트 기록 목록에도 표시됩니다."
              : "반영하면 공개 클럽의 사이트 기록 목록에도 표시됩니다."}
          </p>
        </div>
      ) : null}
    </div>
  );
}
