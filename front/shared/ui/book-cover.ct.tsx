import { expect, test } from "@playwright/experimental-ct-react";
import { BookCover } from "@/shared/ui/book-cover";

test("BookCover renders the text fallback when no image is provided", async ({ mount }) => {
  const theme = await mount(
    <div className="nr-reader nr-member">
      <BookCover title="달까지 가자" author="장류진" width={120} />
    </div>,
  );
  const component = theme.locator(":scope > *");
  await expect(component).toHaveScreenshot("book-cover-fallback.png");
});
