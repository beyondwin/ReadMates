import { expect, it } from "vitest";
import { buildQuestionPayload, normalizeInitialQuestionInputs } from "./current-session-form-model";

it("keeps the originating IDs when identical questions are reordered and one is edited", () => {
  const rows = normalizeInitialQuestionInputs([
    { priority: 1, questionId: "a", text: "누가 읽나요?" },
    { priority: 2, questionId: "b", text: "누가 읽나요?" },
  ]);
  expect(buildQuestionPayload([rows[1], { ...rows[0], text: " 어떻게 읽나요? " }])).toEqual([
    { priority: 1, questionId: "b", text: "누가 읽나요?" },
    { priority: 2, questionId: "a", text: "어떻게 읽나요?" },
  ]);
});
