import { describe, expect, it } from "vitest";
import { readmatesReturnState } from "../model/feedback-document-model";
import { readFeedbackReturnTarget } from "./feedback-route-continuity";

describe("readFeedbackReturnTarget", () => {
  it("preserves notification reflection return target", () => {
    expect(
      readFeedbackReturnTarget({
        readmatesReturnTo: "/app/notifications",
        readmatesReturnLabel: "지난 모임 회고",
      }),
    ).toEqual({
      href: "/app/notifications",
      label: "지난 모임 회고",
    });
  });

  it("preserves club-scoped notification return target", () => {
    expect(
      readFeedbackReturnTarget({
        readmatesReturnTo: "/clubs/reading-sai/app/notifications",
        readmatesReturnLabel: "지난 모임 회고",
      }),
    ).toEqual({
      href: "/clubs/reading-sai/app/notifications",
      label: "지난 모임 회고",
    });
  });

  it("keeps only the two meeting numbers across a document and its print view", () => {
    const position = {
      readmatesReturnTo: "/app/me/reflections",
      readmatesReturnLabel: "대화의 변화로 돌아가기",
      reflectionRounds: [1, 5],
    };
    const target = readFeedbackReturnTarget({ ...position, note: "개인 글" });
    expect(readmatesReturnState(target)).toEqual(position);
    for (const invalid of [[1, 1], [1], ["1", 3], [1, 2, 3], null, { body: "글" }]) {
      expect(readFeedbackReturnTarget({ ...position, reflectionRounds: invalid })).not.toHaveProperty("reflectionRounds");
    }
    expect(readFeedbackReturnTarget({ ...position, readmatesReturnTo: "/app/me" })).not.toHaveProperty("reflectionRounds");
  });

  it("rejects unsafe return targets", () => {
    expect(
      readFeedbackReturnTarget({
        readmatesReturnTo: "https://evil.example.com/app/notifications",
        readmatesReturnLabel: "지난 모임 회고",
      }),
    ).toEqual({
      href: "/app/archive?view=report",
      label: "모임 기록으로 돌아가기",
    });
  });
});
