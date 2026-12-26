import type { Locator } from "@playwright/test";
import { expect, field, overflow, rows, test } from "./support/app";

const places = {
  "./": ["Area", "Closes", "Programme", "Type", "Status", "Sort by"],
  "./match/": [
    "Organisation type",
    "Country where it is registered",
    "Field or sector",
    "Stage",
    "Funding needed",
  ],
};

/** The lowest contrast between the words of a choice and what is behind them. */
const contrast = (options: Locator) =>
  options.evaluateAll((all) => {
    const light = (color: string) => {
      const [red, green, blue, alpha = 1] = color.match(/[\d.]+/g)!.map(Number);
      if (alpha !== 1) throw new Error(`Not known what is behind: ${color}`);
      const [r, g, b] = [red!, green!, blue!].map((part) => {
        const share = part / 255;
        return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const each = all.map((option) => {
      const { color, backgroundColor } = getComputedStyle(option);
      const [dark, bright] = [light(color), light(backgroundColor)].sort((a, b) => a - b);
      return (bright! + 0.05) / (dark! + 0.05);
    });
    return Math.min(...each);
  });

for (const [place, labels] of Object.entries(places)) {
  test(`every choice can be read while the mouse is on the words, on ${place}`, async ({ page }) => {
    await page.goto(place);
    for (const label of labels) {
      await field(page, label).hover();
      expect(await contrast(field(page, label).locator("option")), label).toBeGreaterThan(4.5);
    }
  });

  for (const [width, height] of [
    [1280, 800],
    [390, 800],
    [900, 420],
  ] as const) {
    test(`every list opens inside a window of ${width} × ${height}, on ${place}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(place);
      for (const label of labels) {
        const select = field(page, label);
        await select.click();
        const first = select.locator("option:enabled").first();
        await expect(first, label).toBeInViewport({ ratio: 1 });
        const box = (await first.boundingBox())!;
        expect(box.x, label).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, label).toBeLessThanOrEqual(width);
        expect(await overflow(page), label).toBe(0);
        await page.keyboard.press("Escape");
        await expect(first, label).toBeHidden();
      }
    });
  }
}

test("a choice is made with the mouse", async ({ page }) => {
  await page.goto("./");
  await expect(rows(page)).toHaveCount(30);
  await field(page, "Area").click();
  const choice = field(page, "Area").locator("option[value=deep-tech]");
  await choice.hover();
  expect(await contrast(choice)).toBeGreaterThan(4.5);
  await choice.click();
  await expect(choice).toBeHidden();
  await expect(rows(page)).toHaveCount(2);
  await expect(page).toHaveURL(/\/grants\/\?area=deep-tech$/);
});

test("a choice is made with the keys", async ({ page }) => {
  await page.goto("./match/");
  const country = field(page, "Country where it is registered");
  await country.focus();
  await page.keyboard.press("Space");
  await expect(country.locator("option:enabled").first()).toBeVisible();
  await page.keyboard.type("Monte");
  await page.keyboard.press("Enter");
  await expect(country.locator("option:enabled").first()).toBeHidden();
  await expect(country.locator("option:checked")).toHaveText("Montenegro");
  // The words of the sentence follow.
  await expect(page.locator(".blank > span").filter({ hasText: "Montenegro" })).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(field(page, "Field or sector")).toBeFocused();
});
