import { useEffect, useRef, useState } from "react";
import type { PlatformAdminClubRegistryItem } from "@/features/platform-admin/ui/platform-admin-club-registry";

export type PlatformAdminOnboardingRequest = {
  club: {
    name: string;
    slug: string;
    tagline: string;
    about: string;
  };
  firstHost: {
    email: string;
    name: string;
  };
  domain?: {
    hostname: string;
    kind: "SUBDOMAIN" | "CUSTOM_DOMAIN";
  };
  existingUserConfirmation?: string;
};

export type PlatformAdminOnboardingPreviewResponse = {
  club: {
    slug: string;
    available: boolean;
  };
  firstHost: {
    kind: "EXISTING_USER" | "NEW_USER";
    email: string;
    existingUserId: string | null;
    existingUserName: string | null;
    requiredConfirmation: string | null;
  };
  domain: null | {
    hostname: string;
    available: boolean;
  };
};

export type PlatformAdminOnboardingResultResponse = {
  club: PlatformAdminClubRegistryItem;
  hostOnboarding: {
    kind: "EXISTING_USER_ASSIGNED" | "INVITATION_CREATED";
    email: string;
    userId: string | null;
    invitationId: string | null;
    acceptUrl: string | null;
    emailDelivery: {
      status: "SENT" | "FAILED" | "SKIPPED";
    };
  };
  domain: null | {
    hostname: string;
    status: string;
  };
};

type Props = {
  onPreview: (request: PlatformAdminOnboardingRequest) => Promise<PlatformAdminOnboardingPreviewResponse>;
  onCommit: (request: PlatformAdminOnboardingRequest) => Promise<PlatformAdminOnboardingResultResponse>;
  onCreated?: (result: PlatformAdminOnboardingResultResponse) => void;
  onDirtyChange?: (isDirty: boolean) => void;
};

