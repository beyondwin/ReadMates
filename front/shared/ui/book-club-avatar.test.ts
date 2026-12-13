import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  READER_PORTRAITS,
  BOOK_CLUB_AVATAR_KEYS,
  DEFAULT_BOOK_CLUB_AVATAR_KEY,
  readerPortrait,
  bookClubAvatarLabel,
  bookClubAvatarSrc,
  isBookClubAvatarKey,
  normalizeBookClubAvatarKey,
} from "./book-club-avatar";

const sourceOrder = [
  "starfish-notebook", "teacup-notebook", "banana-green-book",
  "cherries-notebook", "pudding-notebook", "snowglobe-green-book",
  "peach-green-book", "radish-notebook", "balloon-green-book",
  "palette-green-book", "lemon-green-book", "sailboat-green-book",
  "sheep-notebook", "globe-notebook", "apple-green-book",
  "cheese-green-book", "milk-green-book", "bell-notebook",
  "sun-green-book", "tulip-notebook", "teapot-green-book",
  "envelope-notebook", "candle-green-book", "cloud-green-book",
  "star-notebook", "moon-green-book", "mushroom-green-book",
  "dumpling-notebook", "teacup-green-book", "toast-brown-book",
] as const;

describe("club reader portraits", () => {
  it("preserves all 30 persisted values and offers exactly six different illustrations", () => {
    expect([...BOOK_CLUB_AVATAR_KEYS].sort()).toEqual([...sourceOrder].sort());
    expect(DEFAULT_BOOK_CLUB_AVATAR_KEY).toBe("cloud-green-book");
    expect(READER_PORTRAITS.map(p => p.cell)).toEqual([11, 6, 7, 10, 14, 15]);
    expect(new Set(BOOK_CLUB_AVATAR_KEYS.map(bookClubAvatarSrc)).size).toBe(6);
    expect(new Set(BOOK_CLUB_AVATAR_KEYS.map(bookClubAvatarLabel)).size).toBe(6);
    for (const key of sourceOrder) {
      expect(normalizeBookClubAvatarKey(key)).toBe(key);
      const portrait = readerPortrait(key);
      expect(readerPortrait(portrait.keys[0])).toBe(portrait);
      expect(portrait.description).toMatch(/[가-힣]/);
      const file = resolve("public", bookClubAvatarSrc(key).split("#")[0].slice(1));
      expect(existsSync(file)).toBe(true);
      expect(readFileSync(file).subarray(0, 4).toString("ascii")).toBe("RIFF");
    }
    expect(bookClubAvatarLabel("mushroom-green-book")).toBe("책 읽는 독자");
  });

  it("gives the six example readers distinct portraits", () => {
    const keys = ["mushroom-green-book", "lemon-green-book", "pudding-notebook", "peach-green-book", "radish-notebook", "apple-green-book"];
    expect(new Set(keys.map(bookClubAvatarSrc)).size).toBe(6);
  });

  it("falls back without allowing arbitrary paths or key variants", () => {
    expect(isBookClubAvatarKey("banana-green-book")).toBe(true);
    expect(isBookClubAvatarKey("BANANA-GREEN-BOOK")).toBe(false);
    expect(isBookClubAvatarKey("../../member-id")).toBe(false);
    expect(normalizeBookClubAvatarKey("unknown-avatar")).toBe("cloud-green-book");
    expect(normalizeBookClubAvatarKey("BANANA-GREEN-BOOK")).toBe("cloud-green-book");
    expect(bookClubAvatarLabel("unknown-avatar")).toBe("책 읽는 독자");
    expect(bookClubAvatarSrc("../../member-id"))
      .toBe("/assets/reader/letters.webp#14");
  });
});
