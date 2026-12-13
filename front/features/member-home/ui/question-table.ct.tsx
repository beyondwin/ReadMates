import { expect, test } from "@playwright/experimental-ct-react";
import { QuestionTable } from "./question-table";

for (const width of [320, 390, 1360]) {
  test(`attending, unsure, declining and attending again preserve focus and row geometry at ${width}px`, async ({
    page,
    mount,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    const saved: string[] = [];
    await mount(
      <div className="nr-reader">
        <QuestionTable
          session={{
            bookTitle: "읽는 책",
            date: "2026-01-01",
            startTime: "20:00",
            myRsvpStatus: "NO_RESPONSE",
            myOneLineReview: null,
            myQuestions: [],
            board: { questions: [] },
          }}
          onRespond={async (status) => {
            saved.push(status);
          }}
        />
      </div>,
    );
    const trigger = page.locator(".nr-response > button");
    await page.evaluate(() => document.fonts.ready);
    await trigger.focus();
    const measure = () =>
      page.locator(".nr-table-end strong,.nr-response > button,.nr-write").evaluateAll((nodes) =>
        nodes.flatMap((node) => {
          const { x, y, width, height } = node.getBoundingClientRect();
          return [x, y, width, height];
        }),
      );
    const baseline = await measure();
    for (const name of ["참석", "아직 미정", "불참", "참석"]) {
      await trigger.press("Enter");
      await page.getByRole("dialog").getByRole("button", { name, exact: true }).click();
      await expect(trigger).toHaveText(name);
      await expect(trigger).toBeFocused();
      const positions = await measure();
      positions.forEach((value, i) => expect(Math.abs(value - baseline[i])).toBeLessThanOrEqual(1));
    }
    expect(saved).toEqual(["GOING", "MAYBE", "DECLINED", "GOING"]);
  });
}

test("question authors retain their club portraits when the selected question changes", async ({ mount, page }, info) => {
  const question = { authorName: "모래", authorShortName: "모", avatarKey: "mushroom-green-book", priority: 1, text: "다시 읽고 싶은 문장은 무엇인가요?", draftThought: null };
  await mount(
    <div className="nr-reader">
      <QuestionTable
        session={{
          bookTitle: "이번 모임에서 읽은 책", date: "2026-01-01", startTime: "20:00",
          myRsvpStatus: "GOING", myOneLineReview: null, myQuestions: [],
          board: { questions: [question, { ...question, authorName: "여울", avatarKey: "star-notebook", text: "언제 마음이 바뀌었나요?" }] },
        }}
        onRespond={async () => undefined}
      />
    </div>,
  );
  for (const width of [320, 390, 1360]) {
    await page.setViewportSize({ width, height: 850 });
    for (const [name, cell] of [["모래", "#14"], ["여울", "#7"]]) {
      const button = page.getByRole("button", { name, exact: true });
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "true");
      const crop = button.locator(".nr-portrait-crop");
      await expect(crop).toBeVisible();
      await expect.poll(() => crop.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThan(40);
      await expect(crop.locator("img")).toHaveAttribute("src", new RegExp(cell + "$"));
    }
    await page.screenshot({ path: info.outputPath("readers-" + width + ".png") });
  }
});
