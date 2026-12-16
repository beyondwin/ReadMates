import { describe, expect, it } from "vitest";
import { canEnterRound, commandFor, counts, latestVersion, type Round, type RoundItem } from "./round";

const question = { questionId: "first", questionVersion: 3, authorName: "하윤", avatarKey: "moon-green-book",
  text: "왜 이 책을 골랐나요?", draftThought: null };
const items: RoundItem[] = [
  { ...question, status: "PENDING" },
  { ...question, questionId: "again", status: "DEFERRED" },
  { ...question, questionId: "last", status: "DISCUSSED" },
];
const live: Round = { sessionId: "s", phase: "LIVE", version: 7, current: question, questions: items };

describe("meeting round", () => {
  it("only admits an active participant, with separate controls for hosts", () => {
    const reader = { authenticated: true, membershipStatus: "ACTIVE", approvalState: "ACTIVE",
      role: "MEMBER", membershipId: "me", userId: "reader" };
    const session = { sessionId: "s", attendees: [{ membershipId: "me", participationStatus: "ACTIVE" }] };
    expect(canEnterRound(reader, session, "s", false)).toBe(true);
    expect(canEnterRound(reader, session, "s", true)).toBe(false);
    expect(canEnterRound({ ...reader, role: "HOST" }, session, "s", true)).toBe(true);
    for (const change of [{ membershipId: "other" }, { membershipStatus: "VIEWER" }, { role: "ADMIN" },
      { approvalState: "PENDING" }, { membershipStatus: "SUSPENDED" }, { authenticated: false }]) {
      expect(canEnterRound({ ...reader, ...change }, session, "s", false)).toBe(false);
    }
    expect(canEnterRound(reader, session, "other", false)).toBe(false);
    expect(canEnterRound(reader, { ...session, attendees: [{ membershipId: "me", participationStatus: "EXCLUDED" }] }, "s", false)).toBe(false);
  });

  it("counts deferred questions separately and sends only the selected identity and versions", () => {
    expect(counts(items)).toEqual({ discussed: 1, deferred: 1, pending: 1 });
    expect(commandFor("SELECT", live, items[1])).toEqual({ action: "SELECT", expectedVersion: 7,
      requestId: expect.any(String), questionId: "again", questionVersion: 3 });
    expect(commandFor("END", live)).toEqual({ action: "END", expectedVersion: 7, requestId: expect.any(String) });
  });

  it("keeps a newer command result while replacing changed text or removed questions", () => {
    expect(latestVersion(live, { ...live, version: 6 })).toBe(live);
    const empty = { ...live, current: null, questions: [] };
    expect(latestVersion(live, empty)).toBe(empty);
  });
});
