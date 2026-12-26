import { expect, field, overflow, rows, side, test, total } from "./support/app";

test("every filter works at once, and lives in the address", async ({ page }) => {
  await page.goto("./");
  await expect(total(page)).toHaveText("33 grants");
  await expect(rows(page)).toHaveCount(30);
  await field(page, "Area").selectOption("deep-tech");
  await expect(rows(page)).toHaveCount(2);
  await expect(page).toHaveURL(/\/grants\/\?area=deep-tech$/);

  await field(page, "Search").pressSequentially("water");
  await expect(page.getByText("No grants match.")).toBeVisible();
  await field(page, "Area").selectOption({ label: "all areas" });
  await expect(rows(page)).toHaveCount(1);
  await expect(page).toHaveURL(/\/grants\/\?text=water$/);
  await page.reload();
  await expect(field(page, "Search")).toHaveValue("water");
  await expect(rows(page)).toHaveCount(1);
  // Typing is one step back, whatever its length.
  await page.goBack();
  await expect(field(page, "Search")).toHaveValue("water");
  await expect(field(page, "Area")).toHaveValue("deep-tech");
  await page.getByRole("link", { name: "Clear filters" }).click();
  await expect(field(page, "Search")).toHaveValue("");
  await expect(total(page)).toHaveText("33 grants");
  await expect(page).toHaveURL(/\/grants\/$/);

  const closes = field(page, "Closes").getByRole("option").nth(1);
  const inMonth = Number(/\((\d+)\)/.exec((await closes.textContent())!)![1]);
  await field(page, "Closes").selectOption({ index: 1 });
  await expect(total(page)).toHaveText(new RegExp(`^${inMonth} grants? `));
  await field(page, "Closes").selectOption({ index: 0 });
  await field(page, "Type").selectOption({ label: "EU call" });
  await field(page, "Sort by").selectOption({ label: "largest budgets" });
  await expect(page).toHaveURL(/kind=topic&sort=budget$/);
});

// How long drawing takes differs, so one of these comes in the middle of it.
for (const wait of [30, 80, 160]) {
  test(`quick changes all count, on a slow computer too, ${wait} ms apart`, async ({ page }) => {
    const slow = await page.context().newCDPSession(page);
    await page.goto("./?area=deep-tech");
    await expect(rows(page)).toHaveCount(2);
    await slow.send("Emulation.setCPUThrottlingRate", { rate: 10 });
    await page.evaluate(async (wait) => {
      const change = (name: string, value: string) => {
        const select = document.querySelector<HTMLSelectElement>(`select[name="${name}"]`)!;
        select.value = value;
        select.dispatchEvent(new Event("change", { bubbles: true }));
      };
      // Next.js writes the address of what it has drawn, even when a newer one stands there.
      const drawn = new Promise<void>((resolve) => {
        const write = window.history.replaceState;
        window.history.replaceState = function (...state) {
          window.history.replaceState = write;
          write.apply(this, state);
          resolve();
        };
      });
      change("area", "");
      await new Promise((resolve) => setTimeout(resolve, wait));
      change("kind", "topic");
      await drawn;
      change("sort", "budget");
    }, wait);
    await expect(page).toHaveURL(/\/grants\/\?kind=topic&sort=budget$/);
    await expect(field(page, "Area")).toHaveValue("");
    await expect(field(page, "Sort by")).toHaveValue("budget");
  });
}

test("a long list has pages", async ({ page, app }) => {
  const one = app.grants.find(({ id }) => id === "topic-cut-offs")!;
  app.grants.push(...Array.from({ length: 30 }, (_, i) => ({ ...one, id: `topic-more-${i}` })));
  await page.goto("./");
  await expect(rows(page)).toHaveCount(30);
  await page.getByRole("link", { name: "Next page" }).click();
  await expect(page).toHaveURL(/\/grants\/\?page=2$/);
  await expect(page.getByRole("heading", { name: "All grants" })).toBeInViewport();
  await page.getByRole("link", { name: "Next page" }).click();
  await expect(rows(page)).toHaveCount(3);
});

