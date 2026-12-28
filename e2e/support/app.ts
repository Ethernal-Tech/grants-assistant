import { expect, test as plain, type Locator, type Page } from "@playwright/test";
import { counter } from "../../playwright.config";
import { searchWords, summaryOf } from "../../scripts/write-grants";
import type { GrantList } from "../../src/lib/data";
import type { Area } from "../../src/lib/grants/areas";
import { sampleGrants } from "../../src/lib/grants/samples";
import type { Grant } from "../../src/lib/grants/types";

// Not a real key. No request leaves the computer: whatever is not answered here fails the test.
export const fakeKey = "e2e-only-not-a-real-key-9876";

const areas: Record<string, Area[]> = {
  "topic-cut-offs": ["cybersecurity", "chips"],
  "topic-theme-1": ["space"],
  "topic-due-today": ["open"],
};

interface Asked {
  model: string;
  prompt: string;
}
type Reply = object | { status: number; error: object };

export interface App {
  /** Changes the sample grants, before the page is opened. */
  grants: Grant[];
  list: Omit<GrantList, "grants">;
  /** The answers of the AI, in order. */
  replies: Reply[];
  asked: Asked[];
  /** What the counter of visits was told. */
  counted: Record<string, string>[];
  /** Errors of the page. A test that wants one takes it out. */
  problems: string[];
  /** Holds back the answers of the AI until it is called. */
  hold: () => () => void;
}

export const test = plain.extend<{ app: App }>({
  app: [
    async ({ page }, provide) => {
      let gate = Promise.resolve();
      const app: App = {
        grants: sampleGrants(new Date()),
        list: { refreshedAt: new Date().toISOString(), missedEit: false },
        replies: [],
        asked: [],
        counted: [],
        problems: [],
        hold: () => {
          let open = () => {};
          gate = new Promise((resolve) => (open = resolve));
          return open;
        },
      };
      const { problems } = app;
      page.on("pageerror", (error) => problems.push(`${error}`));
      page.on("console", (message) => {
        // Such as a request that the page's policy refuses.
        if (message.type() === "error" && !/status of (4|5)\d\d/.test(message.text())) {
          problems.push(message.text());
        }
      });
      await page.route(
        (url) => url.hostname !== "localhost",
        (route) => {
          problems.push(`Request to ${route.request().url()}`);
          return route.abort();
        },
      );
      await page.route(`${counter}?*`, (route) => {
        const request = route.request();
        const { rnd, ...values } = Object.fromEntries(new URL(request.url()).searchParams);
        expect(rnd).toMatch(/^[a-z0-9]+$/);
        expect(request.postData()).toBeNull();
        expect(request.headers()).not.toHaveProperty("referer");
        app.counted.push(values);
        return route.fulfill({ body: "" });
      });
      await page.route("https://generativelanguage.googleapis.com/**", async (route) => {
        const request = route.request();
        const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
        if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
        expect(request.headers()["x-goog-api-key"]).toBe(fakeKey);
        expect(request.url()).not.toContain(fakeKey);
        const body = request.postDataJSON();
        app.asked.push({ model: body.model, prompt: body.input[0].text });
        const reply = app.replies.shift();
        await gate;
        if (!reply) problems.push("One question too many for the AI");
        if (!reply || "error" in reply) {
          const { status = 500, ...json } = (reply ?? {}) as { status?: number };
          return route.fulfill({ status, headers: cors, json });
        }
        return route.fulfill({
          headers: cors,
          json: {
            status: "completed",
            steps: [{ type: "model_output", content: [{ type: "text", text: JSON.stringify(reply) }] }],
            usage: { total_input_tokens: 1_000, total_output_tokens: 200, total_thought_tokens: 34 },
          },
        });
      });
      await page.route("**/grants/data/**", (route) => {
        const file = new URL(route.request().url()).pathname.split("/data/")[1]!;
        if (file === "words.json") return route.fulfill({ json: searchWords(app.grants) });
        if (file === "grants.json") {
          const grants = app.grants.map((grant) => summaryOf(grant, areas[grant.id] ?? null));
          return route.fulfill({ json: { ...app.list, grants } });
        }
        const grant = app.grants.find(({ id }) => file === `grants/${id}.json`);
        return route.fulfill(grant ? { json: grant } : { status: 404, body: "" });
      });
      await provide(app);
      expect(problems).toEqual([]);
      expect(app.replies).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

export const field = (page: Page | Locator, name: string) => page.getByLabel(name, { exact: true });
export const rows = (page: Page) =>
  page.getByRole("list", { name: "Grants", exact: true }).getByRole("listitem");
/** How many the filters leave, on all pages of the list. */
export const total = (page: Page) => page.getByRole("status").filter({ hasText: /^\d+ grants?( closing| with no|$)/ });
export const side = (page: Page) => page.getByRole("complementary");

export async function addKey(page: Page | Locator): Promise<void> {
  await field(page, "Gemini API key").fill(fakeKey);
  await page.getByRole("checkbox", { name: /18 or older/ }).check();
  await page.getByRole("button", { name: "Save the key" }).click();
  await expect(page.getByText("it ends in 9876").or(page.getByText("left today:")).first()).toBeVisible();
}

export async function describeIdea(page: Page): Promise<void> {
  await field(page, "Organisation type").selectOption({ index: 1 });
  await field(page, "Country where it is registered").selectOption({ label: "Montenegro" });
  await field(page, "Field or sector").selectOption({ label: "Software and data" });
  await field(page, "Stage").selectOption({ index: 1 });
  await field(page, "Funding needed").selectOption({ index: 1 });
  await field(page, "The idea").fill("A tool that finds damage in old paintings.");
}

export const judged = (number: number, changes: object = {}) => ({
  number,
  canApply: "unclear",
  quote: null,
  fit: "good",
  why: `Why ${number}`,
  nextStep: `Step ${number}`,
  watchOut: null,
  ...changes,
});

/** The numbers that grants have in the first question are known only once it is asked. */
export async function matchOnce(page: Page, app: App): Promise<void> {
  app.replies.push(
    { numbers: [1, 2, 3] },
    { grants: [judged(1), judged(2, { fit: "partial" }), judged(3, { fit: "poor" })] },
  );
  await describeIdea(page);
  await page.getByRole("button", { name: "Find grants" }).click();
  await expect(side(page).getByRole("heading", { name: "Good fits (1)" })).toBeVisible();
}

export const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
