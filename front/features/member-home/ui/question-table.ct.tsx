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
    if (width === 390) {
      const write = await page.getByRole("link", { name: "질문 쓰기", exact: true }).boundingBox();
      expect(write?.width).toBeCloseTo(115, 0);
      expect(write?.height).toBeGreaterThanOrEqual(44);
    }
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

test("an unanswered invitation outranks writing without overflowing or shrinking touch targets", async ({ mount, page }, info) => {
  const table = (myRsvpStatus: "NO_RESPONSE" | "GOING") => (
    <div className="nr-reader">
      <QuestionTable
        session={{
          bookTitle: "이번 모임에서 함께 읽는 책", date: "2026-01-01", startTime: "20:00",
          locationLabel: "온라인", questionDeadlineAt: "2025-12-31T14:59:00Z",
          myRsvpStatus, myOneLineReview: null, myQuestions: [], board: { questions: [] },
        }}
        onRespond={async () => undefined}
      />
    </div>
  );
  const component = await mount(table("NO_RESPONSE"));
  const write = page.locator(".nr-table-end .nr-write");
  const respond = page.locator(".nr-response > button");
  const background = () => write.evaluate(node => getComputedStyle(node).backgroundColor);
  const fill = () => respond.evaluate(node => getComputedStyle(node, "::before").backgroundColor);
  await expect.poll(background).toBe("rgba(0, 0, 0, 0)");
  const accent = await fill();
  expect(accent).not.toBe("rgba(0, 0, 0, 0)");
  for (const width of [320, 390, 768, 1360]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(page.getByText(/^질문 마감 지남/)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    expect((await respond.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    expect((await write.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await page.screenshot({ path: info.outputPath("respond-" + width + ".png") });
  }
  await component.update(table("GOING"));
  await expect.poll(background).toBe(accent);
});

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

test("a single question keeps the same tab position as the shared lines", async ({ mount, page }) => {
  const question = {
    authorName: "모래", authorShortName: "모", avatarKey: "star-notebook", priority: 1,
    text: "어떤 장면이 기억에 남았나요?", draftThought: null,
  };
  await mount(
    <div className="nr-reader">
      <QuestionTable
        session={{
          bookTitle: "이번 모임의 책", date: "2026-01-01", startTime: "20:00",
          myRsvpStatus: "GOING", myOneLineReview: null, myQuestions: [],
          board: { questions: [question] },
        }}
        linesPanel={<section className="nr-lines"><h1>모두의 한줄평</h1></section>}
        onRespond={async () => undefined}
      />
    </div>,
  );
  await page.evaluate(() => document.fonts.ready);
  const lines = page.getByRole("button", { name: "한줄평", exact: true });
  const top = () => lines.evaluate(button => button.getBoundingClientRect().top);
  for (const width of [320, 390, 768, 1024, 1360]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(page.getByRole("button", { name: "다음 질문" })).toHaveCount(0);
    const before = await top();
    await lines.press("Enter");
    await expect(lines).toBeFocused();
    await expect(page.getByRole("heading", { name: "모두의 한줄평" })).toBeVisible();
    expect(Math.abs(await top() - before)).toBeLessThanOrEqual(1);
    await page.getByRole("button", { name: "모임 질문" }).press("Enter");
    await expect(page.getByRole("heading")).toHaveText(question.text);
    expect(Math.abs(await top() - before)).toBeLessThanOrEqual(1);
  }
});
