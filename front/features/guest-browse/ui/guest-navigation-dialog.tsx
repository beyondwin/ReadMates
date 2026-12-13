import { lockCopy } from "../model/guest-lock-copy";
import { ReaderIcon } from "@readmates/design-system";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ComponentType, type CSSProperties, type ReactNode } from "react";
import { guestNavigationCapability } from "@/features/guest-browse/model/club-app-audience";
import { loginPathForReturnTo } from "@/shared/auth/login-return";

type GuestNavigationLinkProps = {
  to: string;
  state?: unknown;
  className?: string;
  children: ReactNode;
  "aria-label"?: string;
  "aria-current"?: "page";
  title?: string;
  style?: CSSProperties;
};

type GuestLockTarget = {
  returnTo: string;
  opener: HTMLElement;
};

type GuestNavigationDialogContextValue = {
  openLock: (target: GuestLockTarget) => void;
  LinkComponent: ComponentType<GuestNavigationLinkProps>;
};

const GuestNavigationDialogContext = createContext<GuestNavigationDialogContextValue | null>(null);

function GuestLockedDialog({
  target,
  onClose,
  LinkComponent,
}: {
  target: GuestLockTarget;
  onClose: () => void;
  LinkComponent: ComponentType<GuestNavigationLinkProps>;
}) {
  const feedback = target.returnTo.includes("/feedback/");
  const copy = lockCopy[feedback ? "feedback" : target.returnTo.includes("/notifications") ? "notifications" : "settings"];
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);

  const closeAndRestoreFocus = useCallback(() => {
    onClose();
    target.opener.focus();
  }, [onClose, target.opener]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeAndRestoreFocus();
        return;
      }

      if (event.key !== "Tab") {
        return;
      }

      const focusable = Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])') ?? [],
      );
      const first = focusable.at(0);
      const last = focusable.at(-1);

      if (!first || !last) {
        event.preventDefault();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [closeAndRestoreFocus]);

  return (
    <div className="nr-reader nr-dialog-layer rm-guest-lock-dialog-backdrop" role="presentation" onClick={closeAndRestoreFocus}>
      <section
        ref={dialogRef}
        className="surface rm-guest-lock-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="guest-lock-dialog-title" aria-describedby="guest-lock-description"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          ref={closeButtonRef}
          type="button"
          className="rm-guest-lock-dialog__close"
          aria-label="닫기"
          onClick={closeAndRestoreFocus}
        >
          <ReaderIcon name="close" />
        </button>
        <p className="eyebrow rm-guest-lock-dialog__eyebrow">{feedback ? "모임 피드백" : "멤버십 안내"}</p>
        <h2 id="guest-lock-dialog-title" className="h2 editorial rm-guest-lock-dialog__title">
          {copy.title}
        </h2>
        <p className="body rm-guest-lock-dialog__description" id="guest-lock-description">
          {copy.description}
        </p>
        <LinkComponent className="btn btn-primary rm-guest-lock-dialog__action" to={loginPathForReturnTo(target.returnTo)}>
          멤버로 시작 <ReaderIcon name="next" size={18} />
        </LinkComponent>
      </section>
    </div>
  );
}

export function GuestNavigationProvider({
  children,
  LinkComponent,
}: {
  children: ReactNode;
  LinkComponent: ComponentType<GuestNavigationLinkProps>;
}) {
  const [target, setTarget] = useState<GuestLockTarget | null>(null);
  const value: GuestNavigationDialogContextValue = { openLock: setTarget, LinkComponent };

  return (
    <GuestNavigationDialogContext.Provider value={value}>
      {children}
      {target ? <GuestLockedDialog target={target} onClose={() => setTarget(null)} LinkComponent={LinkComponent} /> : null}
    </GuestNavigationDialogContext.Provider>
  );
}

export function GuestNavigationLink({ to, state: _state, children, ...props }: GuestNavigationLinkProps) {
  void _state;
  const context = useContext(GuestNavigationDialogContext);
  const isScopedAppLink = /^\/clubs\/[^/]+\/app(?:\/|$)/.test(to);
  const isLocked = isScopedAppLink && guestNavigationCapability(to) === "LOCKED";

  if (!isLocked) {
    if (!context) {
      throw new Error("GuestNavigationLink must be rendered inside GuestNavigationProvider.");
    }

    const { LinkComponent } = context;
    return (
      <LinkComponent {...props} to={to}>
        {children}
      </LinkComponent>
    );
  }

  return (
    <button
      {...props}
      aria-haspopup="dialog"
      type="button"
      onClick={(event) => context?.openLock({ returnTo: to, opener: event.currentTarget })}
    >
      {children}
    </button>
  );
}
