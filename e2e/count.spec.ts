import type { Page } from "@playwright/test";
import { counter } from "../playwright.config";
import { addKey, describeIdea, expect, field, rows, test } from "./support/app";

/** Tests are not counted. These want to be. */
const asVisitor = (page: Page, signal = false) =>
  page.addInitScript((isPrivate) => {
    Object.defineProperty(navigator, "webdriver", { value: false });
    Object.defineProperty(navigator, "globalPrivacyControl", { value: isPrivate });
  }, signal);

test("a visit is counted, without what was searched or opened", async ({ page, app }) => {
  await asVisitor(page);
  await page.goto("./?text=water", { referer: "https://www.linkedin.com/feed/?user=me" });
  await expect(rows(page)).toHaveCount(1);
  await field(page, "Search").fill("");
  await rows(page).first().getByRole("link").click();
  await expect(page).toHaveURL(/grant=/);
  await page.getByRole("link", { name: "Match your idea" }).first().click();
  await expect(field(page, "The idea")).toBeVisible();
  await expect.poll(() => app.counted).toEqual([{ p: "/", r: "https://www.linkedin.com" }, { p: "/match" }]);
});

test("a page that is not there is counted without its name", async ({ page, app }) => {
  await asVisitor(page);
  await page.goto("./my-secret/");
  await expect.poll(() => app.counted).toEqual([{ p: "/404" }]);
});

test("a question to the AI is counted, without the question", async ({ page, app }) => {
  await asVisitor(page);
  app.replies.push({ status: 403, error: { code: "permission_denied" } });
  await page.goto("./match/");
  await describeIdea(page);
  // Nothing is asked without a key.
  await page.getByRole("button", { name: "Find grants" }).click();
  await expect(page.getByText("Add your Gemini key first.")).toBeVisible();
  await expect.poll(() => app.counted).toEqual([{ p: "/match" }]);
  await addKey(page);
  await page.getByRole("button", { name: "Find grants" }).click();
  await expect.poll(() => app.counted).toEqual([{ p: "/match" }, { p: "AI: match", e: "true" }]);
  await expect(page.getByRole("button", { name: "Find grants" })).toHaveAttribute("aria-disabled", "false");
});

test("tests, and visitors who ask for privacy, are not counted", async ({ page, app }) => {
  await page.goto("./");
  await expect(rows(page)).toHaveCount(30);
  await asVisitor(page, true);
  await page.goto("./match/");
  await expect(field(page, "The idea")).toBeVisible();
  await page.waitForTimeout(300);
  expect(app.counted).toEqual([]);
});

test("the site works when the counter is blocked", async ({ page, app }) => {
  await asVisitor(page);
  await page.route(`${counter}?*`, (route) => route.abort());
  await page.goto("./");
  await expect(rows(page)).toHaveCount(30);
  await expect.poll(() => app.problems).toEqual([expect.stringContaining("ERR_FAILED")]);
  app.problems.length = 0;
  await field(page, "Area").selectOption("deep-tech");
  await expect(rows(page)).toHaveCount(2);
});
