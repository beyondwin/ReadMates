import { ReaderIcon } from "@readmates/design-system";
import {
  type ComponentType,
  type MouseEventHandler,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { AvatarChip } from "@/shared/ui/avatar-chip";

type AccountMenuLinkProps = {
  to: string;
  className?: string;
  children: ReactNode;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
};

export type AccountMenuLinkComponent = ComponentType<AccountMenuLinkProps>;

export type AccountMenuProps = {
  memberName: string;
  mobileLabel?: string;
  avatarKey?: string | null;
  membershipLabel: string;
  browseOnly?: boolean;
  notificationsHref: string;
  settingsHref: string;
  LinkComponent: AccountMenuLinkComponent;
  LogoutControl: ReactNode;
};

export function AccountMenu({
  memberName,
  mobileLabel,
  avatarKey,
  membershipLabel, browseOnly,
  notificationsHref,
  settingsHref,
  LinkComponent,
  LogoutControl,
}: AccountMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const focusReturnTimerRef = useRef<ReturnType<typeof globalThis.setTimeout> | null>(null);
  const dialogId = useId();
  const dialogLabelId = useId();

  useEffect(
    () => () => {
      if (focusReturnTimerRef.current !== null) {
        globalThis.clearTimeout(focusReturnTimerRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    if (!open) {
      return;
    }

    const returnFocus = () => {
      triggerRef.current?.focus();
    };
    const dismissAndReturnFocus = (deferFocus = false) => {
      setOpen(false);
      if (deferFocus) {
        if (focusReturnTimerRef.current !== null) {
          globalThis.clearTimeout(focusReturnTimerRef.current);
        }
        focusReturnTimerRef.current = globalThis.setTimeout(() => {
          focusReturnTimerRef.current = null;
          returnFocus();
        }, 0);
      } else {
        returnFocus();
      }
    };
    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        dismissAndReturnFocus(true);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        dismissAndReturnFocus();
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const closeMenu = () => {
    setOpen(false);
  };

  return (
    <div ref={rootRef} className="rm-account-menu">
      <button
        ref={triggerRef}
        type="button"
        className="rm-account-menu__trigger"
        aria-label={`${mobileLabel ? mobileLabel + " · " : ""}${memberName} 계정 메뉴`}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={dialogId}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="rm-account-menu__trigger-avatar" aria-hidden="true">
          <AvatarChip className="nr-account-reader" avatarKey={avatarKey} name={memberName} label="" sizeRole="navigation" />
        </span>
        <span className="rm-account-menu__trigger-name">{memberName}</span>
        <span className="rm-account-menu__trigger-mobile-label">{mobileLabel || "계정"}</span>
        <span className="rm-account-menu__chevron" aria-hidden="true">
          <ReaderIcon name="more" size={15} />
        </span>
      </button>
      {open ? (
        <div
          id={dialogId}
          className="rm-account-menu__popover"
          role="dialog"
          aria-modal="false"
          aria-labelledby={dialogLabelId}
        >
          <div className="rm-account-menu__identity">
            <AvatarChip avatarKey={avatarKey} name={memberName} label="" sizeRole="navigation" />
            <strong id={dialogLabelId} className="rm-account-menu__member-name">
              {memberName}
            </strong>
            <span className="rm-account-menu__membership">{membershipLabel}</span>
          </div>
          <div className="rm-account-menu__items">
            {browseOnly ? (
              <LinkComponent to="/app" className="rm-account-menu__item" onClick={closeMenu}>
                <ReaderIcon name="library" size={18} />내 클럽
              </LinkComponent>
            ) : <>
            <LinkComponent to={notificationsHref} className="rm-account-menu__item" onClick={closeMenu}>
              <ReaderIcon name="bell" size={18} />알림
            </LinkComponent>
            <LinkComponent to={settingsHref} className="rm-account-menu__item" onClick={closeMenu}>
              <ReaderIcon name="person" size={18} />계정 설정
            </LinkComponent>
            </>}
          </div>
          <div className="rm-account-menu__logout-control">{LogoutControl}</div>
        </div>
      ) : null}
    </div>
  );
}
