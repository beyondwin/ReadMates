import { expect, test } from "@playwright/experimental-ct-react";
import type { Locator } from "@playwright/test";
import { AvatarChip } from "@/shared/ui/avatar-chip";
import { BOOK_CLUB_AVATAR_KEYS, READER_PORTRAITS } from "./book-club-avatar";

const avatarSizes = [20, 22, 24, 26, 28, 32, 46, 52, 72];
const expectedAvatarRoleSizes = [
  { role: "navigation", desktop: 36, mobile: 36 },
  { role: "dense", desktop: 30, mobile: 30 },
  { role: "author", desktop: 36, mobile: 36 },
  { role: "member", desktop: 38, mobile: 34 },
  { role: "roster", desktop: 32, mobile: 38 },
  { role: "profile", desktop: 88, mobile: 64 },
  { role: "editor", desktop: 72, mobile: 72 },
  { role: "picker", desktop: 64, mobile: 58 },
] as const;

async function expectFrameFreeArtwork(avatar: Locator) {
  await expect(avatar).toHaveClass(/rm-avatar-chip--artwork/);
  await expect(avatar).not.toHaveAttribute("data-rsvp-status");
  await expect.poll(() => avatar.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      backgroundColor: style.backgroundColor,
      borderRadius: style.borderRadius,
      borderWidth: style.borderWidth,
      overflow: style.overflow,
    };
  })).toEqual({
    backgroundColor: "rgba(0, 0, 0, 0)",
    borderRadius: "0px",
    borderWidth: "0px",
    overflow: "visible",
  });
}

test("AvatarChip resolves every semantic role responsively", async ({ mount, page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const component = await mount(
    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: 16 }}>
      {expectedAvatarRoleSizes.map(({ role }) => (
        <AvatarChip
          avatarKey="banana-green-book"
          key={role}
          label=""
          name="회원"
          sizeRole={role}
        />
      ))}
    </div>,
  );

  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    for (const { role, ...sizes } of expectedAvatarRoleSizes) {
      const avatar = component.locator('[data-avatar-size-role="' + role + '"]');
      await expect(avatar).toHaveAttribute("data-avatar-size-role", role);
      expect((await avatar.boundingBox())?.width).toBe(
        viewport.width <= 768 ? sizes.mobile : sizes.desktop,
      );
    }
  }
});

async function correctlyCropped(images: Locator) {
  return images.evaluateAll((nodes) => nodes.every((node) => {
    if (!(node instanceof HTMLImageElement) || !node.complete || node.naturalWidth < 3 * 72) return false;
    const rect = node.getBoundingClientRect();
    const crop = node.parentElement!;
    const box = crop.getBoundingClientRect();
    const index = Number(new URL(node.src).hash.slice(1)) % 6;
    return box.width >= 20 && box.width === box.height && getComputedStyle(crop).overflow === "hidden"
      && rect.width === 3 * box.width && rect.height === 2 * box.height
      && box.left - rect.left === (index % 3) * box.width
      && box.top - rect.top === Math.floor(index / 3) * box.height
      && node.alt === "" && node.getAttribute("aria-hidden") === "true";
  }));
}

test("all persisted keys show one fully cropped portrait at every approved size", async ({ mount }, testInfo) => {
  const component = await mount(
    <div style={{ display: "grid", gap: 12, padding: 16 }}>
      {avatarSizes.map(size => (
        <div key={size} style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(12, max-content)" }}>
          {BOOK_CLUB_AVATAR_KEYS.map(key => <AvatarChip avatarKey={key} key={key} label="" name="회원" size={size} />)}
        </div>
      ))}
    </div>,
  );
  const images = component.locator("img");
  await expect(images).toHaveCount(30 * avatarSizes.length);
  await expectFrameFreeArtwork(component.locator(".rm-avatar-chip").first());
  await expect.poll(() => correctlyCropped(images)).toBe(true);
  await component.screenshot({ path: testInfo.outputPath("reader-portraits-all-sizes.png") });
});

