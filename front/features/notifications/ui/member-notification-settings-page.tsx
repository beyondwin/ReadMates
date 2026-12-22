import { useContext, useId } from "react";
import { ReaderClubName } from "@/shared/ui/reader-club";
import {
  notificationEventLabels,
  notificationEventOrder,
  type NotificationPreferenceEventType,
  type NotificationPreferencesLoadState,
} from "../model/notification-preferences-model";
import { MemberNotificationTabs } from "./member-notification-tabs";

export type MemberNotificationSettingsPageProps = {
  state: NotificationPreferencesLoadState;
  changeCount?: number;
  saved?: boolean;
  basePath: string;
  saving: boolean;
  saveError: string | null;
  onEmailEnabledChange: (enabled: boolean) => void;
  onEventEnabledChange: (
    eventType: NotificationPreferenceEventType,
    enabled: boolean,
  ) => void;
  onSave: () => void;
  onRetryLoad: () => void;
};

export function MemberNotificationSettingsPage({
  state,
  changeCount = 0,
  saved = false,
  basePath,
  saving,
  saveError,
  onEmailEnabledChange,
  onEventEnabledChange,
  onSave,
  onRetryLoad,
}: MemberNotificationSettingsPageProps) {
  const clubName = useContext(ReaderClubName);
  return (
    <main className="rm-member-notifications-page">
      <section className="container rm-member-notifications-page__body">
        <header className="rm-member-notifications-header">
          <div>
            {clubName && <p className="eyebrow">{clubName}</p>}
            <h1 className="rm-member-notifications-header__title">알림 설정</h1>
            {!clubName && (
              <p className="rm-member-notifications-header__summary">
                받고 싶은 이메일 알림을 직접 선택합니다.
              </p>
            )}
          </div>
        </header>


        {state.status === "error" ? (
          <section
            className="rm-member-notification-settings__state"
            aria-labelledby="member-notification-settings-heading"
          >
            <h2 id="member-notification-settings-heading">수신 설정</h2>
            <p role="alert">알림 설정을 불러오지 못했습니다.</p>
            <button
              type="button"
              className="btn btn-quiet"
              onClick={onRetryLoad}
            >
              다시 시도
            </button>
          </section>
        ) : state.status === "unavailable" ? (
          <section
            className="rm-member-notification-settings__state"
            aria-labelledby="member-notification-settings-heading"
          >
            <h2 id="member-notification-settings-heading">수신 설정</h2>
            <p>알림 수신은 현재 멤버십에서 제공되지 않습니다.</p>
          </section>
        ) : (
          <section
            className="rm-member-notification-settings"
            aria-labelledby="member-notification-settings-heading"
          >
            <div className="rm-member-notification-settings__intro">
              <h2 id="member-notification-settings-heading">이메일로 받을 소식</h2>
            </div>
            <div className="rm-member-notification-settings__surface">
              <NotificationSwitchRow
                label="이메일 알림"
                description={state.preferences.emailEnabled
                  ? "이메일을 꺼도 앱 알림은 받을 수 있어요."
                  : "이메일만 꺼져 있어요. 다시 켜면 이전 선택이 유지돼요."}
                checked={state.preferences.emailEnabled}
                disabled={saving}
                onChange={onEmailEnabledChange}
              />
              {notificationEventOrder.map((eventType) => (
                <NotificationSwitchRow
                  key={eventType}
                  label={notificationEventLabels[eventType].label}
                  description={notificationEventLabels[eventType].sub}
                  checked={state.preferences.emailEnabled && state.preferences.events[eventType]}
                  disabled={saving || !state.preferences.emailEnabled}
                  onChange={(enabled) => onEventEnabledChange(eventType, enabled)}
                />
              ))}
              {saveError ? (
                <p
                  role="alert"
                  className="rm-member-notification-settings__save-error"
                >
                  {saveError}
                </p>
              ) : null}
              <div className="rm-member-notification-settings__save">
                <span role="status">
                  {saved ? "알림 설정을 저장했어요." : changeCount > 0 ? `저장 전 변경 ${changeCount}개` : null}
                </span>
                <button
                  className="btn btn-primary"
                  type="button"
                  disabled={saving || changeCount === 0}
                  onClick={onSave}
                >
                  {saving ? "저장 중" : "알림 설정 저장"}
                </button>
              </div>
            </div>
          </section>
        )}
        <MemberNotificationTabs active="settings" basePath={basePath} />
      </section>
    </main>
  );
}

function NotificationSwitchRow({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  const descriptionId = useId();

  return (
    <div className="rm-member-notification-settings__row">
      <div>
        <label htmlFor={id}>{label}</label>
        <p id={descriptionId}>{description}</p>
      </div>
      <label className="rm-member-notification-settings__switch" htmlFor={id}>
        <input
          id={id}
          type="checkbox"
          role="switch"
          aria-label={label}
          aria-describedby={descriptionId}
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChange(event.currentTarget.checked)}
        />
        <span
          className="rm-member-notification-settings__track"
          data-checked={checked ? "true" : "false"}
          aria-hidden="true"
        >
          {checked ? "켬" : "끔"}
        </span>
      </label>
    </div>
  );
}
