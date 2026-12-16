import { ReaderIcon } from "@readmates/design-system";
import { type KeyboardEvent, type MouseEvent, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { EditableMemberProfile } from "@/features/archive/model/profile-update";
import { ProfileUpdateFailure } from "@/features/archive/model/profile-update";
import { AvatarChip } from "@/shared/ui/avatar-chip";
import { bookClubAvatarLabel, normalizeBookClubAvatarKey, readerPortrait } from "@/shared/ui/book-club-avatar";
import { AvatarPicker } from "./avatar-picker";
import type { SaveProfile } from "./types";

type ProfileEditorStep = "profile" | "avatar" | "discard";
type ProfileDraft = EditableMemberProfile;
type ProfileFieldErrors = Partial<Record<"displayName" | "avatarKey" | "form", string>>;
type ProfileFocusTarget = "name" | "avatar" | "save" | "close" | "cancel" | "mobile-back";

export type ProfileEditorDialogProps = {
  initialStep?: "profile" | "avatar";
  profile: EditableMemberProfile;
  opener: HTMLElement | null;
  onClose: () => void;
  onSaveProfile: SaveProfile;
};

const focusableSelector = [
  "button:not([disabled])",
  "input:not([disabled])",
  "[href]",
  "[tabindex]:not([tabindex='-1'])",
].join(", ");

export function ProfileEditorDialog({
  initialStep = "profile",
  profile,
  opener,
  onClose,
  onSaveProfile,
}: ProfileEditorDialogProps) {
  const [initial] = useState<ProfileDraft>(() => ({
    displayName: profile.displayName,
    avatarKey: normalizeBookClubAvatarKey(profile.avatarKey),
  }));
  const [draft, setDraft] = useState<ProfileDraft>(initial);
  const [pickerStart, setPickerStart] = useState(initial.avatarKey);
  const [step, setStep] = useState<ProfileEditorStep>(initialStep);
  const [errors, setErrors] = useState<ProfileFieldErrors>({});
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const dialogRef = useRef<HTMLElement>(null);
  const saveRef = useRef<HTMLButtonElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const avatarControlRef = useRef<HTMLButtonElement>(null);
  const discardContinueRef = useRef<HTMLButtonElement>(null);
  const focusBeforeDiscardRef = useRef<ProfileFocusTarget>("name");
  const stepBeforeDiscardRef = useRef<Exclude<ProfileEditorStep, "discard">>("profile");
  const returningFromPicker = useRef(false);
  const restoreAfterDiscardRef = useRef(false);
  const titleId = useId();
  const descriptionId = useId();
  const nameErrorId = useId();
  const avatarErrorId = useId();
  const formErrorId = useId();
  const dirty = draft.displayName.trim() !== initial.displayName.trim() || draft.avatarKey !== initial.avatarKey;
  const currentAvatarLabel = bookClubAvatarLabel(draft.avatarKey);

  function closeNow() {
    onClose();
    if (opener?.isConnected) opener.focus();
  }

  function focusLogicalTarget(target: ProfileFocusTarget) {
    dialogRef.current
      ?.querySelector<HTMLElement>(`[data-focus-target="${target}"]`)
      ?.focus();
  }

  function getFocusableControls(dialog: HTMLElement) {
    const candidates = Array.from(
      dialog.querySelectorAll<HTMLElement>(focusableSelector),
    ).filter((element) => {
      const style = getComputedStyle(element);
      return !element.hidden
        && element.getAttribute("aria-hidden") !== "true"
        && !element.closest('[aria-hidden="true"]')
        && style.display !== "none"
        && style.visibility !== "hidden";
    });
    const layoutIsAvailable = candidates.some(
      (element) => element.getClientRects().length > 0,
    );
    return layoutIsAvailable
      ? candidates.filter((element) => element.getClientRects().length > 0)
      : candidates;
  }

  function containTabFocus(event: Pick<globalThis.KeyboardEvent, "key" | "shiftKey" | "preventDefault">) {
    if (event.key !== "Tab") return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const controls = getFocusableControls(dialog);
    const first = controls[0];
    const last = controls.at(-1);
    if (!first || !last) return;
    const focusIsInside = document.activeElement instanceof Node && dialog.contains(document.activeElement);
    if (!focusIsInside) {
      event.preventDefault();
      first.focus();
      return;
    }
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    nameRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      if (opener?.isConnected) opener.focus();
    };
  }, [opener]);

  useEffect(() => {
    function containDocumentFocus(event: globalThis.KeyboardEvent) {
      if (event.key === "Tab") containTabFocus(event);
    }
    document.addEventListener("keydown", containDocumentFocus, true);
    return () => document.removeEventListener("keydown", containDocumentFocus, true);
  });

  useEffect(() => {
    if (step === "discard") {
      discardContinueRef.current?.focus();
      return;
    }
    if (restoreAfterDiscardRef.current && step !== "avatar") {
      restoreAfterDiscardRef.current = false;
      focusLogicalTarget(focusBeforeDiscardRef.current);
    } else if (step === "avatar") {
      restoreAfterDiscardRef.current = false;
      returningFromPicker.current = true;
      dialogRef.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
    } else if (returningFromPicker.current) {
      returningFromPicker.current = false;
      avatarControlRef.current?.focus();
    }
  }, [step]);

  useEffect(() => {
    if (saving) return;
    if (errors.displayName) nameRef.current?.focus();
    else if (errors.avatarKey) avatarControlRef.current?.focus();
    else if (errors.form) saveRef.current?.focus();
  }, [errors, saving]);

  function requestClose() {
    if (savingRef.current) return;
    if (step === "discard") {
      continueEditing();
      return;
    }
    if (dirty) {
      const activeTarget = document.activeElement instanceof HTMLElement
        ? document.activeElement.dataset.focusTarget as ProfileFocusTarget | undefined
        : undefined;
      focusBeforeDiscardRef.current = activeTarget ?? "name";
      stepBeforeDiscardRef.current = step;
      setStep("discard");
    }
    else closeNow();
  }

  function continueEditing() {
    restoreAfterDiscardRef.current = true;
    setStep(stepBeforeDiscardRef.current);
  }

  function handleBackdrop(event: MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget) requestClose();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      requestClose();
      return;
    }
  }

  async function save() {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setErrors({});
    try {
      await onSaveProfile({ ...draft, displayName: draft.displayName.trim() });
      closeNow();
    } catch (error) {
      const failure = error instanceof ProfileUpdateFailure ? error : null;
      const field = failure?.field ?? "form";
      setErrors({ [field]: failure?.message ?? "프로필을 저장하지 못했습니다. 다시 시도해 주세요." });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return createPortal(
    <div className="rm-profile-editor__scrim nr-reader" role="presentation" data-testid="profile-editor-scrim" onMouseDown={handleBackdrop}>
      <section
        ref={dialogRef}
        className="rm-profile-editor"
        data-step={step}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={step === "avatar" ? undefined : descriptionId}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
      >
        <header className="rm-profile-editor__header">
          {step === "avatar" ? (
            <button type="button" className="rm-profile-editor__icon-action" aria-label={initialStep === "avatar" ? "내 공간으로 돌아가기" : "프로필로 돌아가기"} disabled={saving}
              onClick={initialStep === "avatar" ? requestClose : () => { setDraft({ ...draft, avatarKey: pickerStart }); setStep("profile"); }}><BackIcon /></button>
          ) : step === "profile" ? (
            <button data-focus-target="mobile-back" type="button" className="rm-profile-editor__icon-action rm-profile-editor__mobile-back" aria-label="프로필 편집 뒤로" disabled={saving} onClick={requestClose}><BackIcon /></button>
          ) : <span />}
          <div>
            <h2 id={titleId}>{step === "discard" ? "변경사항을 버릴까요?" : step === "avatar" ? "내 초상" : "프로필 편집"}</h2>
            {step !== "avatar" && <p id={descriptionId}>{step === "discard" ? "저장하지 않은 변경사항은 사라져요." : "내 공간과 모임 기록에 보이는 프로필입니다."}</p>}
          </div>
          {step !== "discard" ? <button data-focus-target="close" type="button" className="rm-profile-editor__icon-action" aria-label="프로필 편집 닫기" disabled={saving} onClick={requestClose}><CloseIcon /></button> : <span />}
        </header>

        <div className="rm-profile-editor__body">
          {step === "avatar" && <h3 id={descriptionId}>모임에서 보이는 얼굴</h3>}
          {step === "profile" ? (
            <>
              <div className="rm-profile-editor__field">
                <label htmlFor="profile-display-name">표시 이름</label>
                <input ref={nameRef} data-focus-target="name" id="profile-display-name" className="input" value={draft.displayName} maxLength={20} disabled={saving} aria-invalid={Boolean(errors.displayName)} aria-describedby={errors.displayName ? nameErrorId : "profile-name-help"} onChange={(event) => { setDraft({ ...draft, displayName: event.target.value }); setErrors({ ...errors, displayName: undefined }); }} />
                <small id="profile-name-help">20자 이내로 입력해 주세요.</small>
              </div>
              {errors.displayName ? <p className="rm-profile-editor__error" id={nameErrorId} role="alert">{errors.displayName}</p> : null}
              <div className="rm-profile-editor__avatar-field">
                <span>독자 초상</span>
                <button
                  ref={avatarControlRef}
                  data-focus-target="avatar"
                  type="button"
                  className="rm-profile-editor__avatar-action"
                  aria-label={"초상 선택, 현재 " + currentAvatarLabel}
                  disabled={saving}
                  aria-describedby={errors.avatarKey ? avatarErrorId : undefined}
                  onClick={() => { setPickerStart(draft.avatarKey); setStep("avatar"); }}
                >
                  <AvatarChip avatarKey={draft.avatarKey} name={null} label="" sizeRole="editor" />
                  <span className="rm-profile-editor__avatar-copy">
                    <strong>{currentAvatarLabel}</strong>
                    <small>다른 초상 선택</small>
                  </span>
                  <ChevronIcon />
                </button>
              </div>
              {errors.avatarKey ? <p className="rm-profile-editor__error" id={avatarErrorId} role="alert">{errors.avatarKey}</p> : null}
            </>
          ) : null}
          {step === "avatar" && (
            <AvatarPicker
              value={draft.avatarKey}
              disabled={saving}
              errorId={errors.avatarKey ? avatarErrorId : undefined}
              onChange={(key) => {
                const original = readerPortrait(key) === readerPortrait(initial.avatarKey);
                setDraft({ ...draft, avatarKey: original ? initial.avatarKey : key });
                setErrors({ ...errors, avatarKey: undefined });
              }}
            />
          )}
          {step === "avatar" && errors.avatarKey ? <p className="rm-profile-editor__error" id={avatarErrorId} role="alert">{errors.avatarKey}</p> : null}
        </div>

        <footer className="rm-profile-editor__footer">
          {step !== "discard" && errors.form ? <p className="rm-profile-editor__error" id={formErrorId} role="alert">{errors.form}</p> : null}
          {step === "discard" ? (
            <div className="rm-profile-editor__footer-actions">
              <button ref={discardContinueRef} type="button" className="button button--secondary" onClick={continueEditing}>계속 편집</button>
              <button type="button" className="button button--danger" onClick={closeNow}>변경사항 버리기</button>
            </div>
          ) : step === "profile" ? (
            <div className="rm-profile-editor__footer-actions">
              <button data-focus-target="cancel" type="button" className="button button--secondary" disabled={saving} onClick={requestClose}>취소</button>
              <button ref={saveRef} data-focus-target="save" type="button" className="button button--primary rm-profile-editor__save" aria-busy={saving} disabled={saving} onClick={save}>{saving ? "저장 중…" : "변경사항 저장"}</button>
            </div>
          ) : (
            <button ref={saveRef} type="button" className="button button--primary rm-profile-editor__save" disabled={saving} onClick={initialStep === "avatar" && draft.displayName === initial.displayName ? save : () => setStep("profile")}>
              {saving ? "저장 중…" : initialStep === "avatar" && draft.displayName === initial.displayName ? "초상 저장" : "선택 후 프로필로"}
            </button>
          )}
        </footer>
      </section>
    </div>, document.body,
  );
}

function CloseIcon() { return <ReaderIcon name="close" />; }
function BackIcon() { return <ReaderIcon name="previous" />; }
function ChevronIcon() { return <ReaderIcon name="next" className="rm-profile-editor__avatar-chevron" />; }