test("the opening search breaks the coin, names what it found, and leads to the list", async ({ page }) => {
  await page.goto("./");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("One piece of this could be yours");
  const opening = page.getByRole("region", { name: "All grants as a coin" });
  await expect(opening.getByRole("status")).toHaveText("This coin is made of 33 EU grants.");
  await field(page, "Type a topic and watch the coin break").pressSequentially("cut-off");
  await expect(opening.getByRole("status")).toHaveText("1 grant found");
  await expect(opening.getByRole("list", { name: "Found first" }).getByRole("link")).toHaveAttribute(
    "href",
    /grant\/\?id=topic-cut-offs$/,
  );
  await expect(field(page, "Search")).toHaveValue("cut-off");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "All grants" })).toBeInViewport();
  await expect(rows(page)).toHaveCount(1);
  await page.getByRole("link", { name: "Clear filters" }).click();
  await opening.getByRole("link", { name: "1 Cybersecurity" }).click();
  await expect(page).toHaveURL(/\/grants\/\?area=cybersecurity$/);
  await expect(rows(page)).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "All grants" })).toBeInViewport();
});

for (const [width, height] of [[1280, 640], [1280, 720], [1440, 860], [1440, 900], [360, 640], [390, 844]] as const) {
  test(`what was found stays clear of the search field at ${width}x${height}`, async ({ page, app }) => {
    const one = app.grants.find(({ id }) => id === "topic-cut-offs")!;
    const title = "A cut-off with a long title that needs more than one line beside the coin on every screen";
    app.grants.push(...Array.from({ length: 6 }, (_, i) => ({ ...one, id: `topic-long-${i}`, title })));
    await page.setViewportSize({ width, height });
    await page.goto("./");
    await field(page, "Type a topic and watch the coin break").fill("cut-off");
    const names = page.getByRole("list", { name: "Found first" });
    await expect(names).toBeVisible();
    const list = (await names.boundingBox())!;
    const label = (await page.getByText("Type a topic and watch the coin break").boundingBox())!;
    expect(list.y + list.height).toBeLessThanOrEqual(label.y);
  });
}

test("the top of the page and the list always say the same", async ({ page }) => {
  await page.goto("./");
  await field(page, "Closes").selectOption({ index: 1 });
  await expect(total(page)).toHaveText(/ closing /);
  const { count } = (/^(?<count>\d+) grants?/.exec((await total(page).textContent())!) as RegExpExecArray).groups!;
  const opening = page.getByRole("region", { name: "All grants as a coin" });
  await expect(opening.getByRole("status")).toHaveText(new RegExp(`^${count} grants? found$`));
  // A month that is over, from an old link, can be taken out again.
  await page.goto("./?month=2025-01");
  await expect(field(page, "Closes")).toHaveValue("2025-01");
  await field(page, "Closes").selectOption({ label: "any time" });
  await expect(total(page)).toHaveText("33 grants");
});

test("nothing is said to be missing while the grants are on their way", async ({ page }) => {
  let letGo = () => {};
  const gate = new Promise<void>((resolve) => (letGo = resolve));
  await page.route("**/grants/data/grants.json", async (route) => {
    await gate;
    await route.fallback();
  });
  await page.goto("./?area=space");
  await expect(page.getByText("Loading the grants…")).toBeVisible();
  await expect(page.getByText("No grant matches.")).toHaveCount(0);
  letGo();
  await expect(rows(page)).toHaveCount(1);
});

test("without the coin, no words speak of it", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto("./");
  await expect(page.getByRole("heading", { name: "Pick an area" })).toBeVisible();
  await field(page, "Type a topic").fill("cut-off");
  await expect(rows(page)).toHaveCount(1);
});

test("the keyboard always shows where it is", async ({ page }) => {
  await page.goto("./");
  await expect(rows(page).first()).toBeVisible();
  for (const target of [field(page, "Search"), field(page, "Area"), rows(page).first().getByRole("link")]) {
    await page.keyboard.press("Tab");
    await target.focus();
    const shown = await target.evaluate((element) =>
      [element, element.closest(".blank, .note")].some((one) => one && getComputedStyle(one).outlineStyle === "solid"),
    );
    expect(shown).toBe(true);
  }
});

test("the coin is drawn, moves, and opens a grant", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 900, height: 500 });
  await page.goto("./");
  const coin = page.getByTestId("coin");
  const picture = async () => (await coin.screenshot()).toString("base64");
  const first = await picture();
  await expect.poll(picture).not.toBe(first);
  // Without movement, every grant keeps its place.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  const tip = page.locator("[aria-hidden]", { has: coin }).getByText(/Closes|No date/);
  const box = (await coin.boundingBox())!;
  await expect(async () => {
    for (let x = 0.55; x < 0.9; x += 0.02) {
      await page.mouse.move(box.x + box.width * x, box.y + box.height * 0.45);
      if (await tip.isVisible()) return;
    }
    throw new Error("No grant under the mouse");
  }).toPass();
  await page.mouse.down();
  await page.mouse.up();
  await expect(page).toHaveURL(/\/grants\/grant\/\?id=/);
});

