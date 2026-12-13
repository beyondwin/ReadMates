import { describe, expect, it } from "vitest";
import { clubHostname } from "./club-hostname";

describe("club hostname review", () => {
  it("uses the same normalized hostname for review and submission", () => {
    expect(clubHostname("  Book-Club.Example.org. ")).toBe("book-club.example.org");
  });
  it.each(["", "127.0.0.1", "https://example.org", "a..example.org", "a@b.example.org", "-a.example.org",
    "a-.example.org", "*.example.org", "example.org/path", "example.org..", "a".repeat(64) + ".example.org"])(
    "rejects %s before review", value => expect(clubHostname(value)).toBeNull(),
  );
});
