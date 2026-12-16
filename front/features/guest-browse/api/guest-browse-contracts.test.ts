import { describe, expect, it } from "vitest";
import guestArchiveDetailFixture from "../../../tests/unit/__fixtures__/zod-schemas/guest-archive-detail.json";
import guestArchiveListFixture from "../../../tests/unit/__fixtures__/zod-schemas/guest-archive-list.json";
import withoutExcerpt from "../../../tests/unit/__fixtures__/zod-schemas/guest-archive-list-without-excerpt.json";
import { guestArchivePageReadView } from "../model/guest-read-views";
import { GuestArchiveDetailSchema, GuestArchivePageSchema } from "./guest-browse-contracts";

const forbiddenGuestKeys = new Set([
  "membershipId",
  "accountName",
  "email",
  "userId",
  "clubId",
  "locationLabel",
  "meetingUrl",
  "meetingPasscode",
  "feedbackDocument",
]);

function forbiddenKeysIn(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.flatMap(forbiddenKeysIn);
  }
  if (value === null || typeof value !== "object") {
    return [];
  }

  return Object.entries(value).flatMap(([key, nested]) => [
    ...(forbiddenGuestKeys.has(key) ? [key] : []),
    ...forbiddenKeysIn(nested),
  ]);
}

describe("guest archive shared fixtures", () => {
  it("accepts sessions without a summary without filling the excerpt from other fields", () => {
    const page = GuestArchivePageSchema.parse(withoutExcerpt);
    expect(guestArchivePageReadView(page).items[0].summaryExcerpt).toBeUndefined();
    expect(forbiddenKeysIn(page)).toEqual([]);
  });

  it("parses the opt-in list excerpt without allowing personal or feedback data", () => {
    const page = GuestArchivePageSchema.parse(guestArchiveListFixture);
    expect(page).toEqual(guestArchiveListFixture);
    expect(guestArchivePageReadView(page).items[0].summaryExcerpt).toBe("공개 요약");
    expect(forbiddenKeysIn(guestArchiveListFixture)).toEqual([]);
    expect(() => GuestArchivePageSchema.parse({
      ...guestArchiveListFixture,
      items: [{ ...guestArchiveListFixture.items[0], feedbackDocument: {} }],
    })).toThrow();
  });

  it("parses the generated server fixture with the actual frontend Zod schema", () => {
    expect(GuestArchiveDetailSchema.parse(guestArchiveDetailFixture)).toEqual(guestArchiveDetailFixture);
  });

  it("contains no recursively forbidden guest contract keys", () => {
    expect(forbiddenKeysIn(guestArchiveDetailFixture)).toEqual([]);
  });
});
