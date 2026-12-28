import { readFile } from "node:fs/promises";
import { addKey, describeIdea, expect, fakeKey, field, matchOnce, rows, side, test } from "./support/app";

const quote = "Sample conditions: any legal entity may apply";
const passage = { text: "Anybody.", quote };

test("the whole way from an idea to a checked grant", async ({ page, app }) => {
  await page.goto("./match/");
  await addKey(page);
  const letGo = app.hold();
  app.replies.push(
    { numbers: [1, 2, 3] },
    { grants: [judgedYes(1), judgedYes(2)] },
  );
  await describeIdea(page);
  const find = page.getByRole("button", { name: "Find grants" });
  await find.click();
  await expect(page.getByText(/Reading the grants…/)).toBeVisible();
  // A second press asks nothing.
  await expect(find).toBeDisabled();
  await find.click({ force: true });
  letGo();
  await expect(side(page).getByRole("heading", { name: "Good fits (2)" })).toBeVisible();
  expect(app.asked.map(({ model }) => model)).toEqual(["gemini-3.5-flash-lite", "gemini-helium"]);
  expect(app.asked[1]!.prompt).toContain("Montenegro is associated");
  await expect(page.getByTestId("allowance")).toContainText("19 of 20");
  await expect(page.getByTestId("allowance")).toContainText("499 of 500");

  // Its grant opens in the same window, and the key is still there.
  await side(page).getByRole("link", { name: /^See details/ }).first().click();
  app.replies.push({
    conditions: [
      { kind: "organisation", condition: "Be a legal entity", quote, applicantSays: null, answer: "unclear", note: "Are you registered?" },
    ],
  });
  await side(page).getByRole("button", { name: "Check every condition" }).click();
  await expect(side(page).getByText(/Nothing rules you out so far/)).toBeVisible();
  const full = await side(page).getByRole("link", { name: "Open full page" }).getAttribute("href");
  const grantAddress = new URL(full!, page.url()).href;
  await side(page).getByRole("link", { name: "Back to the idea" }).click();
  await side(page).getByRole("link", { name: "Open full page" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Grants for an idea");

  // All of it is still there later, but the key is not: this address is shared with other sites.
  await page.goto("./match/");
  await expect(field(page, "Gemini API key")).toBeVisible();
  await expect(page.getByRole("list", { name: "Your ideas" }).getByRole("listitem")).toHaveCount(1);
  // Neither is the check lost without a key.
  await page.goto(grantAddress);
  await field(page, "Checks of your ideas").selectOption({ index: 1 });
  await expect(page.getByText(/Nothing rules you out so far/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Check/ })).toHaveCount(0);
  const kept = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));
  expect(kept).not.toContain(fakeKey);
});
const judgedYes = (number: number) => ({
  number, canApply: "yes", quote, fit: "good", why: "Why", nextStep: "Step", watchOut: null,
});

test("a grant is summarised, and gives an idea to start from", async ({ page, app }) => {
  await page.goto("./?area=all&grant=topic-cut-offs");
  const details = side(page);
  await expect(details.getByRole("button", { name: /Summarise|Suggest/ })).toHaveCount(0);
  await details.getByText("Add your Gemini key", { exact: true }).click();
  await addKey(details);
  app.replies.push({
    funds: "Tools for museums.", whoCanApply: passage, outsideEu: null, amount: null, costs: null,
    duration: null, conditions: [passage], unclear: [],
  });
  await details.getByRole("button", { name: "Summarise in plain language" }).click();
  await expect(details.getByText("Tools for museums.")).toBeVisible();
  app.replies.push({
    notForStartups: null,
    ideas: [{
      name: "Damage finder", sector: "Culture, media and games", description: "Finds damage in paintings.",
      customer: "Museums.", fits: "It pays.", quote, hardest: "Finding one.",
    }],
  });
  await details.getByRole("button", { name: "Suggest venture ideas" }).click();
  await details.getByRole("link", { name: "Start from this idea" }).click();
  await expect(page).toHaveURL(/\/grants\/match\/\?start=topic-cut-offs/);
  await expect(page.getByText(/This idea was written by AI for “Several cut-off dates”/)).toBeVisible();
  await expect(field(page, "The idea")).toHaveValue("Finds damage in paintings.");
  await expect(page.getByText("it ends in 9876")).toBeVisible();
});

