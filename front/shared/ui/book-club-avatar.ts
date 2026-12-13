// The first key in each group is used for a new selection. The others are
// existing membership values and must survive an unrelated profile edit.
export const READER_PORTRAITS = [
  {
    label: "헤드폰", description: "헤드폰을 쓴 독자", cell: 11,
    keys: ["banana-green-book", "radish-notebook", "cherries-notebook", "tulip-notebook", "teapot-green-book"],
  },
  {
    label: "숨은 독자", description: "책 뒤로 보이는 안경", cell: 6,
    keys: ["moon-green-book", "pudding-notebook", "globe-notebook", "cheese-green-book", "milk-green-book"],
  },
  {
    label: "고양이", description: "책 더미 위의 고양이", cell: 7,
    keys: ["star-notebook", "peach-green-book", "balloon-green-book", "envelope-notebook", "sun-green-book"],
  },
  {
    label: "까마귀", description: "연필을 문 까마귀", cell: 10,
    keys: ["bell-notebook", "lemon-green-book", "sailboat-green-book", "toast-brown-book", "sheep-notebook"],
  },
  {
    label: "책 읽는 독자", description: "빨간 책을 펼친 독자", cell: 14,
    keys: ["cloud-green-book", "mushroom-green-book", "palette-green-book", "starfish-notebook", "candle-green-book"],
  },
  {
    label: "돋보기", description: "돋보기를 든 독자", cell: 15,
    keys: ["teacup-green-book", "apple-green-book", "dumpling-notebook", "snowglobe-green-book", "teacup-notebook"],
  },
] as const;

export type BookClubAvatarKey = (typeof READER_PORTRAITS)[number]["keys"][number];
export const BOOK_CLUB_AVATAR_KEYS = READER_PORTRAITS.flatMap(({ keys }) => [...keys]);
export const DEFAULT_BOOK_CLUB_AVATAR_KEY: BookClubAvatarKey = "cloud-green-book";

const portraits = new Map<string, (typeof READER_PORTRAITS)[number]>();
for (const portrait of READER_PORTRAITS) {
  for (const key of portrait.keys) portraits.set(key, portrait);
}

export function isBookClubAvatarKey(value: unknown): value is BookClubAvatarKey {
  return typeof value === "string" && portraits.has(value);
}

export function normalizeBookClubAvatarKey(value: unknown): BookClubAvatarKey {
  return isBookClubAvatarKey(value) ? value : DEFAULT_BOOK_CLUB_AVATAR_KEY;
}

export function readerPortrait(value: unknown) {
  return portraits.get(normalizeBookClubAvatarKey(value))!;
}

export function bookClubAvatarLabel(value: unknown) {
  return readerPortrait(value).label;
}

export function bookClubAvatarSrc(value: unknown) {
  const { cell } = readerPortrait(value);
  return `/assets/reader/${cell < 12 ? "club" : "letters"}.webp#${cell}`;
}
