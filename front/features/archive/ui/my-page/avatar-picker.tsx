import { ReaderIcon } from "@readmates/design-system";
import { AvatarChip } from "@/shared/ui/avatar-chip";
import { READER_PORTRAITS, readerPortrait, type BookClubAvatarKey } from "@/shared/ui/book-club-avatar";

export type AvatarPickerProps = {
  value: BookClubAvatarKey;
  onChange: (avatarKey: BookClubAvatarKey) => void;
  disabled: boolean;
  busy?: boolean;
  errorId?: string;
};

export function AvatarPicker({ value, onChange, disabled, busy, errorId }: AvatarPickerProps) {
  return (
    <div className="rm-avatar-picker__grid" role="group" aria-label="독자 초상 목록" aria-describedby={errorId}>
      {READER_PORTRAITS.map(({ keys: [key], label, description, cell }) => {
        const selected = readerPortrait(value).cell === cell;
        return (
          <button
            key={key}
            type="button"
            className="rm-avatar-picker__tile"
            aria-label={`${label}, ${description} 선택`}
            aria-pressed={selected}
            aria-describedby={errorId}
            disabled={disabled}
            aria-disabled={busy || undefined}
            onClick={() => !busy && onChange(selected ? value : key)}
          >
            {selected && <ReaderIcon className="rm-avatar-picker__check" name="tick" size={19} />}
            <AvatarChip avatarKey={key} name={null} label="" sizeRole="picker" />
            <span className="rm-avatar-picker__label">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