test("each approved illustration contains visible ink inside its own cell", async ({ mount }, testInfo) => {
  const component = await mount(
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 256px)", gap: 12 }}>
      {READER_PORTRAITS.map(({ keys: [key] }) => <AvatarChip avatarKey={key} key={key} name="회원" size={256} />)}
    </div>,
  );
  const images = component.locator("img");
  await expect(images).toHaveCount(6);
  await expect.poll(() => correctlyCropped(images)).toBe(true);
  const ink = await images.evaluateAll(nodes => nodes.map(node => {
    const image = node as HTMLImageElement;
    const cell = Number(new URL(image.src).hash.slice(1)) % 6;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 100;
    const context = canvas.getContext("2d")!;
    const w = image.naturalWidth / 3;
    const h = image.naturalHeight / 2;
    context.drawImage(image, cell % 3 * w, Math.floor(cell / 3) * h, w, h, 0, 0, 100, 100);
    return context.getImageData(0, 0, 100, 100).data.filter((v, i) => i % 4 === 1 && v < 120).length;
  }));
  expect(new Set(ink).size).toBe(6);
  expect(ink.every(count => count > 500 && count < 8500)).toBe(true);
  await component.screenshot({ path: testInfo.outputPath("reader-portraits.png") });
});

test("the crop check catches a collapsed portrait even when its image loaded", async ({ mount }) => {
  const component = await mount(<AvatarChip avatarKey="banana-green-book" name="회원" size={32} />);
  const images = component.locator("img");
  await expect.poll(() => correctlyCropped(images)).toBe(true);
  await component.locator(".nr-portrait-crop").evaluate(element => { element.style.height = "0"; });
  expect(await correctlyCropped(images)).toBe(false);
});

test("AvatarChip keeps requested and default artwork frame-free through image fallback", async ({ mount, page }) => {
  await page.route("**/club.webp*", (route) => route.fulfill({ status: 404 }));

  const component = await mount(
    <AvatarChip avatarKey="banana-green-book" label="" name="회원" size={24} />,
  );

  await expect(component.locator("img")).toHaveAttribute("src", /letters\.webp#14$/);
  await expectFrameFreeArtwork(component);
  await expect.poll(() => component.locator("img").evaluate((image) => getComputedStyle(image).objectFit)).toBe("fill");
});

test("AvatarChip keeps a borderless neutral box after requested and fallback images fail", async ({ mount, page }) => {
  await page.route("**/club.webp*", (route) => route.fulfill({ status: 404 }));
  await page.route("**/letters.webp*", (route) => route.fulfill({ status: 404 }));

  const component = await mount(
    <AvatarChip avatarKey="banana-green-book" label="" name="회원" size={24} />,
  );

  await expect(component.locator("img")).toHaveCount(0);
  await expect(component).toBeVisible();
  await expectFrameFreeArtwork(component);
});

test("AvatarChip clears broken artwork when a saved key already uses the default portrait", async ({ mount, page }) => {
  await page.route("**/letters.webp*", (route) => route.fulfill({ status: 404 }));
  const component = await mount(
    <AvatarChip avatarKey="mushroom-green-book" name="독자" sizeRole="profile" />,
  );
  await expect(component.locator("img")).toHaveCount(0);
  await expect(component).toHaveAttribute("title", "독자");
});

test("AvatarPicker owns keyboard focus independently of the artwork", async ({ mount }) => {
  const component = await mount(
    <div className="rm-profile-editor">
      <button type="button" className="rm-avatar-picker__tile" aria-label="헤드폰, 헤드폰을 쓴 독자 선택" aria-pressed="true">
        <AvatarChip avatarKey="banana-green-book" name={null} label="" sizeRole="picker" />
      </button>
    </div>,
  );
  const selected = component.getByRole("button", { name: "헤드폰, 헤드폰을 쓴 독자 선택" });
  const avatar = selected.locator(".rm-avatar-chip");

  await selected.focus();
  await expect(selected).toBeFocused();
  await expectFrameFreeArtwork(avatar);
  expect(await selected.evaluate((element) => getComputedStyle(element).borderTopWidth)).toBe("2px");
  expect(await selected.evaluate((element) => getComputedStyle(element).outlineStyle)).not.toBe("none");
  expect(await selected.evaluate((element) => getComputedStyle(element).outlineWidth)).toBe("2px");
});
