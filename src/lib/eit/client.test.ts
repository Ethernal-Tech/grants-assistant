import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { fetchEitGrants } from "./client";

const site = "https://www.eit.europa.eu";
const list = `${site}/our-activities/opportunities`;

// The markup of the real pages in December 2026, without what is not read.
const row = (slug: string, title: string, start: string, end: string) => `
  <div class="sticky-0 views-row"><div class="views-row-wrapper">
    <a href="/our-activities/opportunities/${slug}"><img src="/x.png" alt="" /></a>
    <div class="teaser-title"><a href="/our-activities/opportunities/${slug}" rel="bookmark"><span class="field field--name-title">${title}</span>
    </a></div>
    <div class="dates-kics"><div class="event-dates">
      ${start && `<div class="start-date">${start}<span>12.00 - CET</span></div>`}
      ${end && `<div class="end-date">${end}<span>12.00 - CET</span></div>`}
    </div></div>
  </div></div>`;
const page = (body: string, links = "") => `<html><body class="node--type-eit-opportunity">
  <div class="field field--name-body"><p>A body of the European Union</p></div>
  <article class="node node--type-eit-opportunity node--view-mode-full"><h1>Title</h1>
    <div class="clearfix field field--name-body">${body}</div>
    ${links && `<div class="field field--name-field-opportunity-external-urls"><div class="field__item">${links}</div></div>`}
  </article></body></html>`;

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-23T08:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
});

/** Answers from `pages`; a list of answers is given one at a time. */
async function read(pages: Record<string, (string | number)[] | string>) {
  const asked: { url: string; at: number }[] = [];
  const result = fetchEitGrants(async (input, init) => {
    // Another host could otherwise answer in the name of EIT.
    expect(init?.redirect).toBe("error");
    const url = String(input);
    asked.push({ url, at: Date.now() });
    const answer = pages[url.slice(list.length + 1)];
    const next = Array.isArray(answer) ? answer.shift() : answer;
    return typeof next === "string" ? new Response(next) : new Response("", { status: next ?? 404 });
  });
  const settled = result.then(
    (value) => ({ value }),
    (error: Error) => ({ error }),
  );
  await vi.runAllTimersAsync();
  return { asked, ...(await settled) } as { asked: typeof asked; value: Awaited<typeof result>; error?: Error };
}

test("a call becomes a grant", async () => {
  const body = `<h2><span lang="EN">Grow</span></h2><p onclick="x()">A €22 000 grant.<script>bad()</script>
    <a href="/about">About</a> <a href="//evil.example/x">Odd</a></p>`;
  const { value } = await read({
    "": row("catalyse-neb", "Catalyse NEB &amp; more", "29/10/2026", "15/01/2027"),
    "catalyse-neb": page(body, `<a href="https://apply.example/">Form</a><a href="javascript:x()">No</a><a href="/form.pdf">PDF</a>`),
  });
  expect(value).toMatchObject({
    listed: [{ id: "eit-catalyse-neb", title: "Catalyse NEB & more", deadlines: ["2027-01-15"] }],
    complete: true,
    broken: false,
    errors: [],
  });
  const [grant] = value.grants;
  expect(grant).toMatchObject({
    id: "eit-catalyse-neb",
    kind: "eit",
    title: "Catalyse NEB & more",
    portalStatus: "open",
    opensOn: "2026-10-29",
    deadlines: ["2027-01-15"],
    documents: [
      { title: "Form", url: "https://apply.example/" },
      { title: "PDF", url: `${site}/form.pdf` },
    ],
    portalUrl: `${list}/catalyse-neb`,
  });
  expect(grant!.descriptionHtml).toContain("<h2>Grow</h2>");
  expect(grant!.descriptionHtml).toContain(`href="${site}/about"`);
  expect(grant!.descriptionHtml).not.toMatch(/bad\(\)|onclick|evil|body of the European/);
});

test("past calls are left out, later ones are not open yet, and a deadline can be missing", async () => {
  const text = page("<p>Text</p>");
  const { value, asked } = await read({
    "": [
      row("past", "Past", "01/01/2026", "22/12/2026") +
        row("today", "Today", "", "23/12/2026") +
        row("later", "Later", "24/12/2026", "") ,
    ],
    today: text,
    later: text,
  });
  expect(value.grants.map(({ id, portalStatus, deadlines }) => [id, portalStatus, deadlines])).toEqual([
    ["eit-today", "open", ["2026-12-23"]],
    ["eit-later", "forthcoming", []],
  ]);
  expect(value.listed.map(({ id }) => id)).toEqual(["eit-today", "eit-later"]);
  expect(asked).toHaveLength(3);
});