test("a problem is told, and the form keeps what was written", async ({ page, app }) => {
  await page.goto("./match/");
  await describeIdea(page);
  await page.getByRole("button", { name: "Find grants" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /key/i })).toBeVisible();
  await addKey(page);
  app.replies.push({ status: 403, error: { code: "permission_denied" } });
  await page.getByRole("button", { name: "Find grants" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /did not accept|refused|key/i })).toBeVisible();
  await expect(field(page, "The idea")).toHaveValue(/old paintings/);
  await page.getByRole("link", { name: "Grants overview" }).click();
  await page.getByRole("link", { name: "Match your idea" }).click();
  await expect(field(page, "The idea")).toHaveValue(/old paintings/);
  await expect(field(page, "Country where it is registered")).toHaveValue("ME");
});

test("ideas go to a file and back, and can be deleted", async ({ page, app }) => {
  await page.goto("./match/");
  await addKey(page);
  await matchOnce(page, app);
  await side(page).getByRole("link", { name: "Close" }).click();
  const saving = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save all ideas to a file" }).click();
  const file = await (await saving).path();
  expect(await readFile(file, "utf8")).not.toContain(fakeKey);

  await page.getByRole("list", { name: "Your ideas" }).getByRole("link").click();
  const markdown = page.waitForEvent("download");
  await side(page).getByRole("button", { name: "Download" }).click();
  expect(await readFile(await (await markdown).path(), "utf8")).toContain("Country: Montenegro");
  await side(page).getByText("Delete this idea").click();
  await side(page).getByRole("button", { name: /Yes, delete it/ }).click();
  await expect(page.getByText(/^None yet/)).toBeVisible();

  const input = field(page, "Add ideas from a file");
  await input.setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from("no") });
  await expect(page.getByText("This file has no ideas that this page can read.")).toBeVisible();
  await input.setInputFiles({ name: "x.json", mimeType: "application/json", buffer: await readFile(file) });
  await expect(page.getByText("1 idea was added.")).toBeVisible();
  await expect(page.getByRole("list", { name: "Your ideas" }).getByRole("listitem")).toHaveCount(1);
});

test("the page may only talk to Google, the counter and its own address", async ({ page, app }) => {
  await page.goto("./?area=all");
  await expect(rows(page).first()).toBeVisible();
  const refused = await page.evaluate(async () => {
    const seen = new Promise<string>((resolve) =>
      document.addEventListener("securitypolicyviolation", (event) => resolve(event.effectiveDirective)),
    );
    await fetch("https://example.com/").catch(() => {});
    return seen;
  });
  expect(refused).toBe("connect-src");
  const policy = await page.locator("meta[http-equiv=Content-Security-Policy]").getAttribute("content");
  const rules = policy!.split("; ").filter((rule) => !rule.startsWith("script-src"));
  expect(rules).toEqual([
    "default-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "connect-src 'self' https://generativelanguage.googleapis.com https://counter.example/count",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ]);
  expect(policy).toMatch(/script-src 'self'( 'sha256-[\w+/=]+')+;/);
  const ran = await page.evaluate(async () => {
    const script = document.createElement("div");
    script.innerHTML = '<img src="data:," onerror="window.ran = true">';
    const inline = document.createElement("script");
    inline.textContent = "window.ran = true";
    document.body.append(script, inline);
    await new Promise((resolve) => setTimeout(resolve, 300));
    return "ran" in window;
  });
  expect(ran).toBe(false);
  // The browser stopped it before it could leave.
  expect(app.problems.splice(0).join()).not.toContain("Request to");
});