export function PlatformAdminOnboardingWizard({ onPreview, onCommit, onCreated, onDirtyChange }: Props) {
  const [request, setRequest] = useState<PlatformAdminOnboardingRequest>({
    club: { name: "", slug: "", tagline: "", about: "" },
    firstHost: { email: "", name: "" },
  });
  const [preview, setPreview] = useState<PlatformAdminOnboardingPreviewResponse | null>(null);
  const [confirmedExistingUser, setConfirmedExistingUser] = useState(false);
  const [result, setResult] = useState<PlatformAdminOnboardingResultResponse | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const feedback = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error || preview) feedback.current?.focus();
  }, [error, preview]);

  const isDirty =
    request.club.name.length > 0 ||
    request.club.slug.length > 0 ||
    request.club.tagline.length > 0 ||
    request.club.about.length > 0 ||
    request.firstHost.email.length > 0 ||
    request.firstHost.name.length > 0;
  useEffect(() => {
    onDirtyChange?.(isDirty && result === null);
  }, [isDirty, result, onDirtyChange]);

  const existingUserConfirmation =
    confirmedExistingUser && preview?.firstHost.requiredConfirmation ? preview.firstHost.requiredConfirmation : undefined;
  const canCommit =
    !result && preview != null &&
    preview.club.available &&
    (preview.firstHost.kind !== "EXISTING_USER" || !!existingUserConfirmation);

  async function handlePreview() {
    if (busy || result) return;
    if ([...Object.values(request.club), ...Object.values(request.firstHost)].some(value => !value.trim())) {
      setError("클럽 소개와 첫 호스트 정보를 모두 입력해 주세요.");
      return;
    }
    setBusy(true);
    setPreview(null);
    setError("");
    try {
      setPreview(await onPreview(request));
      setConfirmedExistingUser(false);
      setResult(null);
    } catch {
      setError("주소와 첫 호스트를 확인하지 못했습니다. 입력 내용을 확인한 뒤 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCommit() {
    if (busy || !canCommit) return;
    setError("");
    setBusy(true);
    try {
      const created = await onCommit({ ...request, existingUserConfirmation });
      setResult(created);
      onCreated?.(created);
    } catch {
      setPreview(null);
      setConfirmedExistingUser(false);
      setError("생성 결과를 확인할 수 없습니다. 클럽 목록을 확인한 뒤 다시 미리 확인해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="platform-admin-onboarding" aria-label="새 클럽 만들기">
      <p>클럽 소개와 첫 호스트를 입력하고, 만들기 전에 주소와 계정을 확인하세요.</p>
      <fieldset className="platform-admin-onboarding__grid" disabled={busy || !!result} onChange={() => {
        setPreview(null);
        setConfirmedExistingUser(false);
        setError("");
        setResult(null);
      }}>
        <label className="field-group">
          <span className="label">클럽 이름</span>
          <input
            className="input"
            value={request.club.name}
            onChange={(event) => setRequest({ ...request, club: { ...request.club, name: event.target.value } })}
          />
        </label>
        <label className="field-group">
          <span className="label">클럽 주소</span>
          <input
            className="input"
            placeholder="예) evening-readers"
            value={request.club.slug}
            onChange={(event) => setRequest({ ...request, club: { ...request.club, slug: event.target.value } })}
          />
        </label>
        <label className="field-group">
          <span className="label">한 줄 소개</span>
          <input
            className="input"
            value={request.club.tagline}
            onChange={(event) => setRequest({ ...request, club: { ...request.club, tagline: event.target.value } })}
          />
        </label>
        <label className="field-group">
          <span className="label">첫 호스트 이메일</span>
          <input
            className="input"
            type="email" autoComplete="off"
            value={request.firstHost.email}
            onChange={(event) => setRequest({ ...request, firstHost: { ...request.firstHost, email: event.target.value } })}
          />
        </label>
        <label className="field-group">
          <span className="label">첫 호스트 이름</span>
          <input
            className="input"
            value={request.firstHost.name}
            onChange={(event) => setRequest({ ...request, firstHost: { ...request.firstHost, name: event.target.value } })}
          />
        </label>
        <label className="field-group platform-admin-onboarding__about">
          <span className="label">클럽 소개</span>
          <textarea
            className="input"
            value={request.club.about}
            onChange={(event) => setRequest({ ...request, club: { ...request.club, about: event.target.value } })}
          />
        </label>
      </fieldset>
      {(error || preview) && (
        <div ref={feedback} tabIndex={-1} className="platform-admin-onboarding__feedback">
          {error && <p role="alert">{error}</p>}
          {preview && !result && (
            <div className="platform-admin-onboarding__preview">
              <strong>{preview.club.slug}</strong>
              <span>{preview.club.available ? "사용 가능한 주소" : "이미 사용 중인 주소입니다. 다른 주소를 입력하세요."}</span>
              {preview.club.available && preview.firstHost.kind === "NEW_USER" && (
                <p>{preview.firstHost.email} 주소로 첫 호스트 초대장을 보냅니다.</p>
              )}
            </div>
          )}
          {!result && preview?.club.available && preview.firstHost.kind === "EXISTING_USER" && (
            <div className="platform-admin-onboarding__confirmation">
              <p>{preview.firstHost.existingUserName}({preview.firstHost.email}) 님은 이미 가입한 독자입니다.</p>
              <label className="checkbox-row">
                <input type="checkbox" disabled={busy} checked={confirmedExistingUser}
                  onChange={(event) => setConfirmedExistingUser(event.target.checked)} />
                <span>이 계정에 호스트 권한을 부여합니다.</span>
              </label>
            </div>
          )}
          {result && (
            <div role="status">
              <strong>{result.club.slug} 클럽을 만들었습니다.</strong>
              <p>{result.hostOnboarding.kind === "EXISTING_USER_ASSIGNED"
                ? "기존 계정을 첫 호스트로 지정했습니다."
                : { SENT: "초대장을 보냈습니다.", FAILED: "초대장 발송에 실패했습니다.", SKIPPED: "초대장을 발송하지 않았습니다." }[result.hostOnboarding.emailDelivery.status]}</p>
              {result.domain && <p>{result.domain.hostname} 연결 상태는 클럽 상세에서 확인하세요.</p>}
            </div>
          )}
        </div>
      )}

      <div className="platform-admin-onboarding__actions">
        <button type="button" className={`btn ${preview?.club.available ? "btn-ghost" : "btn-primary"} btn-sm`} onClick={handlePreview} disabled={busy || !!result}>
          미리 확인
        </button>
        <button type="button" className="btn btn-primary btn-sm" onClick={handleCommit} disabled={busy || !canCommit}>
          {preview?.firstHost.kind === "EXISTING_USER" ? "클럽 생성 및 호스트 지정" : "클럽 생성"}
        </button>
      </div>
    </section>
  );
}
