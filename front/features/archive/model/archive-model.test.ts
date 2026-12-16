import { describe, expect, it } from "vitest";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import { archiveExcerpt, inactiveMyPageProfile } from "./archive-model";

describe("archiveExcerpt", () => {
  it("keeps the first sentence or paragraph and omits blank summaries", () => {
    expect(archiveExcerpt("  어떤 책이었나요? 이어진 대화입니다.")).toBe("어떤 책이었나요?");
    expect(archiveExcerpt("첫 단락\r\n둘째 단락")).toBe("첫 단락");
    expect(archiveExcerpt("  \n  ")).toBeNull();
    expect(archiveExcerpt(null)).toBeNull();
    expect(archiveExcerpt()).toBeNull();
  });

  it("matches the database's character limit without splitting supplementary characters", () => {
    const line = "책".repeat(239) + "📚";
    expect(archiveExcerpt(line)).toBe(line);
    expect(archiveExcerpt(line + "끝")).toBe(line + "…");
  });
});

describe("inactiveMyPageProfile", () => {
  it("preserves safe auth identity while clearing inactive membership records", () => {
    const auth: AuthMeResponse = {
      authenticated: true,
      userId: "reader-user",
      membershipId: null,
      clubId: null,
      email: "reader@example.com",
      displayName: "독자",
      accountName: "book-friend",
      role: "MEMBER",
      membershipStatus: "INACTIVE",
      approvalState: "ANONYMOUS",
    };

    expect(inactiveMyPageProfile(auth)).toEqual({
      avatarKey: "cloud-green-book",
      displayName: "독자",
      accountName: "book-friend",
      email: "reader@example.com",
      role: "MEMBER",
      membershipStatus: "INACTIVE",
      clubName: null,
      joinedAt: "",
      sessionCount: 0,
      totalSessionCount: 0,
      completedReadingCount: 0,
      currentSessionId: null,
      recentAttendances: [],
    });
  });
});