test("the coin comes back after the graphics card was lost", async ({ page }) => {
  await page.goto("./");
  const coin = page.getByTestId("coin");
  const size = async () => (await coin.screenshot({ style: "h1, form, header { visibility: hidden }" })).length;
  await expect.poll(size).toBeGreaterThan(30_000);
  const lost = await coin.evaluateHandle((canvas: HTMLCanvasElement) => {
    const extension = canvas.getContext("webgl2")!.getExtension("WEBGL_lose_context")!;
    extension.loseContext();
    return extension;
  });
  await expect.poll(size).toBeLessThan(30_000);
  await lost.evaluate((extension) => extension.restoreContext());
  await expect.poll(size).toBeGreaterThan(30_000);
});

test("a word that is only in the description is found", async ({ page, app }) => {
  app.grants[0]!.descriptionHtml = `<p>${"filler ".repeat(80)} photosynthesis</p>`;
  await page.goto("./?text=photosynthesis");
  await expect(rows(page)).toHaveCount(1);
});

test("the side window opens beside the list, and closes in three ways", async ({ page }) => {
  await page.goto("./?area=all");
  const link = page.getByRole("link", { name: "Several cut-off dates" });
  const open = async () => {
    await link.click();
    await expect(side(page).getByRole("heading", { name: "Several cut-off dates" })).toBeVisible();
  };
  await open();
  await expect(page).toHaveURL(/area=all&grant=topic-cut-offs$/);
  await expect(rows(page).first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(side(page)).toHaveCount(0);
  await expect(link).toBeFocused();
  await open();
  await page.goBack();
  await expect(side(page)).toHaveCount(0);
  await open();
  await page.getByRole("link", { name: "Open full page" }).click();
  await expect(page).toHaveURL(/\/grants\/grant\/\?id=topic-cut-offs$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Several cut-off dates");
  await expect(page).toHaveTitle("Several cut-off dates | Grants Assistant");
});

test("old data and a missing source are announced", async ({ page, app }) => {
  app.list.missedEit = true;
  await page.goto("./");
  await expect(page.getByText(/could not read the EIT website/)).toBeVisible();
  app.list.searchDown = {
    topicsFrom: "2026-12-26T12:00:00Z",
    othersFrom: "2026-12-23T12:00:00Z",
  };
  await page.reload();
  const missed = page.getByText("The search of the EU portal did not answer");
  await expect(missed).toContainText("EU calls is from 26 December 2026");
  await expect(missed).toContainText("outside the EU are from 23 December 2026");
  await expect(missed).toContainText("could not read the EIT website");
  app.list.refreshedAt = new Date(Date.now() - 73 * 3_600_000).toISOString();
  await page.reload();
  await expect(page.getByText(/may be out of date/)).toBeVisible();
  await expect(missed).toContainText("EU calls is from 26 December 2026");
});

test("a grant or a page that is not there is told", async ({ page }) => {
  for (const id of ["topic-nothing", "../grants", ""]) {
    await page.goto(`./grant/?id=${id}`);
    await expect(page.getByRole("heading", { name: "Grant not found" })).toBeVisible();
  }
  await page.goto("./nowhere/");
  await expect(page.getByRole("link", { name: "Grants overview" })).toBeVisible();
  await page.goto("./idea/?id=x");
  await expect(page.getByRole("heading", { name: "Idea not found" })).toBeVisible();
});

test("grants that cannot be loaded are told", async ({ page }) => {
  await page.route("**/grants/data/grants.json", (route) => route.fulfill({ status: 503 }));
  await page.goto("./");
  await expect(page.getByRole("alert").filter({ hasText: "could not be loaded" })).toBeVisible();
});

test("nothing is wider than a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of ["./", "./?grant=topic-cut-offs", "./match/", "./privacy/"]) {
    await page.goto(path);
    await expect(page.getByRole("heading").first()).toBeVisible();
    expect(await overflow(page), path).toBeLessThanOrEqual(0);
  }
});