test("pages are asked for slowly, and a refusal gets a longer wait", async () => {
  const text = page("<p>Text</p>");
  const { value, asked } = await read({
    "": row("a", "A", "", "15/01/2027") + row("b", "B", "", "15/01/2027"),
    a: [429, text],
    b: text,
  });
  expect(value).toMatchObject({ errors: [], broken: false });
  const gaps = asked.slice(1).map(({ at }, i) => at - asked[i]!.at);
  expect(gaps).toEqual([3000, 15000, 3000]);
});

test("a page that keeps failing is reported, and its call still counts as listed", async () => {
  const text = page("<p>Text</p>");
  const { value } = await read({
    "": ["a", "b", "c"].map((slug) => row(slug, slug, "", "15/01/2027")).join(""),
    a: text,
    b: [500, 500, 500],
    c: text,
  });
  expect(value).toMatchObject({ complete: true, broken: false, errors: ["b: HTTP 500"] });
  expect(value.listed.map(({ id }) => id)).toEqual(["eit-a", "eit-b", "eit-c"]);
  expect(value.grants).toHaveLength(2);
});

test("a changed page design is noticed", async () => {
  await expect(read({ "": "<html><h1>New design</h1></html>" })).resolves.toMatchObject({
    error: new Error("no calls were found on the list page"),
  });

  const bad = row("b", "B", "", "Jan 15, 2027");
  const renamed = row("a", "A", "01/12/2026", "15/12/2026").replace("end-date", "end-day");
  for (const html of [renamed, renamed + bad]) {
    expect((await read({ "": html })).error).toEqual(new Error("no deadlines were found on the list page"));
  }

  const pages = await read({
    "": `${row("a", "A", "", "15/01/2027")}<a href="?page=1" rel="next">Next</a>`,
    a: page("<p>Text</p>"),
  });
  expect(pages.value).toMatchObject({ complete: false, broken: true });
  expect(pages.value.grants).toHaveLength(1);

  const dates = await read({ "": row("a", "A", "", "Jan 15, 2027") });
  expect(dates.value).toMatchObject({ grants: [], listed: [], complete: false, broken: true });

  const text = await read({ "": row("a", "A", "", "15/01/2027"), a: "<html><p>New</p></html>" });
  expect(text.value).toMatchObject({ grants: [], broken: true, errors: ["a: the page has no text"] });
});

test("it ends before it holds up the refresh", async () => {
  const start = Date.now();
  const slugs = Array.from({ length: 40 }, (_, i) => `call-${i}`);
  const { value } = await read({
    "": slugs.map((slug) => row(slug, slug, "", "15/01/2027")).join(""),
    ...Object.fromEntries(slugs.map((slug) => [slug, [429, 429, 429]])),
  });
  expect(value.broken).toBe(true);
  expect(Date.now() - start).toBeLessThan(4 * 60_000);
});

test.each([
  "https://evil.example/x",
  "//evil.example/x",
  "/our-activities/opportunities/../../x",
  "/our-activities/opportunities/..",
  "/our-activities/opportunities/a?x=1",
  `/our-activities/opportunities/${"a".repeat(201)}`,
])("the address %s is never asked for", async (href) => {
  const odd = row("odd", "Odd", "", "15/01/2027").replaceAll("/our-activities/opportunities/odd", href);
  const { value, asked } = await read({ "": odd });
  expect(asked.map(({ url }) => url)).toEqual([list]);
  expect(value).toMatchObject({ grants: [], listed: [], complete: false });
});

test("a page without end, a list without end and an endless title are refused", async () => {
  const good = row("a", "A", "", "15/01/2027");
  const large = await read({ "": good, a: page(`<p>${"x".repeat(2_000_000)}</p>`) });
  expect(large.value).toMatchObject({ grants: [], errors: ["a: the page is too large"] });
  const long = await read({ "": good, a: page(`<p>${"x".repeat(200_001)}</p>`) });
  expect(long.value).toMatchObject({ grants: [], errors: ["a: the text is too long"] });
  expect((await read({ "": good.repeat(201) })).error).toEqual(new Error("the list is too long"));
  const title = await read({ "": row("a", "x".repeat(501), "", "15/01/2027") });
  expect(title.value).toMatchObject({ grants: [], complete: false });
});
