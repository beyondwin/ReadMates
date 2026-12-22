import { describe, expect, it } from "vitest";
import { closingReturnSearch, closingReturnState } from "./closing-return";

const sessionId = "00000000-0000-4000-8000-000000000026";
const otherSessionId = "00000000-0000-4000-8000-000000000027";

describe("closing return", () => {
  it("keeps the case and its filters for the same club and session", () => {
    const state = closingReturnState("club-1", sessionId, {
      caseId: "case-1",
      filter: { states: ["OPEN", "SNOOZED"], severities: ["CRITICAL"], sources: ["CLOSING_RISK"], assignee: "ME", cursor: "next" },
    });
    const search = closingReturnSearch(state, "club-1", sessionId);
    expect(Object.fromEntries(new URLSearchParams(search ?? ""))).toEqual({
      case: "case-1", state: "open,snoozed", severity: "critical", source: "closing_risk", assignee: "me", cursor: "next",
    });
  });

  it("returns to the unassigned list", () => {
    const state = closingReturnState("club-1", sessionId, {
      caseId: "case-1", filter: { states: ["OPEN"], assignee: "UNASSIGNED" },
    });
    expect(closingReturnSearch(state, "club-1", sessionId)).toBe("case=case-1&state=open&assignee=unassigned");
  });

  it("does not follow a case into another club or session", () => {
    const state = closingReturnState("club-1", sessionId, { caseId: "case-1", filter: {} });
    expect(closingReturnSearch(state, "club-2", sessionId)).toBeNull();
    expect(closingReturnSearch(state, "club-1", otherSessionId)).toBeNull();
    expect(closingReturnSearch(state, "club-1", null)).toBeNull();
  });

  it.each([
    null, undefined, "case=case-1", {}, { listSearch: "case=case-1" }, { closingReturn: null },
    { closingReturn: { clubId: "club-1", sessionId } },
    { closingReturn: { clubId: "club-1", sessionId, search: 1 } },
    { closingReturn: { clubId: "club-1", sessionId, search: "" } },
    { closingReturn: { clubId: "club-1", sessionId, search: "state=open" } },
    { closingReturn: { clubId: "club-1", sessionId, search: "https://example.test/?case=case-1" } },
    { closingReturn: { clubId: "club-1", sessionId, search: "case=../clubs/other" } },
  ])("ignores a state that does not name a case (%j)", (state) => {
    expect(closingReturnSearch(state, "club-1", sessionId)).toBeNull();
  });

  it("drops parameters that the queue does not own", () => {
    const search = "case=case-1&state=open,invalid&next=https://example.test&onboarding=1&view=list";
    expect(closingReturnSearch({ closingReturn: { clubId: "club-1", sessionId, search } }, "club-1", sessionId))
      .toBe("case=case-1&state=open");
  });
});
